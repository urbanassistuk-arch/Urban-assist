'use client';
import * as React from 'react';
import Link from 'next/link';
import { Button, Card, Badge, EmptyState, RatingStars, Switch, AnimatedIcon } from '@urban-assist/ui';
import { ArrowRight01Icon } from '@hugeicons/core-free-icons';
import { pence, ukDateTime } from '@urban-assist/lib';
import { getSupabaseBrowser as supabase } from '@urban-assist/db/browser';
import { OfferCard } from './offer-card';
import type { WeeklyEarning } from '../../lib/weekly-earnings';
// Plain DOM chart, so no dynamic({ssr:false}) wrapper: that existed only to
// keep three.js/R3F out of the initial bundle. It now renders server-side with
// no loading skeleton to flash through.
import { WeeklyEarningsChart } from '../../components/weekly-earnings-chart';
import { commissionResolver, type CommissionTable } from '../../lib/provider-data';
import { postCurrentLocation } from '../../lib/post-location';

export function Dashboard({
  profile,
  jobsToday,
  openOffer: initialOffer,
  commissionTable,
  servicesCount,
  weeklyEarnings,
  completionRate,
}: {
  profile: any;
  jobsToday: any[];
  openOffer: any | null;
  commissionTable: CommissionTable;
  servicesCount: number;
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
              'id, booking_id, responds_by, booking:bookings(id,short_code,scheduled_at,total_pence,price_pence,category_id,category:service_categories(name),address:addresses(line1,postcode,lat,lng))',
            )
            .eq('id', n.payload.offer_id)
            .single();
          // Without price_pence + commission the takeover cannot state earnings,
          // and a realtime offer would show "—" where the server-rendered one
          // shows a figure.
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

  async function toggleOnline() {
    setToggling(true);
    const next = !online;
    await fetch('/api/online', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ online: next }),
    });
    // Refresh position on going online so distance scoring in findCandidates() works
    // off where the provider actually is, not the postcode geocoded at registration.
    if (next) void postCurrentLocation();
    setOnline(next);
    setToggling(false);
  }

  const earningsToday = jobsToday
    .filter((j) => j.status === 'completed')
    .reduce((s, j) => s + (j.price_pence ?? 0), 0);

  return (
    <div className="space-y-4 py-2">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-ink">{greet()}</h1>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-ink">{online ? 'Online' : 'Offline'}</span>
          <Switch
            checked={online}
            pending={toggling}
            onCheckedChange={toggleOnline}
            label="Accept job offers"
          />
        </div>
      </header>

      {/* All five stats in ONE grid. They used to be a 3-up followed by a
          separate 2-up, so the two rows sized their columns independently and
          the cards never lined up at 810px or 1440px. One grid, one column
          track, and `items-stretch` (the default) keeps equal heights. */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Stat label="Today's Earnings" value={pence(earningsToday)} />
        <Stat
          label="Completion Rate"
          value={completionRate === null ? '—' : `${completionRate}%`}
          tone="success"
        />
        {/* Links to the offers list — otherwise the only way to see an offer is to
            catch the realtime modal while the app happens to be open. */}
        <Link href="/offers" className="tap col-span-2 sm:col-span-1">
          <Stat
            label="New Requests"
            value={offer ? '1 Pending' : '0 Pending'}
            sub={
              <span className="flex items-center gap-1 font-semibold text-accent-deep">
                View all offers <AnimatedIcon icon={ArrowRight01Icon} size={14} strokeWidth={2.25} variant="slide-right" />
              </span>
            }
          />
        </Link>
        <Stat label="Rating" sub={`${profile.rating_count ?? 0} reviews`}>
          <span className="flex items-center gap-1.5">
            <span className="font-mono-utility text-2xl font-extrabold tabular-nums text-ink">
              {Number(profile.rating_avg ?? 0).toFixed(1)}
            </span>
            {/* showValue off: the bold numeral on the left already prints it. */}
            <RatingStars value={Number(profile.rating_avg ?? 0)} showValue={false} />
          </span>
        </Stat>
        <Stat
          label="Accept rate"
          value={`${Math.round(Number(profile.acceptance_rate ?? 1) * 100)}%`}
        />
      </div>

      {/* Weekly earnings */}
      <WeeklyEarningsChart data={weeklyEarnings} />

      {profile.kyc_status !== 'approved' && (
        <Card className="border-accent/50 bg-accent/5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="font-medium">Verification pending</div>
              <p className="text-sm text-muted">
                Upload your ID, insurance and any certifications to start accepting jobs.
              </p>
            </div>
            <Link href="/onboarding"><Button>Continue</Button></Link>
          </div>
        </Card>
      )}

      {servicesCount === 0 && (
        <Card>
          <div className="font-medium">Set up your services</div>
          <p className="mt-1 text-sm text-muted">
            Pick the categories you cover and set your prices.
          </p>
          <Link href="/onboarding/services"><Button className="mt-3">Add services</Button></Link>
        </Card>
      )}

      {offer && <OfferCard offer={offer} onResolved={() => setOffer(null)} />}

      <section>
        <div className="mb-2 flex items-baseline justify-between">
          <h2 className="font-display text-lg font-bold text-ink">Today&apos;s schedule</h2>
          <Link href="/jobs" className="tap group inline-flex items-center gap-1 text-xs font-semibold text-accent-deep hover:underline">
            All jobs <AnimatedIcon icon={ArrowRight01Icon} size={14} strokeWidth={2.25} variant="slide-right" />
          </Link>
        </div>
        {!jobsToday.length ? (
          <EmptyState
            title="No jobs scheduled today"
            description={online ? "We'll send offers when there's a match nearby." : 'Go online to start receiving offers.'}
          />
        ) : (
          <ul className="space-y-2">
            {jobsToday.map((j) => (
              <li key={j.id}>
                <Link href={`/jobs/${j.id}`}>
                  <Card className="flex items-center gap-3 transition hover:border-ink">
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-medium">{j.category?.name ?? 'Job'}</span>
                        <Badge tone={j.status === 'completed' ? 'success' : 'accent'}>{j.status.replace(/_/g, ' ')}</Badge>
                      </div>
                      <div className="text-xs text-muted">
                        {ukDateTime(j.scheduled_at)} · {[j.address?.line1, j.address?.postcode].filter(Boolean).join(', ')}
                      </div>
                      <div className="font-mono-utility text-muted">#{j.short_code}</div>
                    </div>
                    <div className="text-right font-mono-utility text-lg font-bold tabular-nums">{pence(j.total_pence)}</div>
                  </Card>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/**
 * The one stat card. Every dashboard figure goes through this so the label and
 * value typography cannot drift apart again — before this the five stats used
 * three different value fonts at two different sizes, and `Rating` was the only
 * one in display type while its neighbour was mono.
 *
 * Values are numbers, so they are mono + tabular-nums: the column does not
 * jiggle as figures change. `tone` colours the value only.
 */
function Stat({
  label,
  value,
  sub,
  tone = 'ink',
  children,
}: {
  label: string;
  value?: string;
  sub?: React.ReactNode;
  tone?: 'ink' | 'success';
  children?: React.ReactNode;
}) {
  return (
    <Card className="flex h-full flex-col gap-1 rounded-xl border border-hairline bg-white p-4 shadow-card">
      <span className="font-mono-utility text-[11px] uppercase tracking-wider text-muted">
        {label}
      </span>
      {children ?? (
        <span
          className={`font-mono-utility text-2xl font-extrabold tabular-nums ${
            tone === 'success' ? 'text-success-deep' : 'text-ink'
          }`}
        >
          {value}
        </span>
      )}
      {sub && <span className="text-[11px] text-muted">{sub}</span>}
    </Card>
  );
}

function greet() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

