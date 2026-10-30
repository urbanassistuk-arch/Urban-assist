import type { SupabaseClient } from '@supabase/supabase-js';
// Client-safe entry: client components import the pure helpers below (commission
// maths, JOB_FILTERS), and the root barrel re-exports server.ts, which is
// 'server-only' — the provider build fails on the transitive import.
import { OWN_PROFILE_COLUMNS } from '@urban-assist/db/browser';
import { OFFER_TTL_SECONDS } from '@urban-assist/utils/constants';

/**
 * Server-side loaders shared by the onboarding pages and their post-onboarding twins.
 *
 * /onboarding/services and (app)/services ran byte-identical four-query blocks, as did
 * /onboarding and (app)/documents. The pages differ only in chrome (headings, step
 * label, max-width), so the data loading lives here and the pages keep the layout.
 */

export async function loadServiceCatalog(db: SupabaseClient, providerId: string) {
  const [categoriesRes, subcategoriesRes, skusRes, mineRes] = await Promise.all([
    db.from('service_categories').select('*').order('sort_order'),
    db
      .from('service_subcategories')
      .select('id, category_id, slug, name')
      .order('sort_order'),
    db
      .from('service_skus')
      .select(
        'id, subcategory_id, slug, name, min_price_pence, max_price_pence, duration_mins',
      )
      .eq('is_active', true)
      .order('sort_order'),
    db
      .from('provider_services')
      .select('*, service_skus(id, name)')
      .eq('provider_id', providerId),
  ]);

  // A failed query used to be indistinguishable from an empty catalogue —
  // always leave a trace so "my services page is empty" is diagnosable.
  for (const [label, res] of [
    ['service_categories', categoriesRes],
    ['service_subcategories', subcategoriesRes],
    ['service_skus', skusRes],
    ['provider_services', mineRes],
  ] as const) {
    if (res.error) console.error(`[catalog] ${label} query failed`, res.error);
  }

  return {
    categories: categoriesRes.data ?? [],
    subcategories: subcategoriesRes.data ?? [],
    skus: skusRes.data ?? [],
    mine: mineRes.data ?? [],
  };
}

export async function loadProviderDocuments(db: SupabaseClient, providerId: string) {
  const [{ data: profile, error: profileErr }, { data: docs, error: docsErr }] =
    await Promise.all([
      db.from('profiles').select(OWN_PROFILE_COLUMNS).eq('id', providerId).single(),
      db.from('provider_documents').select('*').eq('provider_id', providerId),
    ]);
  if (profileErr) throw profileErr;
  // A failed document query would read as "you have uploaded nothing", which is
  // exactly the state that blocks a provider from working.
  if (docsErr) throw docsErr;

  return { profile, docs: docs ?? [] };
}

/** Columns a provider needs to judge an offer. Shared by the list and detail pages. */
const OFFER_SELECT = `
  id, booking_id, status, rank, offered_at, responds_by, responded_at, decline_reason,
  booking:bookings(
    id, short_code, scheduled_at, total_pence, price_pence, vat_pence, notes,
    payment_method, category_id,
    category:service_categories(id, name),
    address:addresses(line1, line2, city, postcode, lat, lng),
    customer:profiles!bookings_customer_id_fkey(id, full_name, rating_avg, rating_count)
  )
`;

/**
 * Loaders throw on query failure rather than returning `[]`.
 *
 * `?? []` made a broken query render the empty state — "no offers waiting" when
 * the truth was "we could not ask". Throwing routes it to the route's error.tsx,
 * which says so and offers a retry.
 */
export async function loadOffers(db: SupabaseClient, providerId: string) {
  const { data, error } = await db
    .from('booking_offers')
    .select(OFFER_SELECT)
    .eq('provider_id', providerId)
    .order('offered_at', { ascending: false })
    .limit(50);
  if (error) throw error;
  return data ?? [];
}

