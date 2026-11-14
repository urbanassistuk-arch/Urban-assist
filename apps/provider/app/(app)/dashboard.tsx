'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Badge,
  EmptyState,
  RatingStars,
  Switch,
  AnimatedIcon,
  LinkButton,
  toast,
} from '@urban-assist/ui';
import { ArrowRight01Icon, Tick02Icon } from '@hugeicons/core-free-icons';
import { pence, ukDateTime } from '@urban-assist/lib';
import { getSupabaseBrowser as supabase } from '@urban-assist/db/browser';
import { OfferCard } from './offer-card';
import type { WeeklyEarning } from '../../lib/weekly-earnings';
import { WeeklyEarningsChart } from '../../components/weekly-earnings-chart';
import { commissionResolver, type CommissionTable } from '../../lib/provider-data';
import { postCurrentLocation } from '../../lib/post-location';
import { nextJob } from '../../lib/next-job';
import { DirectionsLink } from '../../components/directions-link';
import { ScheduleEmptyIllustration } from '../../components/empty-illustrations';
import { OFFER_PUSH_EVENT } from './push-registrar';
import { ONLINE_CHANGED_EVENT } from '../../components/presence-heartbeat';

const OFFER_COLUMNS =
  'id, booking_id, offered_at, responds_by, booking:bookings(id,short_code,scheduled_at,total_pence,price_pence,payment_method,notes,category_id,category:service_categories(name),address:addresses(line1,postcode,lat,lng))';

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
  const router = useRouter();
  const [offer, setOffer] = React.useState(initialOffer);
  const [toggling, setToggling] = React.useState(false);
  const commissionFor = React.useMemo(() => commissionResolver(commissionTable), [commissionTable]);

  // Live offers. Realtime is the fast path, but a websocket on weak signal
  // drops silently and rows inserted while it was down are never replayed. So:
  // re-fetch the newest pending offer when the channel (re)subscribes, poll
  // every 30s while it is not subscribed, and on app resume / reconnect /
  // foreground FCM push.
  React.useEffect(() => {
    const sb = supabase();
    let alive = true;
    let subscribed = false;

    const show = (data: any) => {
      if (!alive || !data) return;
      setOffer((cur: any) =>
        cur?.id === data.id
          ? cur
          : { ...data, commission_bps: commissionFor(data.booking?.category_id) },
      );
    };

    const fetchOffer = async (offerId?: string) => {
      let q = sb
        .from('booking_offers')
        .select(OFFER_COLUMNS)
        .eq('provider_id', profile.id)
        .eq('status', 'pending');
      q = offerId ? q.eq('id', offerId) : q.order('offered_at', { ascending: false });
      const { data } = await q.limit(1).maybeSingle();
      show(data);
    };

    const ch = sb
      .channel(`provider-${profile.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: `profile_id=eq.${profile.id}` },
        (payload) => {
          const n = payload.new as any;
          if (n.type === 'offer.new') void fetchOffer(n.payload?.offer_id);
        },
      )
      .subscribe((status) => {
        const wasSubscribed = subscribed;
        subscribed = status === 'SUBSCRIBED';
        // Anything inserted while the socket was down is only visible by asking.
        if (subscribed && !wasSubscribed) void fetchOffer();
      });

    const poll = setInterval(() => {
      if (!subscribed) void fetchOffer();
    }, 30_000);
    const onResume = () => {
      if (document.visibilityState === 'visible') void fetchOffer();
    };
    const onOnline = () => void fetchOffer();
    const onPush = (e: Event) => void fetchOffer((e as CustomEvent<{ offer_id?: string }>).detail?.offer_id);
    document.addEventListener('visibilitychange', onResume);
    window.addEventListener('online', onOnline);
    window.addEventListener(OFFER_PUSH_EVENT, onPush);

    return () => {
      alive = false;
      clearInterval(poll);
      document.removeEventListener('visibilitychange', onResume);
      window.removeEventListener('online', onOnline);
      window.removeEventListener(OFFER_PUSH_EVENT, onPush);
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
      window.dispatchEvent(new CustomEvent(ONLINE_CHANGED_EVENT, { detail: { online: next } }));
      if (next) void postCurrentLocation();
    } catch {
      toast('Could not change your status', 'error');
    } finally {
      setToggling(false);
    }
  }

  // What was earned today, not what was scheduled today: a job booked for tomorrow
  // but completed now read as £0.00 here while the chart below showed it. The last
  // bar of the weekly series is today (London).
  const earningsToday = weeklyEarnings.at(-1)?.amountPence ?? 0;

  const next = nextJob(jobsToday, new Date());

  // First-run composition: no jobs today, nothing earned this week, no
  // completion history. The zeros carry no information, so the hero, metric
  // ribbon and chart stand down and one activation card owns the screen.
  const isFresh =
    jobsToday.length === 0 &&
    weeklyEarnings.every((w) => !w.amountPence) &&
    completionRate == null;
  // Semi-active quiet mode: history exists but the last 7 days total zero.
  // Seven flat bars plus £0.00 noise is a dead week shouting; collapse the
  // analytics to one honest line and let the rest of the screen breathe.
  const weekTotalPence = weeklyEarnings.reduce((s, w) => s + (w.amountPence ?? 0), 0);
  const deadWeek = !isFresh && weekTotalPence === 0;
  const verified = profile?.kyc_status === 'approved';

  return (
    <div className="space-y-4 py-2 pb-[calc(57px+var(--tabbar-clearance)+env(safe-area-inset-bottom)+1.5rem)] lg:pb-0">
      {/* Bottom clearance = docked toggle (min-h-14 + border) + tab bar +
          home indicator + breathing room, mobile only. Without the docked
          share, the last card slides underneath the fixed footers. */}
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

      {isFresh ? (
        <ActivationCard verified={verified} online={shown} />
      ) : (
        <>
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
          ) : jobsToday.length ? (
            /* Day done, jobs behind us — but when the day never started the
               section's own empty state owns this message, so say nothing
               here rather than repeating it twice on one screen. */
            <div className="text-body-sm text-ink">No more jobs today</div>
          ) : null}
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
          {/* No ratings yet: one em-dash like Completion, not three ways of
              saying zero (0.0 + empty stars + (0)). */}
          {Number(profile?.rating_count ?? 0) > 0 ? (
            <>
              <dd className="mt-1 flex items-center justify-center gap-1 font-mono-utility text-title-xs font-bold tabular-nums text-ink">
                <span>{Number(profile?.rating_avg ?? 0).toFixed(1)}</span>
                <RatingStars value={Number(profile?.rating_avg ?? 0)} showValue={false} />
              </dd>
              <dd className="font-mono-utility text-caption text-muted">
                ({profile?.rating_count ?? 0})
              </dd>
            </>
          ) : (
            <dd className="mt-1 font-mono-utility text-title-xs font-bold tabular-nums text-ink">
              —
            </dd>
          )}
        </div>
      </dl>
        </>
      )}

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

      {/* Weekly earnings — hidden while fresh; collapsed to one line on a
          dead week with history. Seven zeros are noise either way. */}
      {!isFresh &&
        (deadWeek ? (
          <p className="rounded-2xl bg-surface-sunk px-4 py-3 text-center text-sm text-muted">
            No earnings in the last 7 days
          </p>
        ) : (
          <WeeklyEarningsChart data={weeklyEarnings} />
        ))}

      {/* KYC block. On fresh accounts the activation card above owns the
          verification step, so this renders only once there is history. */}
      {!verified && !isFresh && (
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

      {offer && (
        <OfferCard
          offer={offer}
          onResolved={() => setOffer(null)}
          // Straight to the job, as the offer detail page does. Staying here showed
          // "No offers waiting" with no sign of the job just accepted.
          onAccepted={(bookingId) => router.push(`/jobs/${bookingId}`)}
        />
      )}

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
            illustration={<ScheduleEmptyIllustration />}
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

      {/* Docked availability toggle (mobile). The whole bar is one switch, so
          the thumb target is full-width × 56px instead of a 44px knob at the
          far edge. Same role, label and optimistic state as the header Switch;
          a region/nav landmark would mislead screen readers, so the button's
          own role carries the meaning. */}
      <button
        type="button"
        role="switch"
        aria-checked={shown}
        aria-label="Accept job offers"
        disabled={toggling}
        onClick={toggleOnline}
        className="tap fixed inset-x-0 above-tabbar z-sticky flex min-h-14 items-center justify-between gap-3 border-t border-hairline bg-white px-4 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50 disabled:pointer-events-none lg:hidden"
      >
        <span className="font-semibold text-ink">
          {shown ? 'Online — receiving offers' : 'Offline'}
        </span>
        <span
          aria-hidden="true"
          className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors duration-base ease-out-soft ${shown ? 'bg-accent' : 'bg-hairline'}`}
        >
          {/* Flat knob on purpose: the provider lint pool ratchets decorative
              menu shadows, and white-on-tint reads cleanly without one. */}
          <span
            aria-hidden="true"
            className={`pointer-events-none inline-block h-6 w-6 rounded-full bg-white ring-0 transition-transform duration-base ease-out-soft ${shown ? 'translate-x-5' : 'translate-x-0'}`}
          />
        </span>
      </button>
    </div>
  );
}

