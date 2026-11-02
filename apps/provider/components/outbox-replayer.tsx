'use client';

import * as React from 'react';
import { toast } from '@urban-assist/ui';
import { App, type AppState } from '@capacitor/app';
import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import {
  classifyReply,
  outbox,
  OUTBOX_RETRY,
  type OutboxEntry,
  type ReplayReport,
  type SendResult,
} from '../lib/outbox';
import { connectivityManager, type ConnectivityState } from '../lib/connectivity';
import { netFetch, calculateUploadTimeoutMs, parseRetryAfter } from '../lib/net';
import * as Sentry from '@sentry/nextjs';

/** An update that waited this long on the device before landing is worth knowing about. */
export const SLOW_SYNC_REPORT_MS = 60 * 60 * 1000;

/**
 * Field-reliability signals (P5). No ids, no PII: only kinds, error codes and
 * durations, so ops can see how often providers are stuck offline and why
 * saved updates fail. Sentry is a no-op without a DSN.
 */
export function reportReplay(report: ReplayReport) {
  if (report.applied.length || report.duplicates) {
    Sentry.addBreadcrumb({
      category: 'outbox',
      message: 'replay applied',
      data: {
        bookings: report.applied.length,
        duplicates: report.duplicates,
        max_wait_s: Math.round(report.maxAppliedAgeMs / 1000),
      },
    });
  }
  if (report.maxAppliedAgeMs >= SLOW_SYNC_REPORT_MS) {
    Sentry.captureMessage('provider_outbox_slow_sync', {
      level: 'info',
      tags: { wait_bucket_h: String(Math.min(24, Math.floor(report.maxAppliedAgeMs / 3_600_000))) },
    });
  }
  for (const item of report.needsAttention) {
    Sentry.captureMessage('provider_outbox_needs_attention', {
      level: 'warning',
      tags: { outbox_error: item.error.slice(0, 64) },
    });
  }
}

const WRITE_TIMEOUT_MS = 15_000;

function targetStatusOf(entry: OutboxEntry): string {
  return entry.kind === 'status' ? entry.status : 'completed';
}

/**
 * Cash confirmation is idempotent server-side (the first confirmation wins), so
 * a replay of one that already landed is simply ok. Its 400s (not_cash,
 * payment_not_found, forbidden) are definite, so they go to needs-attention.
 */
async function sendCashEntry(entry: Extract<OutboxEntry, { kind: 'cash' }>): Promise<SendResult> {
  const res = await netFetch('/api/cash-confirm', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      booking_id: entry.booking_id,
      occurred_at: entry.occurred_at,
      client_event_id: entry.id,
    }),
    timeoutMs: WRITE_TIMEOUT_MS,
    idempotent: true,
    maxRetries: 0,
  });
  if (res.kind === 'offline' || res.kind === 'timeout') {
    return { kind: 'retry', error: res.kind === 'timeout' ? 'timeout' : 'network' };
  }
  if (res.kind === 'auth') return res.status === 401 ? { kind: 'auth' } : { kind: 'needs_attention', error: res.error };
  if (res.kind === 'ok') return 'applied';
  return classifyReply({ status: res.status, ok: false, body: res.body });
}

/**
 * Re-read the booking after a 400. Deliberately narrow columns (never `*`:
 * bookings is column-granted) and a null return means "could not check", which
 * the caller treats as retryable rather than terminal.
 */
async function readBookingStatus(bookingId: string): Promise<string | null> {
  try {
    const { getSupabaseBrowser } = await import('@urban-assist/db/browser');
    const { data, error } = await getSupabaseBrowser()
      .from('bookings')
      .select('id, status')
      .eq('id', bookingId)
      .maybeSingle();
    if (error || !data) return null;
    return typeof data.status === 'string' ? data.status : null;
  } catch {
    return null;
  }
}

/**
 * Sends one queued entry. Maps every answer onto the outbox vocabulary:
 * a 200 (fresh or `duplicate: true`) advances, a network/408/429/5xx failure
 * keeps the entry for a backoff, a 401 pauses the queue, and only a definite
 * 4xx moves the entry to needs-attention. Nothing is ever dropped here.
 */
