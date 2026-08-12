'use client';
import * as React from 'react';
import Link from 'next/link';
import { Button, Card, Badge, EmptyState, RatingStars } from '@urban-assist/ui';
import { pence, ukDateTime } from '@urban-assist/lib';
import { getSupabaseBrowser as supabase } from '@urban-assist/db/browser';
import { OfferCard } from './offer-card';
import type { WeeklyEarning } from '../../lib/weekly-earnings';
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
          <p className="font-mono-utility text-muted">Today</p>
          <h1 className="font-display text-2xl font-bold text-ink">{greet()}</h1>
        </div>
        <button
          onClick={toggleOnline}
          disabled={toggling}
          role="switch"
          aria-checked={online}
          aria-label="Accept job offers"
          className="tap flex items-center gap-2 rounded-full border border-hairline bg-white px-3.5 py-1.5 text-xs font-medium text-ink transition hover:border-ink"
        >
          <span className={`h-2 w-2 rounded-full ${online ? 'bg-success animate-pulse' : 'bg-muted'}`} />
          Status: {online ? 'ONLINE' : 'OFFLINE'}
        </button>
      </header>

      {/* Prominent stats */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Card className="flex flex-col gap-1 border border-hairline p-4 bg-white shadow-card rounded-xl">
          <span className="font-mono-utility text-[11px] uppercase tracking-wider text-muted">Today's Earnings</span>
          <span className="font-mono-utility text-2xl font-extrabold tabular-nums text-ink">{pence(earningsToday)}</span>
        </Card>
        <Card className="flex flex-col gap-1 border border-hairline p-4 bg-white shadow-card rounded-xl">
          <span className="font-mono-utility text-[11px] uppercase tracking-wider text-muted">Completion Rate</span>
          <span className="font-display text-2xl font-extrabold text-success-deep">
            {completionRate === null ? '-' : `${completionRate}%`}
          </span>
        </Card>
        {/* Links to the offers list — otherwise the only way to see an offer is to
            catch the realtime modal while the app happens to be open. */}
        <Link href="/offers" className="tap col-span-2 sm:col-span-1">
          <Card className="h-full flex flex-col gap-1 border border-hairline p-4 bg-white shadow-card rounded-xl transition hover:border-ink">
            <span className="font-mono-utility text-[11px] uppercase tracking-wider text-muted">New Requests</span>
            <span className="font-display text-2xl font-extrabold text-ink">
              {offer ? '1 Pending' : '0 Pending'}
            </span>
            <span className="text-[11px] text-accent-deep">View all offers →</span>
          </Card>
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Card className="!p-3 flex flex-col justify-between bg-white border border-hairline rounded-xl">
          <div className="font-mono-utility text-xs text-muted">Rating</div>
          <div className="mt-1 flex items-center gap-1.5">
            <span className="font-display text-lg font-bold">{Number(profile.rating_avg ?? 0).toFixed(1)}</span>
            {/* showValue off: the bold numeral on the left already prints it. */}
            <RatingStars value={Number(profile.rating_avg ?? 0)} showValue={false} />
          </div>
          <div className="text-[11px] text-muted mt-1">{profile.rating_count ?? 0} reviews</div>
        </Card>
        <Stat label="Accept rate" value={`${Math.round(Number(profile.acceptance_rate ?? 1) * 100)}%`} />
      </div>

      {/* Weekly Earnings Chart - Desktop Only */}
      <Card className="hidden lg:block border border-hairline bg-white p-5 rounded-xl shadow-card">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-display text-xs font-bold text-ink uppercase tracking-wider">Weekly Earnings Chart</h3>
          <span className="text-xs text-muted">Last 7 Days</span>
        </div>
        <div className="flex items-end justify-between h-40 px-4 pt-4 border-b border-hairline">
          {weeklyEarnings.map((bar) => (
            <div key={bar.day} className="flex flex-col items-center gap-2 w-10 group relative justify-end h-full">
              {/* Tooltip */}
              <span className="absolute -top-8 scale-0 transition-all rounded bg-ink px-2 py-1 text-[11px] text-bg group-hover:scale-100 font-mono-utility">
                {pence(bar.amountPence)}
              </span>
              {/* Bar */}
              <div
                className="w-6 rounded-t bg-accent/80 transition group-hover:bg-accent"
                style={{ height: `${bar.heightPercent}%` }}
              />
              {/* Label */}
              <span className="text-[11px] text-muted font-mono-utility">{bar.day}</span>
            </div>
          ))}
        </div>
      </Card>

      {/* Weekly earnings — compact mobile view */}
      <Card className="border border-hairline bg-white p-4 shadow-card lg:hidden">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-display text-xs font-bold uppercase tracking-wider text-ink">Weekly earnings</h3>
          <span className="text-xs text-muted">Last 7 days</span>
        </div>
        <div className="flex h-28 items-end justify-between gap-2 border-b border-hairline px-1 pt-2">
          {weeklyEarnings.map((bar) => (
            <div key={bar.day} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5">
              <span className="font-mono-utility text-[11px] text-muted">{pence(bar.amountPence)}</span>
              <div
                className="w-full max-w-5 rounded-t bg-accent/80"
                style={{ height: `${bar.heightPercent}%` }}
              />
              <span className="font-mono-utility text-[11px] text-muted">{bar.day.slice(0, 1)}</span>
            </div>
          ))}
        </div>
      </Card>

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
          <h2 className="font-display text-lg">Today&apos;s schedule</h2>
          <Link href="/jobs" className="tap text-xs text-accent-deep hover:underline">
            All jobs →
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

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <Card className="!p-3">
      <div className="font-mono-utility text-muted">{label}</div>
      <div className="font-display text-lg">{value}</div>
      {sub && <div className="text-[11px] text-muted">{sub}</div>}
    </Card>
  );
}

function greet() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

