// Core delivery + failure-alert logic for notification-dispatch (shared between Deno entrypoint and Vitest).
import { createSign } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { captureEdgeException, captureEdgeMessage } from '../_shared/sentry.ts';

export const MAX_ATTEMPTS = 5;
export const BATCH_SIZE = 25;
export const FCM_TIMEOUT_MS = 10_000;

export interface PendingNotification {
  id: string;
  profile_id: string;
  type: string;
  payload: Record<string, unknown>;
  delivery_status: 'pending' | 'processing' | 'failed';
  delivery_attempts: number;
  profile?: { role?: string | null } | null;
}

export interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

const ANDROID_CHANNEL_BY_ROLE: Record<string, string> = {
  provider: 'job_offers',
  customer: 'booking_updates',
};

export async function runNotificationBatch(
  db: any,
  sa: ServiceAccount,
  accessToken: string,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const staleClaim = new Date(Date.now() - 5 * 60 * 1000).toISOString();
  const { data, error } = await db
    .from('notifications')
    .select('id, profile_id, type, payload, delivery_status, delivery_attempts, profile:profiles(role)')
    .or(
      `delivery_status.in.(pending,failed),and(delivery_status.eq.processing,last_delivery_attempt_at.lt.${staleClaim})`,
    )
    .lt('delivery_attempts', MAX_ATTEMPTS)
    .order('created_at', { ascending: true })
    .limit(BATCH_SIZE);

  if (error) {
    await captureEdgeException('notification-dispatch', error, { extra: { stage: 'query' } });
    return { status: 500, body: { error: 'notification_query_failed' } };
  }

  let sent = 0;
  let failed = 0;
  let skipped = 0;

  for (const candidate of (data ?? []) as PendingNotification[]) {
    try {
      const claimed = await claim(db, candidate);
      if (!claimed) {
        skipped += 1;
        continue;
      }

      const attempts = candidate.delivery_attempts + 1;
      const { data: tokenRows, error: tokenError } = await db
        .from('fcm_tokens')
        .select('token')
        .eq('profile_id', candidate.profile_id);

      if (tokenError) {
        await markFailed(db, candidate, attempts, tokenError.message);
        failed += 1;
        continue;
      }

      const tokens = (tokenRows ?? []).map((row: { token: string }) => row.token);
      if (tokens.length === 0) {
        await markSent(db, candidate.id, 'no_registered_device');
        skipped += 1;
        continue;
      }

      const outcomes = await Promise.all(
        tokens.map((token: string) =>
          deliver(
            sa.project_id,
            accessToken,
            token,
            candidate.type,
            candidate.payload,
            ANDROID_CHANNEL_BY_ROLE[candidate.profile?.role ?? ''],
          ),
        ),
      );
      const delivered = outcomes.filter((outcome) => outcome.ok).length;
      const invalidTokens = outcomes
        .filter((outcome) => outcome.invalidToken)
        .map((outcome) => outcome.token);

      if (invalidTokens.length > 0) {
        await db.from('fcm_tokens').delete().in('token', invalidTokens);
      }

      if (delivered > 0) {
        await markSent(db, candidate.id, delivered < outcomes.length ? 'partial_delivery' : null);
        sent += 1;
      } else {
        const reason = outcomes.map((outcome) => outcome.error).filter(Boolean).join('; ');
        await markFailed(db, candidate, attempts, reason || 'fcm_delivery_failed');
        failed += 1;
      }
    } catch (candidateErr) {
      failed += 1;
      await captureEdgeException('notification-dispatch', candidateErr, {
        extra: { stage: 'candidate_dispatch', notification_id: candidate.id, type: candidate.type },
      });
    }
  }

  return { status: 200, body: { processed: data?.length ?? 0, sent, failed, skipped } };
}

async function claim(db: any, notification: PendingNotification): Promise<boolean> {
  const { data, error } = await db
    .from('notifications')
    .update({
      delivery_status: 'processing',
      delivery_attempts: notification.delivery_attempts + 1,
      last_delivery_attempt_at: new Date().toISOString(),
      delivery_error: null,
    })
    .eq('id', notification.id)
    .eq('delivery_status', notification.delivery_status)
    .eq('delivery_attempts', notification.delivery_attempts)
    .select('id')
    .maybeSingle();

  return !error && Boolean(data);
}

async function markSent(db: any, notificationId: string, note: string | null) {
  await db
    .from('notifications')
    .update({
      delivery_status: 'sent',
      delivered_at: new Date().toISOString(),
      delivery_error: note,
    })
    .eq('id', notificationId)
    .eq('delivery_status', 'processing');
}