/**
 * Decoupled completion photo (P4). Deliberately NOT routed through
 * classifyReply's status re-check: for a photo, "the booking is already
 * completed" says nothing about whether the photo landed, so treating it as
 * applied would silently drop the photo.
 */
async function sendPhotoEntry(entry: Extract<OutboxEntry, { kind: 'photo' }>): Promise<SendResult> {
  if (!entry.photo) return { kind: 'needs_attention', error: 'photo_missing_on_device' };
  const form = new FormData();
  form.set('photo', entry.photo, entry.photo_name ?? 'completion.jpg');
  form.set('client_event_id', entry.id);
  const res = await netFetch('/api/jobs/' + entry.booking_id + '/photo', {
    method: 'POST',
    body: form,
    sizeBytes: entry.photo.size,
    timeoutMs: calculateUploadTimeoutMs(entry.photo.size),
    idempotent: true,
    maxRetries: 0,
  });
  if (res.kind === 'ok') return 'applied';
  if (res.kind === 'offline' || res.kind === 'timeout') {
    return { kind: 'retry', error: res.kind === 'timeout' ? 'timeout' : 'network' };
  }
  if (res.kind === 'auth' && res.status === 401) return { kind: 'auth' };
  if ((res.kind === 'server' || res.kind === 'conflict') && (res.status === 0 || res.status === 408 || res.status === 429 || res.status >= 500)) {
    return { kind: 'retry', error: res.error };
  }
  return { kind: 'needs_attention', error: res.error };
}

export async function sendOutboxEntry(entry: OutboxEntry): Promise<SendResult> {
  if (entry.kind === 'cash') return sendCashEntry(entry);
  if (entry.kind === 'photo') return sendPhotoEntry(entry);
  let status: number;
  let ok: boolean;
  let body: unknown = {};
  let retryAfterHeader: string | null = null;

  if (entry.kind === 'status') {
    const netRes = await netFetch(`/api/jobs/${entry.booking_id}/status`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        status: entry.status,
        start_code: entry.start_code,
        cancellation_reason: entry.cancellation_reason ?? null,
        location: entry.location,
        client_event_id: entry.id,
        occurred_at: entry.occurred_at,
      }),
      timeoutMs: WRITE_TIMEOUT_MS,
      idempotent: true,
      maxRetries: 0,
    });

    if (netRes.kind === 'offline' || netRes.kind === 'timeout') {
      return { kind: 'retry', error: netRes.kind === 'timeout' ? 'timeout' : 'network' };
    }
    if (netRes.kind === 'auth') {
      return { kind: 'auth' };
    }

    status = netRes.status;
    ok = netRes.kind === 'ok';
    body = netRes.kind === 'ok' ? netRes.data : ('body' in netRes ? netRes.body ?? {} : {});
    if (netRes.kind === 'ok') {
      retryAfterHeader = netRes.headers?.get('retry-after') ?? null;
    }
  } else {
    const form = new FormData();
    form.set('notes', entry.notes);
    if (entry.photo) form.set('photo', entry.photo, entry.photo_name ?? 'completion.jpg');
    form.set('client_event_id', entry.id);
    form.set('occurred_at', entry.occurred_at);

    const sizeBytes = entry.photo ? entry.photo.size : 0;
    const timeoutMs = sizeBytes > 0 ? calculateUploadTimeoutMs(sizeBytes) : WRITE_TIMEOUT_MS;

    const netRes = await netFetch(`/api/jobs/${entry.booking_id}/complete`, {
      method: 'POST',
      body: form,
      sizeBytes,
      timeoutMs,
      idempotent: true,
      maxRetries: 0,
    });

    if (netRes.kind === 'offline' || netRes.kind === 'timeout') {
      return { kind: 'retry', error: netRes.kind === 'timeout' ? 'timeout' : 'network' };
    }
    if (netRes.kind === 'auth') {
      return { kind: 'auth' };
    }

    status = netRes.status;
    ok = netRes.kind === 'ok';
    body = netRes.kind === 'ok' ? netRes.data : ('body' in netRes ? netRes.body ?? {} : {});
    if (netRes.kind === 'ok') {
      retryAfterHeader = netRes.headers?.get('retry-after') ?? null;
    }
  }

  const retryAfterMs = parseRetryAfter(retryAfterHeader);
  const error =
    typeof (body as { error?: unknown })?.error === 'string'
      ? (body as { error: string }).error
      : `http_${status}`;

  let serverStatus: string | null | undefined;
  if (!ok && status === 400 && error === 'invalid_status_transition') {
    serverStatus = await readBookingStatus(entry.booking_id);
    if (serverStatus === null) return { kind: 'retry', error: 'status_check_failed' };
  }

  return classifyReply({
    status,
    ok,
    body,
    retryAfterMs,
    serverStatus,
    targetStatus: targetStatusOf(entry),
  });
}

