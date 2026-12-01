import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { isUuid, readJson, safeRouteError } from '@urban-assist/utils';
import { getSupabaseServer, createServiceRole } from '@urban-assist/db/server';
import { applyProviderJobEvent, settleCancelledBookingMoney } from '@urban-assist/domain';
import { clampOccurredAt } from '@urban-assist/domain/job-status';
import { appendBookingStatus } from '@urban-assist/integrations/firebase';
import { jobStartCodeRateLimit, rateLimited } from '@urban-assist/integrations/redis';
import { getRouteUser } from '@urban-assist/db/route-auth';

const Schema = z.object({
  status: z.enum(['on_the_way', 'arrived', 'in_progress', 'cancelled']),
  cancellation_reason: z.string().max(200).optional().nullable(),
  start_code: z
    .string()
    .regex(/^\d{4}$/)
    .optional(),
  // Offline outbox (PR6): a client-generated id makes a replayed event
  // idempotent, and occurred_at records when the provider actually swiped.
  client_event_id: z.string().uuid().optional(),
  occurred_at: z.string().datetime({ offset: true }).optional(),
  // GPS evidence captured at swipe time (P3). Advisory only: a missing or poor
  // fix never blocks a transition, it is recorded for ops instead.
  location: z
    .object({
      lat: z.number().min(-90).max(90).nullable(),
      lng: z.number().min(-180).max(180).nullable(),
      accuracy: z.number().min(0).max(1_000_000).nullable(),
      recorded_at: z.string().datetime({ offset: true }).nullable(),
      source: z.enum(['gps', 'cached']).nullable(),
      confidence: z.enum(['high', 'low', 'none', 'manual']),
    })
    .optional()
    .catch(undefined),
});

type Evidence = NonNullable<z.infer<typeof Schema>['location']>;

/**
 * Attach swipe-time GPS evidence after the transition applied. Best effort:
 * the booking already moved, so a failure here is logged, never returned.
 *  - provider_job_events gets the position + confidence for this event;
 *  - provider_location (which drives the customer's live map) is refreshed,
 *    unless it already holds a NEWER fix — a replay from the offline outbox can
 *    carry a position that is hours old.
 */
async function recordEvidence(
  admin: ReturnType<typeof createServiceRole>,
  providerId: string,
  clientEventId: string | null,
  evidence: Evidence,
) {
  const hasFix = evidence.lat != null && evidence.lng != null;
  if (clientEventId) {
    const { error } = await admin
      .from('provider_job_events')
      .update({
        lat: evidence.lat,
        lng: evidence.lng,
        accuracy_m: evidence.accuracy,
        location_confidence: evidence.confidence,
      })
      .eq('client_event_id', clientEventId)
      .eq('provider_id', providerId);
    if (error) console.error('[jobs/status] evidence update failed', error.message);
  }
  if (!hasFix) return;

  const recordedAt = clampOccurredAt(evidence.recorded_at);
  const { data: current } = await admin
    .from('provider_location')
    .select('recorded_at')
    .eq('provider_id', providerId)
    .maybeSingle();
  if (current?.recorded_at && Date.parse(current.recorded_at) >= Date.parse(recordedAt)) return;
  const { error } = await admin.from('provider_location').upsert(
    {
      provider_id: providerId,
      lat: evidence.lat,
      lng: evidence.lng,
      accuracy_m: evidence.accuracy,
      recorded_at: recordedAt,
      source: evidence.source,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'provider_id' },
  );
  if (error) {
    // Pre-migration schema (no accuracy/recorded_at/source yet): keep the
    // customer's live map moving with the columns that always existed.
    const { error: fallbackError } = await admin
      .from('provider_location')
      .upsert(
        { provider_id: providerId, lat: evidence.lat, lng: evidence.lng, updated_at: new Date().toISOString() },
        { onConflict: 'provider_id' },
      );
    if (fallbackError) console.error('[jobs/status] provider_location refresh failed', fallbackError.message);
  }
}

function errorMessage(error: unknown): string {
  const msg = safeRouteError(error, 'status_update_failed');
  if (msg === 'status_update_failed') console.error('[provider/jobs/status] failed:', error);
  return msg;
}