export async function markFailed(
  db: any,
  candidate: Pick<PendingNotification, 'id' | 'type'>,
  attempts: number,
  reason: string,
) {
  const safeReason = reason.slice(0, 500);
  const { error: updateErr } = await db
    .from('notifications')
    .update({
      delivery_status: 'failed',
      delivery_error: safeReason,
    })
    .eq('id', candidate.id)
    .eq('delivery_status', 'processing');
  if (updateErr) {
    await captureEdgeException('notification-dispatch', updateErr, {
      extra: { stage: 'mark_failed_update', notification_id: candidate.id },
    });
  }

  const isTerminal = attempts >= MAX_ATTEMPTS;
  await captureEdgeMessage('notification-dispatch', `notification_failed:${candidate.type}`, {
    level: isTerminal ? 'error' : 'warning',
    tags: {
      notification_type: candidate.type,
      terminal: String(isTerminal),
    },
    extra: {
      notification_id: candidate.id,
      attempts,
      max_attempts: MAX_ATTEMPTS,
      reason: safeReason,
    },
    fingerprint: ['notification-failed', candidate.type, isTerminal ? 'terminal' : 'retryable'],
  });
}

export async function deliver(
  projectId: string,
  accessToken: string,
  token: string,
  type: string,
  payload: Record<string, unknown>,
  androidChannelId?: string,
): Promise<{ token: string; ok: boolean; invalidToken: boolean; error?: string }> {
  try {
    const response = await fetch(
      `https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          message: {
            token,
            notification: {
              title: typeof payload.title === 'string' && payload.title ? payload.title.slice(0, 120) : getTitle(type),
              body: typeof payload.body === 'string' && payload.body ? payload.body.slice(0, 1000) : getBody(type),
            },
            data: {
              type,
              payload: JSON.stringify(payload),
              ...(typeof payload.booking_id === 'string'
                ? { booking_id: payload.booking_id }
                : {}),
            },
            ...(androidChannelId
              ? { android: { notification: { channel_id: androidChannelId } } }
              : {}),
          },
        }),
        signal: AbortSignal.timeout(FCM_TIMEOUT_MS),
      },
    );

    if (response.ok) return { token, ok: true, invalidToken: false };

    const body = (await response.json().catch(() => ({}))) as {
      error?: { status?: string; message?: string };
    };
    const invalidToken =
      response.status === 404 ||
      body.error?.status === 'UNREGISTERED' ||
      body.error?.status === 'INVALID_ARGUMENT';
    return {
      token,
      ok: false,
      invalidToken,
      error: body.error?.status ?? body.error?.message ?? `fcm_http_${response.status}`,
    };
  } catch (error) {
    return {
      token,
      ok: false,
      invalidToken: false,
      error: error instanceof Error ? error.message : 'fcm_request_failed',
    };
  }
}

const b64url = (s: string | Buffer) =>
  Buffer.from(s).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

function mintJwt(sa: ServiceAccount): string {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64url(
    JSON.stringify({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    }),
  );
  const signature = createSign('RSA-SHA256').update(`${header}.${claims}`).sign(sa.private_key);
  return `${header}.${claims}.${b64url(signature)}`;
}

let cachedToken: { token: string; expiresAt: number } | null = null;

export function _clearTokenCacheForTests() {
  cachedToken = null;
}

export async function getAccessToken(sa: ServiceAccount): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now()) return cachedToken.token;
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: mintJwt(sa),
    }),
    signal: AbortSignal.timeout(FCM_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`fcm_oauth_failed: ${res.status} ${await res.text()}`);
  const body = (await res.json()) as { access_token: string; expires_in: number };
  cachedToken = { token: body.access_token, expiresAt: Date.now() + (body.expires_in - 60) * 1000 };
  return body.access_token;
}

function getTitle(type: string): string {
  const titles: Record<string, string> = {
    'offer.new': 'New job offer',
    'booking.assigned': 'Provider assigned',
    'booking.matched': 'Provider found',
    'booking.status_changed': 'Booking updated',
    'booking.completed': 'Job completed',
    'message.new': 'New message',
    'payment.released': 'Payment released',
    'review.received': 'New review',
  };
  return titles[type] ?? 'Urban Assist';
}

function getBody(type: string): string {
  const bodies: Record<string, string> = {
    'offer.new': 'A new service request is ready for your response.',
    'booking.assigned': 'A professional has been assigned to your booking.',
    'booking.matched': 'A professional has accepted your booking.',
    'booking.status_changed': 'The status of your booking has changed.',
    'booking.completed': 'Your booking is complete and ready for review.',
    'message.new': 'You have a new message about your booking.',
    'payment.released': 'Payment for a completed job has been sent to your account.',
    'review.received': 'A completed booking has received a new rating.',
  };
  return bodies[type] ?? 'You have a new notification.';
}
