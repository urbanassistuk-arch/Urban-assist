'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Card, Button, LinkButton, Badge, RatingStars, AnimatedIcon } from '@urban-assist/ui';
import { pence, ukDateTime, plausibleMiles, haversineKm } from '@urban-assist/lib';
import { Clock01Icon, Location01Icon, ArrowLeft01Icon, AlertCircleIcon } from '@hugeicons/core-free-icons';
import { offerEarnings } from '../../../../lib/provider-data';
import { DirectionsLink } from '../../../../components/directions-link';

/**
 * Reasons written to booking_offers.decline_reason, which already exists and is
 * already accepted by PATCH /api/offers/[id] — no schema or route change needed.
 */
const DECLINE_REASONS = [
  { value: 'too_far', label: 'Too far away' },
  { value: 'time_conflict', label: 'Clashes with another job' },
  { value: 'category_mismatch', label: "Not a service I offer" },
  { value: 'price_too_low', label: 'Price too low' },
  { value: 'other', label: 'Other' },
] as const;

export function OfferDetail({
  offer,
  providerLoc,
  commissionBps,
  trainingGate = null,
}: {
  offer: any;
  providerLoc: { lat: number; lng: number } | null;
  commissionBps: number;
  trainingGate?: { message: string; href: string } | null;
}) {
  const router = useRouter();
  const b = offer.booking ?? {};

  // null until mounted. A useState initializer still runs during the server render,
  // so seeding this from Date.now() gives the server and the client different HTML
  // and React reports a hydration mismatch.
  const [secsLeft, setSecsLeft] = React.useState<number | null>(null);
  const [busy, setBusy] = React.useState<'accept' | 'decline' | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [declining, setDeclining] = React.useState(false);
  const [reason, setReason] = React.useState<string>('');

  React.useEffect(() => {
    if (offer.status !== 'pending') return;
    const remaining = () =>
      Math.max(0, Math.floor((new Date(offer.responds_by).getTime() - Date.now()) / 1000));
    setSecsLeft(remaining());
    const t = setInterval(() => setSecsLeft(remaining()), 1000);
    return () => clearInterval(t);
  }, [offer.responds_by, offer.status]);

  // Pre-mount, trust the stored status: an offer the server says is pending renders
  // as actionable, and the countdown appears once there is a real clock.
  const isLive = offer.status === 'pending' && (secsLeft === null || secsLeft > 0);

  async function respond(accept: boolean) {
    setBusy(accept ? 'accept' : 'decline');
    setErr(null);
    try {
      const res = await fetch(`/api/offers/${offer.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          accept,
          decline_reason: accept ? null : reason || null,
        }),
      });
      const j = await res.json().catch(() => ({}));
      if (j.error === 'provider_schedule_conflict') {
        throw new Error('You already have a job booked around this time.');
      }
      if (!res.ok) throw new Error(j.error ?? 'Could not send your response');

      // The engine may report `expired` even on an accept, if another provider took
      // the job first. Saying "accepted" there would be a lie.
      if (accept && j.result === 'accepted') {
        router.push(`/jobs/${offer.booking_id}`);
        return;
      }
      if (accept && j.result === 'expired') {
        setErr('This job was taken by another provider.');
        setBusy(null);
        router.refresh();
        return;
      }
      router.push('/offers');
      router.refresh();
    } catch (e: any) {
      setErr(e.message);
      setBusy(null);
    }
  }

  // Base is price_pence (see offerEarnings) — this used to compute the fee off
  // total_pence, which includes the customer's VAT.
  const earnings = offerEarnings(b, commissionBps);

  const lat = b.address?.lat;
  const lng = b.address?.lng;
  const hasCoords = providerLoc != null && lat != null && lng != null;
  // Beyond the plausibility threshold the number is test garbage: name the
  // gap instead of printing "~4949.7 mi" beside a real payout.
  const distance = hasCoords
    ? plausibleMiles(haversineKm(providerLoc.lat, providerLoc.lng, lat, lng))
    : null;
  const distanceUnavailable = hasCoords && distance == null;

  const mapUrl =
    lat && lng
      ? providerLoc
        ? `https://www.google.com/maps/embed/v1/directions?key=${process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY}&origin=${providerLoc.lat},${providerLoc.lng}&destination=${lat},${lng}&zoom=12`
        : `https://www.google.com/maps/embed/v1/place?key=${process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY}&q=${lat},${lng}&zoom=14`
      : null;

  return (
    <div className="space-y-4 py-2 pb-28 lg:pb-4">
      <Link
        href="/offers"
        className="group tap inline-flex items-center gap-1.5 text-sm font-semibold text-ink hover:text-accent-deep transition-colors"
      >
        <AnimatedIcon icon={ArrowLeft01Icon} size={18} strokeWidth={2.25} variant="slide-left" /> All offers
      </Link>

      <header className="space-y-2">
        <div className="flex items-center gap-2 flex-wrap">
          <h1 className="font-display text-2xl font-bold text-ink">
            {b.category?.name ?? 'Job offer'}
          </h1>
          {isLive ? (
            <Badge tone="warning">
              <AnimatedIcon icon={Clock01Icon} size={12} variant="pulse" />
              {secsLeft === null
                ? 'Awaiting you'
                : `${Math.floor(secsLeft / 60)}:${String(secsLeft % 60).padStart(2, '0')} left`}
            </Badge>
          ) : offer.status === 'accepted' ? (
            <Badge tone="success">Accepted</Badge>
          ) : offer.status === 'declined' ? (
            <Badge tone="danger">Declined</Badge>
          ) : (
            <Badge>Expired</Badge>
          )}
        </div>
        <p className="text-sm text-muted">{ukDateTime(b.scheduled_at)}</p>
      </header>

      {/* Payment breakdown — commission was previously invisible to providers. */}
      <Card className="!p-4 bg-white space-y-3">
        <div>
          <h2 className="font-mono-utility text-caption uppercase tracking-wider text-muted">
            You receive
          </h2>
          <p className="font-mono-utility text-display-sm font-extrabold tabular-nums text-ink">
            {earnings ? pence(earnings.net) : '—'}
          </p>
        </div>
        {earnings ? (
          <>
            <dl className="space-y-1.5 text-body-sm">
              <div className="flex justify-between">
                <dt className="text-muted">Job value</dt>
                <dd className="font-mono-utility text-ink">{pence(earnings.gross)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">
                  Platform commission{' '}
                  {earnings.bps > 0 && `(${(earnings.bps / 100).toFixed(1)}%)`}
                </dt>
                <dd className="font-mono-utility text-danger">−{pence(earnings.commission)}</dd>
              </div>
            </dl>
            <p className="text-caption text-muted">
              Paid by {b.payment_method === 'cash' ? 'cash on completion' : 'card'}.
            </p>
          </>
        ) : (
          <p className="text-sm text-muted">
            We could not load the payment breakdown for this job. Open it again, or contact support
            before accepting.
          </p>
        )}
      </Card>

      {/* Location */}
      <Card className="!p-4 bg-white space-y-3">
        <h2 className="font-mono-utility text-caption uppercase tracking-wider text-muted">
          Where
        </h2>
        <div className="space-y-1">
          <p className="text-sm text-ink flex items-start gap-1.5">
            <AnimatedIcon icon={Location01Icon} size={16} variant="bounce" className="shrink-0 text-muted mt-0.5" />
            <span>
              {[b.address?.line1, b.address?.line2, b.address?.city, b.address?.postcode]
                .filter(Boolean)
                .join(', ') || 'Address available after accepting'}
            </span>
          </p>
          <div className="flex items-center justify-between gap-2 pt-1">
            <p className="text-sm text-ink">
              {distance
                ? `~${distance} straight line`
                : distanceUnavailable
                  ? 'Distance unavailable'
                  : '—'}
            </p>
            {lat != null && lng != null && (
              <DirectionsLink lat={lat} lng={lng} size="sm" variant="outline">
                Open in Maps
              </DirectionsLink>
            )}
          </div>
        </div>
        {mapUrl && (
          <div className="h-48 rounded-xl overflow-hidden border border-hairline skeleton-shimmer">
            <iframe
              title="Route to the job address"
              width="100%"
              height="100%"
              style={{ border: 0 }}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              src={mapUrl}
            />
          </div>
        )}
      </Card>

      {/* Customer + notes */}
      <Card className="!p-4 bg-white space-y-3">
        <h2 className="font-mono-utility text-caption uppercase tracking-wider text-muted">
          Customer
        </h2>
        <div className="flex items-center gap-2 text-sm">
          <span className="text-ink">{b.customer?.full_name ?? 'Customer'}</span>
          {b.customer?.rating_count > 0 ? (
            <>
              <RatingStars value={Number(b.customer.rating_avg ?? 0)} />
              <span className="text-xs text-muted">({b.customer.rating_count})</span>
            </>
          ) : (
            <Badge>New customer</Badge>
          )}
        </div>
        {b.notes && (
          <div className="rounded-xl bg-bg/60 p-3">
            <p className="font-mono-utility text-caption uppercase tracking-wider text-muted mb-1">
              Notes from customer
            </p>
            <p className="text-sm text-charcoal whitespace-pre-wrap">{b.notes}</p>
          </div>
        )}
      </Card>

      {offer.status === 'declined' && offer.decline_reason && (
        <p className="text-xs text-muted">
          You declined this offer:{' '}
          {DECLINE_REASONS.find((r) => r.value === offer.decline_reason)?.label ??
            offer.decline_reason}
        </p>
      )}

      {err && (
        <p className="flex items-center gap-1.5 text-sm text-danger">
          <AnimatedIcon icon={AlertCircleIcon} size={16} variant="wiggle" className="shrink-0" />
          {err}
        </p>
      )}

      {isLive && (
        <div className="fixed inset-x-0 above-tabbar z-sticky border-t border-hairline bg-white p-4 lg:static lg:border-0 lg:bg-transparent lg:p-0">
          {declining ? (
            <div className="space-y-3">
              <fieldset>
                <legend className="text-xs font-semibold text-ink mb-2">
                  Why are you declining?
                </legend>
                <div className="flex flex-wrap gap-2">
                  {DECLINE_REASONS.map((r) => (
                    <button
                      key={r.value}
                      type="button"
                      onClick={() => setReason(r.value)}
                      aria-pressed={reason === r.value}
                      className={`tap rounded-full border px-3 py-1.5 text-xs transition ${
                        reason === r.value
                          ? 'border-ink bg-ink text-bg'
                          : 'border-hairline bg-white text-muted hover:border-ink hover:text-ink'
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </fieldset>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => setDeclining(false)}
                  disabled={!!busy}
                >
                  Back
                </Button>
                <Button className="flex-1" onClick={() => respond(false)} disabled={!!busy}>
                  {busy === 'decline' ? 'Declining…' : 'Confirm decline'}
                </Button>
              </div>
              <p className="text-caption text-muted text-center">
                Declining is optional to explain, but it helps us send you better jobs.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {trainingGate && (
                <div className="rounded-xl border border-danger/30 bg-danger/5 px-3 py-2.5 text-xs text-ink">
                  <p className="font-semibold">{trainingGate.message}</p>
                  <Link
                    href={trainingGate.href}
                    className="mt-1 inline-block font-semibold text-accent underline"
                  >
                    Open training
                  </Link>
                </div>
              )}
              <div className="flex flex-col gap-2">
                <Button
                  variant="primary"
                  size="block"
                  className="font-semibold"
                  onClick={() => respond(true)}
                  disabled={!!busy || Boolean(trainingGate)}
                >
                  {busy === 'accept' ? 'Accepting…' : 'Accept job'}
                </Button>
                <Button
                  variant="outline"
                  size="block"
                  onClick={() => setDeclining(true)}
                  disabled={!!busy}
                >
                  Decline
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {!isLive && offer.status === 'accepted' && (
        <LinkButton href={`/jobs/${offer.booking_id}`} className="w-full">
          Open job
        </LinkButton>
      )}
    </div>
  );
}
