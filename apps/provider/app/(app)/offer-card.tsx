'use client';
// Job-offer takeover: full-height sheet on mobile, centred dialog on desktop.
// Timed window to accept; a late accept is still honoured server-side while the
// booking remains unassigned.
//
// Built on the shared BottomSheet, which wraps native dialog — providing
// sheet behavior on mobile and centered modal on desktop with smooth animations.

import * as React from 'react';
import { Button, BottomSheet, Spinner, AnimatedIcon } from '@urban-assist/ui';
import { pence, ukDateTime, plausibleMiles, haversineKm } from '@urban-assist/lib';
import { Clock01Icon, SecurityWarningIcon } from '@hugeicons/core-free-icons';
import { getSupabaseBrowser as supabase } from '@urban-assist/db/browser';
import { commissionNote, offerEarnings, offerWindowSeconds } from '../../lib/provider-data';
import { buzz, triggerHapticFeedback, isNativePlatform } from '@urban-assist/native';
import { DirectionsLink } from '../../components/directions-link';
import { offerReplyMessage, sendOfferReply } from '../../lib/offer-respond';

function formatTimer(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

export function OfferCard({
  offer,
  onResolved,
  onAccepted,
}: {
  offer: any;
  onResolved: () => void;
  /** Called with the booking id once an accept is confirmed, before onResolved. */
  onAccepted?: (bookingId: string) => void;
}) {
  const respondsBy = new Date(offer.responds_by).getTime();
  const [secsLeft, setSecsLeft] = React.useState(Math.max(0, Math.floor((respondsBy - Date.now()) / 1000)));
  const [busy, setBusy] = React.useState<'accept' | 'decline' | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [providerLoc, setProviderLoc] = React.useState<{ lat: number; lng: number } | null>(null);

  React.useEffect(() => {
    // Feature F11: High-urgency tactile alert on incoming lead offer presentation
    if (isNativePlatform()) {
      void triggerHapticFeedback('heavy');
    }

    // Fetch provider's own location to display map directions / compute distance
    const sb = supabase();
    sb.auth.getUser().then(({ data }) => {
      if (data.user) {
        sb.from('provider_location')
          .select('lat, lng')
          .eq('provider_id', data.user.id)
          .single()
          .then(({ data: loc }) => {
            if (loc) setProviderLoc({ lat: loc.lat, lng: loc.lng });
          });
      }
    });
  }, []);

  // An offer that is ALREADY past its deadline when opened stays actionable —
  // auto-expiry only fires on a live countdown reaching zero, otherwise a stale
  // offer would be killed the instant the provider finally saw it.
  const initiallyStale = React.useRef(secsLeft === 0);
  // True while an accept/decline request is out. On a slow link the countdown
  // can hit zero mid-request; expiring then would race the provider's own
  // accept (the server also holds a lock + grace, this just avoids the call).
  const inFlight = React.useRef(false);

  React.useEffect(() => {
    if (initiallyStale.current) return;
    const t = setInterval(() => {
      const left = Math.max(0, Math.floor((respondsBy - Date.now()) / 1000));
      setSecsLeft(left);
      if (left === 0) {
        clearInterval(t);
        if (inFlight.current) return; // respond() resolves the sheet itself
        fetch(`/api/offers/${offer.id}/expire`, { method: 'POST' })
          .catch(() => {})
          .finally(() => onResolved());
      }
    }, 1000);
    return () => clearInterval(t);
  }, [respondsBy, onResolved]);

  const windowSecs = offerWindowSeconds(offer);
  const pct = Math.max(0, Math.min(100, (secsLeft / windowSecs) * 100));

  async function respond(accept: boolean) {
    setBusy(accept ? 'accept' : 'decline');
    inFlight.current = true;
    setErr(null);
    try {
      const reply = await sendOfferReply(offer.id, accept);
      if (reply.kind === 'accepted' || reply.kind === 'declined') {
        if (accept && isNativePlatform()) {
          await triggerHapticFeedback('medium');
        }
        buzz();
        if (accept && reply.kind === 'accepted' && offer.booking_id) onAccepted?.(offer.booking_id);
        onResolved();
        return;
      }
      setErr(offerReplyMessage(reply));
      // Taken: nothing left to act on. Offline/conflict/error: keep the sheet
      // so the provider can press again (safe — the server is idempotent).
      if (reply.kind === 'taken') setTimeout(onResolved, 2500);
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  }

  const b = offer.booking ?? {};
  const earnings = offerEarnings(b, offer.commission_bps);
  const jobLat = b.address?.lat;
  const jobLng = b.address?.lng;
  const hasRouteCoords = providerLoc && jobLat != null && jobLng != null;

  // Both coordinate pairs were already fetched for the map; the card just showed a
  // literal "~ 2.5 Miles" regardless. Straight-line, so it reads as an approximation.
  // Past the plausibility threshold the figure is test data — name the gap.
  const distanceLabel = hasRouteCoords
    ? plausibleMiles(haversineKm(providerLoc.lat, providerLoc.lng, jobLat, jobLng))
    : null;
  const distanceText = distanceLabel
    ? `~${distanceLabel} straight line`
    : hasRouteCoords
      ? 'Distance unavailable'
      : '—';

  return (
    <BottomSheet
      open
      onClose={onResolved}
      // Esc must not silently discard a live offer — the provider decides.
      dismissible={false}
      hideClose
      className="w-full sm:max-w-2xl"
    >
      <div className="-mx-5 -mt-4">
        {/* Header — light surface */}
        <header className="flex items-center justify-between gap-3 bg-surface-sunk px-5 py-4 text-ink">
          <h2 className="flex items-center gap-2 font-display text-base font-bold">
            <AnimatedIcon icon={SecurityWarningIcon} size={20} variant="wiggle" className="text-amber-deep" aria-hidden />
            New job offer
          </h2>
          <p
            className="flex items-center gap-1.5 font-mono-utility text-title-xs font-bold tabular-nums text-amber-deep"
            aria-live="off"
          >
            <AnimatedIcon icon={Clock01Icon} size={14} variant="pulse" />
            <span>{formatTimer(secsLeft)}</span>
            <span className="sr-only">remaining to respond</span>
          </p>
        </header>

        <div className="relative h-1.5 w-full bg-hairline">
          <div
            className="h-full bg-accent transition-all duration-1000"
            style={{ width: `${pct}%` }}
            role="progressbar"
            aria-valuenow={secsLeft}
            aria-valuemin={0}
            aria-valuemax={windowSecs}
            aria-label="Time left to respond"
          />
        </div>
      </div>

      <div className="space-y-5 pt-5">
        <div>
          <p className="font-mono-utility text-caption uppercase tracking-wider text-muted">
            You earn
          </p>
          <p className="font-mono-utility text-display-sm font-extrabold tabular-nums text-ink">
            {earnings ? pence(earnings.net) : '—'}
          </p>
          {earnings && (
            <p className="text-body-sm text-ink">
              {pence(earnings.gross)} job · {commissionNote(earnings.bps)}
            </p>
          )}
          {b.payment_method === 'cash' && (
            <p className="text-body-sm text-muted">
              Cash job: the customer pays you directly. The platform fee and VAT in what you
              collect are added to what you owe Urban Assist.
            </p>
          )}
        </div>

        <dl className="divide-y divide-hairline text-sm">
          <div className="py-2.5 first:pt-0">
            <dt className="font-mono-utility text-caption uppercase text-muted">Service</dt>
            <dd className="font-medium text-ink">{b.category?.name ?? 'General service'}</dd>
          </div>
          <div className="py-2.5">
            <dt className="font-mono-utility text-caption uppercase text-muted">When</dt>
            <dd className="text-ink">{ukDateTime(b.scheduled_at)}</dd>
          </div>
          <div className="py-2.5">
            <dt className="font-mono-utility text-caption uppercase text-muted">Where</dt>
            <dd className="text-ink">
              {[b.address?.line1, b.address?.postcode].filter(Boolean).join(', ') || '—'}
            </dd>
          </div>
          <div className="py-2.5">
            <dt className="font-mono-utility text-caption uppercase text-muted">Distance</dt>
            <dd className="flex items-center justify-between gap-2 text-ink">
              <span>{distanceText}</span>
              {jobLat != null && jobLng != null && (
                <DirectionsLink lat={jobLat} lng={jobLng} size="sm" variant="outline">
                  Open in Maps
                </DirectionsLink>
              )}
            </dd>
          </div>
        </dl>

        {b.notes && (
          <div className="rounded-xl bg-surface-sunk p-3">
            <p className="font-mono-utility text-caption uppercase tracking-wider text-muted mb-1">
              Customer notes
            </p>
            <p className="text-sm text-ink whitespace-pre-wrap">{b.notes}</p>
          </div>
        )}

        {err && <p className="text-xs text-danger font-semibold">{err}</p>}
      </div>

      <div className="mt-6 flex flex-col gap-2">
        <Button
          variant="primary"
          size="block"
          className="font-semibold"
          onClick={() => respond(true)}
          disabled={!!busy}
        >
          {busy === 'accept' && <Spinner />}
          {busy === 'accept' ? 'Accepting…' : 'Accept job'}
        </Button>
        <Button
          variant="outline"
          size="block"
          onClick={() => respond(false)}
          disabled={!!busy}
        >
          {busy === 'decline' && <Spinner />}
          {busy === 'decline' ? 'Declining…' : 'Decline'}
        </Button>
      </div>
    </BottomSheet>
  );
}