async function refreshSession(): Promise<boolean> {
  try {
    const { getSupabaseBrowser } = await import('@urban-assist/db/browser');
    const { error } = await getSupabaseBrowser().auth.refreshSession();
    return !error;
  } catch {
    return false;
  }
}

let replaying: Promise<ReplayReport | null> | null = null;
let queuedRerun = false;
let retryTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleRetry(report: ReplayReport) {
  if (report.retryAt === null) return;
  if (retryTimer) clearTimeout(retryTimer);
  const delay = Math.max(1000, report.retryAt - Date.now());
  retryTimer = setTimeout(() => {
    retryTimer = null;
    void replayOutbox();
  }, delay);
}

/**
 * Public export: triggers a single replay pass with concurrency guard & coalesced re-run.
 */
export async function replayOutbox(): Promise<ReplayReport | null> {
  if (replaying) {
    queuedRerun = true;
    return replaying;
  }
  if (retryTimer) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }

  replaying = (async () => {
    try {
      let refreshed = false;
      const report = await outbox.replay(async (entry) => {
        const first = await sendOutboxEntry(entry);
        if (typeof first === 'object' && first.kind === 'auth' && !refreshed) {
          refreshed = true;
          if (await refreshSession()) return sendOutboxEntry(entry);
        }
        return first;
      });

      for (const item of report.needsAttention) {
        toast(
          item.error.startsWith('invalid_start_code') || item.error === 'start_code_expired'
            ? 'A saved update needs the customer code again'
            : 'A saved update needs attention',
          'info',
        );
      }
      if (report.authRequired) {
        toast('Your session expired — sign in again to send saved updates', 'error');
      }
      reportReplay(report);
      scheduleRetry(report);
      return report;
    } finally {
      replaying = null;
      if (queuedRerun) {
        queuedRerun = false;
        queueMicrotask(() => {
          void replayOutbox();
        });
      }
    }
  })();

  return replaying;
}

/**
 * Backward compatibility alias
 */
export const replayOnce = replayOutbox;

/**
 * Mounted once in the app layout. Replays outbox on:
 * - Mount
 * - Transition from offline/weak to online
 * - App resume (Capacitor App state & web visibilitychange/focus)
 * - User retry event (OUTBOX_RETRY)
 */
export function OutboxReplayer() {
  React.useEffect(() => {
    // 1. Initial replay on mount
    void replayOutbox();

    // 2. Track previous connectivity state and trigger on reconnect
    let previousState: ConnectivityState = connectivityManager.getSnapshot().state;
    const unsubscribeConn = connectivityManager.subscribe((snapshot) => {
      const currentState = snapshot.state;
      const reconnected =
        (previousState === 'offline' || previousState === 'weak') && currentState === 'online';
      previousState = currentState;

      if (reconnected) {
        void replayOutbox();
      }
    });

    // 3. Listen to native Capacitor App resume events
    let appHandle: PluginListenerHandle | null = null;
    if (typeof Capacitor !== 'undefined' && Capacitor.isNativePlatform()) {
      App.addListener('appStateChange', (state: AppState) => {
        if (state.isActive) {
          void replayOutbox();
        }
      })
        .then((h) => {
          appHandle = h;
        })
        .catch(() => {});
    }

    // 4. Listen to Web document resume events
    const onOnline = () => void replayOutbox();
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void replayOutbox();
      }
    };
    const onFocus = () => void replayOutbox();
    const onRetry = () => void replayOutbox();

    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onFocus);
    window.addEventListener(OUTBOX_RETRY, onRetry);

    return () => {
      unsubscribeConn();
      appHandle?.remove();
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener(OUTBOX_RETRY, onRetry);
    };
  }, []);

  return null;
}
