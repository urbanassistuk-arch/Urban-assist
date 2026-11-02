/**
 * Accept / decline an offer over a bad link.
 *
 * respondToOffer is idempotent server-side (a repeat accept that already landed
 * answers `accepted`, a repeat decline answers `declined`), so the request is
 * safe to retry: network failures, timeouts, 5xx and `offer_locked` (503, a
 * concurrent attempt holds the lock) are retried by netFetch with backoff.
 *
 * Offers are deliberately NOT queued offline: they expire, and a provider must
 * know right now whether they have the job.
 */
import { netFetch } from './net';

export type OfferReply =
  | { kind: 'accepted'; bookingId: string }
  | { kind: 'declined' }
  | { kind: 'taken' } // 200 but someone else won / it expired
  | { kind: 'conflict' } // provider_schedule_conflict
  | { kind: 'offline' } // never confirmed either way — safe to press again
  | { kind: 'error'; message: string };

export async function sendOfferReply(
  offerId: string,
  accept: boolean,
  declineReason?: string | null,
): Promise<OfferReply> {
  const res = await netFetch<{ result?: string; bookingId?: string }>(`/api/offers/${offerId}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ accept, decline_reason: accept ? null : (declineReason ?? null) }),
    idempotent: true,
    maxRetries: 3,
    timeoutMs: 15_000,
  });

  if (res.kind === 'offline' || res.kind === 'timeout') return { kind: 'offline' };
  if (res.kind === 'ok') {
    const result = res.data?.result;
    if (accept && result === 'accepted') return { kind: 'accepted', bookingId: res.data.bookingId ?? '' };
    if (!accept && (result === 'declined' || result === 'expired')) return { kind: 'declined' };
    return { kind: 'taken' };
  }
  if (res.kind === 'conflict' || res.error === 'provider_schedule_conflict') return { kind: 'conflict' };
  if (res.kind === 'server' && res.status >= 500) return { kind: 'offline' };
  if (res.error === 'offer_no_longer_pending') return { kind: 'taken' };
  return { kind: 'error', message: res.error };
}

/** Copy for the non-success outcomes, shared by the card and the detail page. */
export function offerReplyMessage(reply: OfferReply): string | null {
  switch (reply.kind) {
    case 'taken':
      return 'This offer is no longer available.';
    case 'conflict':
      return 'You already have a job booked around this time.';
    case 'offline':
      return "Couldn't reach Urban Assist — check your signal and press again. Pressing twice is safe.";
    case 'error':
      return reply.message;
    default:
      return null;
  }
}