export async function loadOffer(db: SupabaseClient, providerId: string, offerId: string) {
  const { data, error } = await db
    .from('booking_offers')
    .select(OFFER_SELECT)
    .eq('id', offerId)
    .eq('provider_id', providerId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function loadProviderLocation(db: SupabaseClient, providerId: string) {
  const { data } = await db
    .from('provider_location')
    .select('lat, lng')
    .eq('provider_id', providerId)
    .maybeSingle();
  return data;
}

/**
 * Commission basis points per category, mirroring the SQL `commission_bps()`:
 * category rule, else the default (null category) rule, else 0.
 *
 * `commission_bps()` is `grant execute ... to service_role` only and
 * commission_rules has RLS enabled with no policies, so a provider cannot read
 * either directly — hence the service-role client. Rates are platform-wide
 * configuration, identical for every provider, so nothing user-scoped leaks,
 * which is why the table itself may cross to the client.
 */
export interface CommissionTable {
  byCategory: Record<string, number>;
  fallback: number;
}

export async function loadCommissionTable(admin: SupabaseClient): Promise<CommissionTable> {
  // A missed error here would render as 0% commission — "you keep everything" — so throw.
  const { data, error } = await admin.from('commission_rules').select('category_id, rate_bps');
  if (error) throw error;
  const byCategory: Record<string, number> = {};
  let fallback = 0;
  for (const r of data ?? []) {
    if (r.category_id) byCategory[r.category_id] = r.rate_bps;
    else fallback = r.rate_bps;
  }
  return { byCategory, fallback };
}

export function commissionResolver(table: CommissionTable) {
  return (categoryId?: string | null) =>
    (categoryId ? table.byCategory[categoryId] : undefined) ?? table.fallback;
}

export async function loadCommissionRates(admin: SupabaseClient) {
  return commissionResolver(await loadCommissionTable(admin));
}

/** Platform cut and provider take-home for a job, from its gross price in pence. */
export function splitCommission(pricePence: number, bps: number) {
  const commission = Math.round((pricePence * bps) / 10000);
  return { commission, net: pricePence - commission, bps };
}

export interface OfferEarnings {
  /** The commission base — the ex-VAT service price. */
  gross: number;
  commission: number;
  net: number;
  bps: number;
}

/**
 * The single source for "what this job pays me".
 *
 * The base is **`price_pence`**, not `total_pence`. `total_pence` is what the
 * customer pays including VAT; the payout SQL
 * (`202608030011_payouts_card_only_net.sql`) nets commission off `price_pence`,
 * so anything computed from the total overstates both the fee and the take-home.
 *
 * The three offer surfaces each used to answer this differently — the modal net
 * off price, the list gross off total, the detail commission off total — so the
 * same job showed three numbers. Every surface calls this now.
 *
 * Returns null when the figure is not knowable; callers must render "—" rather
 * than a zero, because a missing price is not a free job.
 */
export function offerEarnings(booking: any, bps: unknown): OfferEarnings | null {
  const gross = booking?.price_pence;
  if (typeof gross !== 'number' || typeof bps !== 'number') return null;
  return { gross, ...splitCommission(gross, bps) };
}

/** "after 15% commission" — the subtext that sits under every net figure. */
export function commissionNote(bps: number): string {
  return bps > 0 ? `after ${(bps / 100).toFixed(bps % 100 === 0 ? 0 : 1)}% commission` : 'no commission on this job';
}

/**
 * Window from the offer row in seconds:
 * round((Date.parse(responds_by) − Date.parse(offered_at)) / 1000), clamped ≥ 1;
 * falls back to OFFER_TTL_SECONDS when offered_at is missing.
 */
export function offerWindowSeconds(offer?: {
  responds_by?: string | null;
  offered_at?: string | null;
} | null): number {
  if (!offer?.responds_by || !offer?.offered_at) return OFFER_TTL_SECONDS;
  const start = Date.parse(offer.offered_at);
  const end = Date.parse(offer.responds_by);
  if (Number.isNaN(start) || Number.isNaN(end)) return OFFER_TTL_SECONDS;
  return Math.max(1, Math.round((end - start) / 1000));
}

/** Booking statuses grouped the way a provider thinks about their day. */
export const JOB_FILTERS = {
  active: ['assigned', 'on_the_way', 'arrived', 'in_progress'],
  completed: ['completed'],
  cancelled: ['cancelled', 'disputed'],
} as const;

export type JobFilter = keyof typeof JOB_FILTERS | 'all';

export async function loadJobs(db: SupabaseClient, providerId: string) {
  const { data, error } = await db
    .from('bookings')
    .select(
      `id, short_code, scheduled_at, status, price_pence, total_pence, payment_method,
       arrived_at, started_at, completed_at, cancelled_at, cancellation_reason, customer_id,
       category:service_categories(name),
       address:addresses(line1, postcode),
       items:booking_items(name)`,
    )
    .eq('provider_id', providerId)
    .order('scheduled_at', { ascending: false })
    .limit(200);
  if (error) throw error;
  return data ?? [];
}

/**
 * Booking ids this provider was *offered*. A job assigned to them with no offer row
 * came from an admin dispatch instead of the auto-cascade.
 *
 * booking_status_logs.strategy would say this directly, but that table is
 * admin-read-only, so the absence of an offer is the readable signal.
 */
export async function loadOfferedBookingIds(db: SupabaseClient, providerId: string) {
  const { data, error } = await db
    .from('booking_offers')
    .select('booking_id')
    .eq('provider_id', providerId);
  if (error) throw error;
  return new Set((data ?? []).map((o: any) => o.booking_id));
}

export interface PerformanceStats {
  ratingAvg: number;
  ratingCount: number;
  acceptanceRate: number | null;
  completionRate: number | null;
  cancellationRate: number | null;
  onTimeRate: number | null;
  onTimeSample: number;
  repeatCustomers: number;
  totalCompleted: number;
}

/**
 * Every rate returns null rather than a flattering default when its denominator is
 * zero — a provider with no history has no rate, and "100%" would be a claim the
 * data does not support.
 */
export function computePerformance(
  profile: any,
  jobs: any[],
): PerformanceStats {
  const completed = jobs.filter((j) => j.status === 'completed');
  const cancelled = jobs.filter((j) => j.status === 'cancelled');
  const finished = completed.length + cancelled.length;

  // Only jobs recorded since arrived_at existed can be judged; the rest are unknown,
  // not late. Excluding them keeps the metric honest instead of punishing history.
  const timed = completed.filter((j) => j.arrived_at && j.scheduled_at);
  const onTime = timed.filter(
    (j) => new Date(j.arrived_at).getTime() <= new Date(j.scheduled_at).getTime(),
  );

  const customerCounts = new Map<string, number>();
  for (const j of completed) {
    if (!j.customer_id) continue;
    customerCounts.set(j.customer_id, (customerCounts.get(j.customer_id) ?? 0) + 1);
  }

  return {
    ratingAvg: Number(profile?.rating_avg ?? 0),
    ratingCount: profile?.rating_count ?? 0,
    acceptanceRate:
      profile?.acceptance_rate === null || profile?.acceptance_rate === undefined
        ? null
        : Number(profile.acceptance_rate),
    completionRate: finished > 0 ? completed.length / finished : null,
    cancellationRate: finished > 0 ? cancelled.length / finished : null,
    onTimeRate: timed.length > 0 ? onTime.length / timed.length : null,
    onTimeSample: timed.length,
    repeatCustomers: [...customerCounts.values()].filter((n) => n > 1).length,
    totalCompleted: completed.length,
  };
}

/**
 * The onboarding journey, numbered in one place.
 *
 * /onboarding said "Step 3 of 3" while /onboarding/services said "Step 2 of 2" — two
 * files each counting a different journey. Both now read from here, so they cannot
 * disagree again.
 */
export const ONBOARDING_STEPS = {
  total: 3,
  register: 1, // /register — account, business and bank details
  identity: 2, // /onboarding — ID + selfie
  services: 3, // /onboarding/services — services and pricing
} as const;

export const stepLabel = (step: number, name: string) =>
  `Step ${step} of ${ONBOARDING_STEPS.total}: ${name}`;

/**
 * The provider's 50 most recent notifications, for the server render of
 * /notifications. Clearing them as read stays on the client — that is a write,
 * and a server component render must not mutate.
 */
export async function loadNotifications(db: SupabaseClient, providerId: string) {
  const { data } = await db
    .from('notifications')
    .select('id, type, payload, read_at, created_at')
    .eq('profile_id', providerId)
    .order('created_at', { ascending: false })
    .limit(50);
  return data ?? [];
}

export type EarningsTransaction = {
  id: string;
  type: 'booking' | 'payout';
  title: string;
  short_code?: string;
  date: string;
  amount_pence: number;
  status: string;
  method?: string;
};

/**
 * Completed bookings + payouts, merged into one dated ledger for /earnings.
 *
 * The three queries ran sequentially inside a client effect; Promise.all makes
 * them one wall-clock wait. The commission-net balance is NOT here — that comes
 * from /api/earnings/balance because commission rules are service-role-only,
 * and it keeps its own inline retry on the client.
 */
export async function loadEarnings(db: SupabaseClient, providerId: string) {
  const [{ data: profile }, { data: bookings }, { data: payouts }] = await Promise.all([
    db.from('profiles').select(OWN_PROFILE_COLUMNS).eq('id', providerId).single(),
    db
      .from('bookings')
      .select(
        'id, short_code, completed_at, created_at, price_pence, payment_method, category:service_categories(name)',
      )
      .eq('provider_id', providerId)
      .eq('status', 'completed')
      .order('completed_at', { ascending: false }),
    db
      .from('payouts')
      .select('*')
      .eq('provider_id', providerId)
      .order('created_at', { ascending: false }),
  ]);

  const transactions: EarningsTransaction[] = [
    ...(bookings ?? []).map((b: any) => ({
      id: b.id,
      type: 'booking' as const,
      title: b.category?.name || 'Service',
      short_code: b.short_code,
      date: b.completed_at || b.created_at,
      amount_pence: b.price_pence,
      status: 'succeeded',
      method: b.payment_method,
    })),
    ...(payouts ?? []).map((po: any) => ({
      id: po.id,
      type: 'payout' as const,
      title: 'Stripe Payout',
      date: po.created_at,
      amount_pence: po.amount_pence,
      status: po.status,
    })),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  return { profile, transactions };
}

/**
 * Profile, reviews received and support tickets for /account, in one batch.
 * Three sequential queries in a client effect became one Promise.all.
 */
export async function loadAccount(db: SupabaseClient, providerId: string) {
  const [{ data: profile }, { data: reviews }, { data: tickets }] = await Promise.all([
    db.from('profiles').select(OWN_PROFILE_COLUMNS).eq('id', providerId).single(),
    db
      .from('reviews')
      .select('id, rating, comment, created_at, author:profiles!reviews_author_id_fkey(full_name)')
      .eq('target_id', providerId)
      .eq('direction', 'customer_to_provider')
      .order('created_at', { ascending: false }),
    db
      .from('support_tickets')
      .select('*')
      .eq('raised_by', providerId)
      .order('created_at', { ascending: false }),
  ]);

  return { profile, reviews: reviews ?? [], tickets: tickets ?? [] };
}

export type ScheduleDayWindow = { enabled: boolean; start: string; end: string };

/** DB convention: weekday 0 = Sunday, matching JS getDay(). */
export function defaultScheduleWeek(): Record<number, ScheduleDayWindow> {
  const wk: Record<number, ScheduleDayWindow> = {};
  for (let d = 0; d < 7; d++) wk[d] = { enabled: false, start: '09:00', end: '17:00' };
  return wk;
}

/**
 * Upcoming jobs, recent history, the availability week and booked time off for
 * /schedule.
 *
 * This is where server rendering actually buys something: the four queries ran
 * one after another inside a client effect, so the page waited on four
 * round-trips in series. Promise.all makes them one.
 */
export async function loadSchedule(db: SupabaseClient, providerId: string) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const jobColumns =
    'id, short_code, scheduled_at, status, price_pence, total_pence, category:service_categories(name), address:addresses(line1,postcode)';

  const [{ data: jobs }, { data: history }, { data: slots }, { data: timeOff }] =
    await Promise.all([
      db
        .from('bookings')
        .select(jobColumns)
        .eq('provider_id', providerId)
        .gte('scheduled_at', today.toISOString())
        .in('status', ['assigned', 'on_the_way', 'arrived', 'in_progress'])
        .order('scheduled_at'),
      db
        .from('bookings')
        .select(jobColumns)
        .eq('provider_id', providerId)
        .in('status', ['completed', 'cancelled', 'disputed'])
        .order('scheduled_at', { ascending: false })
        .limit(20),
      db
        .from('availability_slots')
        .select('*')
        .eq('provider_id', providerId)
        .order('weekday')
        .order('start_time'),
      db
        .from('time_off')
        .select('*')
        .eq('provider_id', providerId)
        .gte('end_date', today.toISOString().split('T')[0])
        .order('start_date'),
    ]);

  // ponytail: one window per day; multi-slot days collapse to first — extend to
  // multi-window when a provider asks. The Set stays here: it cannot cross the
  // server/client boundary.
  const week = defaultScheduleWeek();
  const claimed = new Set<number>();
  for (const s of slots ?? []) {
    if (claimed.has(s.weekday)) continue;
    claimed.add(s.weekday);
    week[s.weekday] = {
      enabled: true,
      start: s.start_time.slice(0, 5),
      end: s.end_time.slice(0, 5),
    };
  }

  return { jobs: jobs ?? [], history: history ?? [], week, timeOff: timeOff ?? [] };
}

/**
 * Booking, payment, message history and "have I already reviewed this
 * customer" for a provider's job detail page.
 *
 * Returns null when the booking is missing or not this provider's, so the page
 * can 404 on the server instead of rendering and redirecting after hydration.
 * The completion-photo signed URL is deliberately NOT generated here: it is
 * time-limited, so its clock should start when the client asks for it.
 */
export async function loadJobDetail(db: SupabaseClient, bookingId: string, providerId: string) {
  const { data: booking } = await db
    .from('bookings')
    .select(
      '*, category:service_categories(name,slug), address:addresses(*), customer:profiles!bookings_customer_id_fkey(id,full_name,avatar_url), items:booking_items(name, price_pence, duration_mins, variant_id, addons)',
    )
    .eq('id', bookingId)
    .eq('provider_id', providerId)
    .maybeSingle();

  if (!booking) return null;

  const [{ data: payment }, { data: messages }, { data: review }] = await Promise.all([
    db.from('payments').select('*').eq('booking_id', bookingId).maybeSingle(),
    db.from('messages').select('*').eq('booking_id', bookingId).order('created_at'),
    db
      .from('reviews')
      .select('id')
      .eq('booking_id', bookingId)
      .eq('direction', 'provider_to_customer')
      .maybeSingle(),
  ]);

  return { booking, payment, messages: messages ?? [], reviewed: !!review };
}
