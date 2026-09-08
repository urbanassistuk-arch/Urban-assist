'use client';
import * as React from 'react';
import { toast } from '@urban-assist/ui';
import { outbox, type OutboxEntry, type SendResult } from '../lib/outbox';

/**
 * Sends one queued entry. Every result the server can give maps onto the
 * outbox's vocabulary: a 200 (fresh or `duplicate: true`) advances, a fetch
 * failure halts the replay, and any answered error rejects the entry.
 */
export async function sendOutboxEntry(entry: OutboxEntry): Promise<SendResult> {
  let res: Response;
  try {
    if (entry.kind === 'status') {
      res = await fetch(`/api/jobs/${entry.booking_id}/status`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          status: entry.status,
          start_code: entry.start_code,
          cancellation_reason: entry.cancellation_reason ?? null,
          client_event_id: entry.id,
          occurred_at: entry.occurred_at,
        }),
      });
    } else {
      const form = new FormData();
      form.set('notes', entry.notes);
      if (entry.photo) form.set('photo', entry.photo, entry.photo_name ?? 'completion.jpg');
      form.set('client_event_id', entry.id);
      form.set('occurred_at', entry.occurred_at);
      res = await fetch(`/api/jobs/${entry.booking_id}/complete`, { method: 'POST', body: form });
    }
  } catch {
    return { kind: 'network' };
  }
  if (res.ok) {
    const body = await res.json().catch(() => ({}));
    return body?.duplicate ? 'duplicate' : 'applied';
  }
  const body = await res.json().catch(() => ({}));
  return { kind: 'rejected', error: typeof body?.error === 'string' ? body.error : `http_${res.status}` };
}

let replaying: Promise<unknown> | null = null;

async function replayOnce() {
  if (replaying) return replaying;
  replaying = outbox
    .replay(sendOutboxEntry)
    .then((report) => {
      for (const r of report.rejected) {
        toast('This job moved on — refreshed', 'info');
        void r;
      }
    })
    .finally(() => {
      replaying = null;
    });
  return replaying;
}

/**
 * Mounted once in the app layout. Renders nothing; replays the outbox on
 * mount, on `online`, and when the tab comes back to the foreground. The
 * `online` event is the replay trigger by decision — no Background Sync API.
 */
export function OutboxReplayer() {
  React.useEffect(() => {
    void replayOnce();
    const onOnline = () => void replayOnce();
    const onVisible = () => {
      if (document.visibilityState === 'visible') void replayOnce();
    };
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);
  return null;
}