/**
 * First-run hero: the single next step, not a report of zeros. Steps reflect
 * live state independently — verification gates on KYC, availability on the
 * switches — and the only button is Continue while verification is pending.
 */
function ActivationCard({ verified, online }: { verified: boolean; online: boolean }) {
  return (
    <section aria-labelledby="activation-heading" className="rounded-2xl bg-ink p-5 text-bg">
      <h2 id="activation-heading" className="font-display text-lg font-bold">
        {!verified
          ? 'Complete verification to start earning'
          : online
            ? "You're online"
            : 'Go online to receive offers'}
      </h2>
      {!verified && (
        <p className="mt-1 text-sm text-bg/70">Finish these to receive your first offers.</p>
      )}
      {verified && online && (
        <p className="mt-1 text-sm text-bg/70">
          We&apos;ll send offers when there&apos;s a match nearby.
        </p>
      )}
      <ul className="mt-4 space-y-2.5">
        <ActivationStep
          done={verified}
          step={1}
          title="Identity check"
          detail={verified ? 'Verified' : 'Unverified'}
        />
        <ActivationStep
          done={online}
          step={2}
          title="Availability"
          detail={online ? 'Receiving offers' : 'Offline'}
        />
      </ul>
      {!verified && (
        <LinkButton href="/onboarding" size="lg" className="mt-4 w-full">
          Continue
        </LinkButton>
      )}
    </section>
  );
}

function ActivationStep({
  done,
  step,
  title,
  detail,
}: {
  done: boolean;
  step: number;
  title: string;
  detail: string;
}) {
  return (
    <li className="flex items-center gap-3">
      {done ? (
        <AnimatedIcon
          icon={Tick02Icon}
          size={20}
          variant="pop"
          className="shrink-0 text-success"
          aria-hidden="true"
        />
      ) : (
        <span
          aria-hidden="true"
          className="grid h-5 w-5 shrink-0 place-items-center rounded-full border border-bg/40 font-mono-utility text-caption text-bg/70"
        >
          {step}
        </span>
      )}
      <div className="min-w-0">
        <div className="text-sm font-semibold text-bg">{title}</div>
        <div className="text-xs text-bg/70">{detail}</div>
      </div>
    </li>
  );
}

function greet() {
  // London hour, not the device's: the server renders this too, and a phone set to
  // another timezone made the two disagree (React hydration error #418) as well as
  // greeting a UK evening with "Good morning".
  const h = Number(
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', hourCycle: 'h23' }).format(new Date()),
  );
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}
