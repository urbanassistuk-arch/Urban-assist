'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  Badge,
  EmptyState,
  RatingStars,
  Switch,
  AnimatedIcon,
  LinkButton,
  toast,
} from '@urban-assist/ui';
import { ArrowRight01Icon } from '@hugeicons/core-free-icons';
import { pence, ukDateTime } from '@urban-assist/lib';
import { getSupabaseBrowser as supabase } from '@urban-assist/db/browser';
import { OfferCard } from './offer-card';
import type { WeeklyEarning } from '../../lib/weekly-earnings';
import { WeeklyEarningsChart } from '../../components/weekly-earnings-chart';
import { commissionResolver, type CommissionTable } from '../../lib/provider-data';
import { postCurrentLocation } from '../../lib/post-location';
import { nextJob } from '../../lib/next-job';
import { DirectionsLink } from '../../components/directions-link';

export function Dashboard({
  profile,
  jobsToday,
  openOffer: initialOffer,
  commissionTable,
  weeklyEarnings,
  completionRate,
}: {
  profile: any;
  jobsToday: any[];
  openOffer: any | null;
  commissionTable: CommissionTable;
  weeklyEarnings: WeeklyEarning[];
  completionRate: number | null;
}) {
  const [online, setOnline] = React.useState<boolean>(!!profile?.is_online);
  const [offer, setOffer] = React.useState(initialOffer);
  const [toggling, setToggling] = React.useState(false);
  const commissionFor = React.useMemo(() => commissionResolver(commissionTable), [commissionTable]);

  // Live: listen for new offers landing in `notifications`.
  React.useEffect(() => {
    const sb = supabase();
    const ch = sb
      .channel(`provider-${profile.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: `profile_id=eq.${profile.id}` },
        async (payload) => {
          const n = payload.new as any;
          if (n.type !== 'offer.new') return;
          // Fetch the offer fresh so we have booking + address.
          const { data } = await sb
            .from('booking_offers')
            .select(
              'id, booking_id, offered_at, responds_by, booking:bookings(id,short_code,scheduled_at,total_pence,price_pence,notes,category_id,category:service_categories(name),address:addresses(line1,postcode,lat,lng))',
            )
            .eq('id', n.payload.offer_id)
            .single();
          if (data)
            setOffer({
              ...(data as any),
              commission_bps: commissionFor((data as any).booking?.category_id),
            });
        },
      )
      .subscribe();
    return () => {
      sb.removeChannel(ch);
    };
  }, [profile.id, commissionFor]);

  const shown = toggling ? !online : online;

  async function toggleOnline() {
    setToggling(true);
    const next = !online;
    try {
      const res = await fetch('/api/online', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ online: next }),
      });
      if (!res.ok) {
        toast('Could not change your status', 'error');
        return;
      }
      setOnline(next);
      if (next) void postCurrentLocation();
    } catch {
      toast('Could not change your status', 'error');
    } finally {
      setToggling(false);
    }
  }

  const earningsToday = jobsToday
    .filter((j) => j.status === 'completed')
    .reduce((s, j) => s + (j.price_pence ?? 0), 0);

  const next = nextJob(jobsToday, new Date());

  return (
    <div className="space-y-4 py-2 pb-24 lg:pb-0">
      {/* Header: greeting left, desktop switch right */}
      <header className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-ink">{greet()}</h1>
        </div>
        <div className="hidden lg:flex items-center gap-2">
          <span className="text-xs font-medium text-ink">{shown ? 'Online' : 'Offline'}</span>
          <Switch
            checked={online}
            pending={toggling}
            onCheckedChange={toggleOnline}
            label="Accept job offers"
          />
        </div>
      </header>

      {/* Hero (tonal, borderless) */}
      <section className="rounded-2xl bg-surface-sunk p-5">
        <div className="font-mono-utility text-caption uppercase tracking-wider text-muted">
          Today
        </div>
        <div className="mt-1 font-mono-utility text-display-sm font-extrabold tabular-nums text-ink">
          {pence(earningsToday)}
        </div>

        <div className="mt-4 pt-3">
          {next ? (
            <div className="flex items-center justify-between gap-3">
              <Link href={`/jobs/${next.id}`} className="tap flex-1 min-w-0">
                <div className="font-mono-utility text-caption uppercase tracking-wider text-muted">
                  Next job
                </div>
                <div className="text-body-sm font-medium text-ink truncate">
                  {next.category?.name ?? 'Job'} · {ukDateTime(next.scheduled_at)}
                </div>
                <div className="text-body-sm text-ink truncate">
                  {[next.address?.line1, next.address?.postcode].filter(Boolean).join(', ')}
                </div>
              </Link>
              {next.address?.lat != null && next.address?.lng != null && (
                <DirectionsLink
                  lat={next.address.lat}
                  lng={next.address.lng}
                  size="sm"
                  variant="outline"
                >
                  Directions
                </DirectionsLink>
              )}
            </div>
          ) : (
            <div className="text-body-sm text-ink">No more jobs today</div>
          )}
        </div>
      </section>

      {/* Metric ribbon: 3-cell dl with divide-x divide-hairline */}
      <dl className="grid grid-cols-3 divide-x divide-hairline">
        <div className="px-3 text-center">
          <dt className="font-mono-utility text-caption uppercase tracking-wider text-muted">
            Completion
          </dt>
          <dd className="mt-1 font-mono-utility text-title-xs font-bold tabular-nums text-ink">
            {completionRate === null ? '—' : `${completionRate}%`}
          </dd>
        </div>
        <div className="px-3 text-center">
          <dt className="font-mono-utility text-caption uppercase tracking-wider text-muted">
            Accept rate
          </dt>
          <dd className="mt-1 font-mono-utility text-title-xs font-bold tabular-nums text-ink">
            {`${Math.round(Number(profile?.acceptance_rate ?? 1) * 100)}%`}
          </dd>
        </div>
        <div className="px-3 text-center">
          <dt className="font-mono-utility text-caption uppercase tracking-wider text-muted">
            Rating
          </dt>
          <dd className="mt-1 flex items-center justify-center gap-1 font-mono-utility text-title-xs font-bold tabular-nums text-ink">
            <span>{Number(profile?.rating_avg ?? 0).toFixed(1)}</span>
            <RatingStars value={Number(profile?.rating_avg ?? 0)} showValue={false} />
          </dd>
          <dd className="font-mono-utility text-caption text-muted">
            ({profile?.rating_count ?? 0})
          </dd>
        </div>
      </dl>

      {/* Pending offers row */}
      <Link
        href="/offers"
        className="tap flex items-center justify-between border-y border-hairline py-3 text-ink font-semibold"
      >
        <span>{offer ? '1 offer waiting' : 'No offers waiting'}</span>
        <AnimatedIcon
          icon={ArrowRight01Icon}
          size={16}
          strokeWidth={2.25}
          variant="slide-right"
          className="text-ink"
        />
      </Link>

      {/* Weekly earnings chart */}
      <WeeklyEarningsChart data={weeklyEarnings} />

      {/* KYC block */}
      {profile?.kyc_status !== 'approved' && (
        <div className="rounded-2xl bg-amber/10 p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="font-semibold text-amber-deep">Verification pending</div>
              <p className="text-body-sm text-ink">
                Upload your ID, insurance and any certifications to start accepting jobs.
              </p>
            </div>
            <LinkButton href="/onboarding" size="sm">Continue</LinkButton>
          </div>
        </div>
      )}

      {offer && <OfferCard offer={offer} onResolved={() => setOffer(null)} />}

      {/* Today's schedule */}
      <section>
        <div className="mb-2 flex items-baseline justify-between">
          <h2 className="font-display text-lg font-bold text-ink">Today&apos;s schedule</h2>
          <Link
            href="/jobs"
            className="tap group inline-flex items-center gap-1 text-xs font-semibold text-accent-deep hover:underline"
          >
            All jobs{' '}
            <AnimatedIcon
              icon={ArrowRight01Icon}
              size={14}
              strokeWidth={2.25}
              variant="slide-right"
            />
          </Link>
        </div>
        {!jobsToday.length ? (
          <EmptyState
            title="No jobs scheduled today"
            description={
              online
                ? "We'll send offers when there's a match nearby."
                : 'Go online to start receiving offers.'
            }
          />
        ) : (
          <ul className="divide-y divide-hairline">
            {jobsToday.map((j) => (
              <li key={j.id}>
                <Link href={`/jobs/${j.id}`} className="tap flex items-center gap-3 py-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-ink">{j.category?.name ?? 'Job'}</span>
                      <Badge tone={j.status === 'completed' ? 'success' : 'accent'}>
                        {j.status.replace(/_/g, ' ')}
                      </Badge>
                    </div>
                    <div className="text-body-sm text-ink">
                      {ukDateTime(j.scheduled_at)} ·{' '}
                      {[j.address?.line1, j.address?.postcode].filter(Boolean).join(', ')}
                    </div>
                    <div className="font-mono-utility text-caption text-muted">#{j.short_code}</div>
                  </div>
                  <div className="text-right font-mono-utility text-title-xs font-bold tabular-nums text-ink">
                    {pence(j.total_pence)}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Docked availability bar (mobile). A region, not a nav: it holds one
          control and no links, so a nav landmark would mislead screen readers. */}
      <div
        role="region"
        aria-label="Availability"
        className="fixed inset-x-0 above-tabbar z-sticky flex items-center justify-between border-t border-hairline bg-white px-4 py-3 lg:hidden"
      >
        <span className="font-semibold text-ink">
          {shown ? 'Online — receiving offers' : 'Offline'}
        </span>
        <Switch
          checked={online}
          pending={toggling}
          onCheckedChange={toggleOnline}
          label="Accept job offers"
        />
      </div>
    </div>
  );
}

function greet() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}