function errorStatus(message: string): number {
  if (message === 'forbidden') return 403;
  if (message === 'booking_not_found') return 404;
  if (message === 'client_event_scope_mismatch') return 409;
  if (message === 'too_many_attempts') return 429;
  return 400;
}

export async function PATCH(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  if (!isUuid(params.id)) return NextResponse.json({ error: 'booking_not_found' }, { status: 404 });
  const { user, denied } = await getRouteUser(await getSupabaseServer());
  if (!user) return denied;

  const json = await readJson(req);
  if (!json.ok) return json.response;
  const parsed = Schema.safeParse(json.body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  if (parsed.data.status === 'cancelled') {
    const reason = parsed.data.cancellation_reason?.trim() ?? '';
    if (reason.length < 3) {
      return NextResponse.json({ error: 'cancellation_reason_required' }, { status: 400 });
    }
  }
  if (parsed.data.status === 'in_progress') {
    if (!parsed.data.start_code) {
      return NextResponse.json({ error: 'start_code_required' }, { status: 400 });
    }
    // 4-digit start codes have 10k possibilities: bound guesses per
    // provider+job even when Upstash is unconfigured (memory fallback).
    const rlRes = await jobStartCodeRateLimit().limit(`job-start:${user.id}:${params.id}`);
    if (!rlRes.success) return rateLimited(rlRes, 'too_many_attempts');
  }

  try {
    const admin = createServiceRole();
    const occurredAt = clampOccurredAt(parsed.data.occurred_at);

    // One transaction reserves the event id, verifies the transition (and the
    // start code, inside the same transaction so a failure does not consume
    // it), and updates the booking. A replay of an already-applied id comes
    // back as { duplicate: true } with no side effects.
    const { booking, duplicate } = await applyProviderJobEvent(admin, {
      bookingId: params.id,
      providerId: user.id,
      status: parsed.data.status,
      cancellationReason: parsed.data.cancellation_reason,
      occurredAt,
      clientEventId: parsed.data.client_event_id ?? null,
      startCode: parsed.data.start_code ?? null,
    });

    if (!duplicate && parsed.data.location) {
      await recordEvidence(admin, user.id, parsed.data.client_event_id ?? null, parsed.data.location);
    }

    if (!duplicate) {
      // Post-commit fan-out. The booking is already committed, so an audit or
      // notification failure must not turn a successful transition into an
      // error the outbox would retry (and dead-letter as unconfirmed).
      try {
        await appendBookingStatus({
          booking_id: booking.id,
          customer_id: booking.customer_id,
          provider_id: booking.provider_id,
          status: booking.status,
          actor_id: user.id,
          actor_role: 'provider',
          source: 'provider',
        });
      } catch (err) {
        console.error(
          '[jobs/status] appendBookingStatus failed',
          params.id,
          err instanceof Error ? err.message : err,
        );
      }
      if (booking.customer_id) {
        const { error: notifyError } = await admin.from('notifications').insert({
          profile_id: booking.customer_id,
          type: 'booking.status_changed',
          payload: { booking_id: params.id, status: parsed.data.status },
        });
        if (notifyError) {
          console.error('[jobs/status] notification insert failed', params.id, notifyError.message);
        }
      }
    }

    // Provider cancelled → the customer gets their money back in full (card refund or
    // unpaid intent cancelled, wallet credit returned) — audit #6. Runs on replays too
    // (idempotent), so an outbox retry heals a refund that failed the first time. A
    // money failure is audited, never turned into a failed transition: the booking is
    // already committed as cancelled.
    if (booking.status === 'cancelled') {
      try {
        await settleCancelledBookingMoney(admin, booking.id);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.error('[jobs/status] cancel refund failed', params.id, message);
        await admin.from('audit_log').insert({
          actor_id: user.id,
          action: 'booking.cancel_refund_failed',
          entity_type: 'booking',
          entity_id: booking.id,
          new_data: { source: 'provider', error: message.slice(0, 500) },
        });
      }
    }

    return NextResponse.json(duplicate ? { ...booking, duplicate: true } : booking);
  } catch (error: unknown) {
    const message = errorMessage(error);
    return NextResponse.json({ error: message }, { status: errorStatus(message) });
  }
}
