import type { SupabaseClient } from '@supabase/supabase-js';
import { fetchAllRows } from './csv-export';

export type BookingFilterPreset =
  | 'needs_match'
  | 'preference_pending'
  | 'today'
  | 'disputed';

export interface AdminBookingFilters {
  status?: string;
  from?: string;
  to?: string;
  category?: string;
  postcode?: string;
  provider?: string;
  customer?: string;
  unassigned: boolean;
  /** Bookings where the customer set preferred_provider_id. */
  withPreference: boolean;
  /** Active one-click ops preset (for chip highlight). */
  preset: BookingFilterPreset | null;
}

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

/** YYYY-MM-DD in Europe/London (UK ops day). */
export function todayLondonIso(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(now);
}

export const BOOKING_PAGE_SIZES = [25, 50, 100] as const;
export type BookingPageSize = (typeof BOOKING_PAGE_SIZES)[number];
export const DEFAULT_BOOKING_PAGE_SIZE: BookingPageSize = 50;

export const BOOKING_SORT_COLUMNS = [
  'created_at',
  'scheduled_at',
  'total_pence',
  'status',
] as const;
export type BookingSortColumn = (typeof BOOKING_SORT_COLUMNS)[number];

export interface BookingPaging {
  /** 1-based, >= 1 */
  page: number;
  pageSize: BookingPageSize;
  sort: BookingSortColumn;
  dir: 'asc' | 'desc';
}

export function defaultBookingSort(
  preset: BookingFilterPreset | null,
): Pick<BookingPaging, 'sort' | 'dir'> {
  switch (preset) {
    case 'needs_match':
    case 'preference_pending':
    case 'today':
      return { sort: 'scheduled_at', dir: 'asc' };
    case 'disputed':
    default:
      return { sort: 'created_at', dir: 'desc' };
  }
}

export function readBookingPaging(
  input: Record<string, string | string[] | undefined>,
  preset: BookingFilterPreset | null,
): BookingPaging {
  const fallback = defaultBookingSort(preset);
  const rawPage = Number.parseInt(first(input.page) ?? '', 10);
  const page = Number.isFinite(rawPage) ? Math.max(1, rawPage) : 1;
  const rawLimit = Number.parseInt(first(input.limit) ?? '', 10);
  const pageSize: BookingPageSize = (
    BOOKING_PAGE_SIZES as readonly number[]
  ).includes(rawLimit)
    ? (rawLimit as BookingPageSize)
    : DEFAULT_BOOKING_PAGE_SIZE;
  const rawSort = first(input.sort);
  const sort: BookingSortColumn = (
    BOOKING_SORT_COLUMNS as readonly string[]
  ).includes(rawSort ?? '')
    ? (rawSort as BookingSortColumn)
    : fallback.sort;
  const rawDir = first(input.dir);
  const dir: 'asc' | 'desc' =
    rawDir === 'asc' || rawDir === 'desc' ? rawDir : fallback.dir;
  return { page, pageSize, sort, dir };
}

/**
 * Copy every existing search param and apply overrides, deleting a key when
 * the override is undefined. Returns the query string including the leading
 * "?" (or "" when empty) so callers can prefix any base path.
 */
export function withParams(
  searchParams: Record<string, string | string[] | undefined>,
  overrides: Record<string, string | number | undefined>,
): string {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    const f = Array.isArray(value) ? value[0] : value;
    if (f) sp.set(key, f);
  }
  for (const [key, value] of Object.entries(overrides)) {
    if (value === undefined) sp.delete(key);
    else sp.set(key, String(value));
  }
  const qs = sp.toString();
  return qs ? `?${qs}` : '';
}

const londonWallDtf = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Europe/London',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

function londonOffsetMs(utcMs: number): number {
  const parts = londonWallDtf.formatToParts(new Date(utcMs));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '0';
  const year = Number(get('year'));
  const month = Number(get('month'));
  const day = Number(get('day'));
  let hour = Number(get('hour'));
  // en-US can emit hour "24" for midnight — normalise.
  if (hour === 24) hour = 0;
  const minute = Number(get('minute'));
  const second = Number(get('second'));
  const asUtc = Date.UTC(year, month - 1, day, hour, minute, second);
  return asUtc - utcMs;
}

function londonMidnightUtcMs(y: number, m: number, d: number): number {
  const wallAsUtc = Date.UTC(y, m - 1, d, 0, 0, 0);
  // Noon seed avoids the 01:00–03:00 transition window; one fixpoint step
  // corrects the two transition days where midnight offset differs from noon.
  const o1 = londonOffsetMs(Date.UTC(y, m - 1, d, 12, 0, 0));
  const o2 = londonOffsetMs(wallAsUtc - o1);
  return wallAsUtc - o2;
}

/**
 * Convert a YYYY-MM-DD London calendar date to UTC ISO instants for that
 * day's 00:00 London start and the next day's 00:00 London start.
 * Half-open interval: [start, end).
 */
export function londonDayBoundsUtc(dateIso: string): {
  start: string;
  end: string;
} {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateIso);
  if (!match) throw new Error(`Invalid date: ${dateIso}`);
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const startMs = londonMidnightUtcMs(y, m, d);
  const base = new Date(Date.UTC(y, m - 1, d));
  base.setUTCDate(base.getUTCDate() + 1);
  const endMs = londonMidnightUtcMs(
    base.getUTCFullYear(),
    base.getUTCMonth() + 1,
    base.getUTCDate(),
  );
  return { start: new Date(startMs).toISOString(), end: new Date(endMs).toISOString() };
}

export interface AdminBookingRow {
  id: string;
  short_code: string | null;
  status: string;
  scheduled_at: string;
  created_at: string;
  total_pence: number | null;
  provider_id: string | null;
  customer_id: string | null;
  preferred_provider_id: string | null;
  category_name: string | null;
  postcode: string | null;
  customer_name: string | null;
  customer_email: string | null;
  provider_name: string | null;
  preferred_name: string | null;
  preference_outcome: 'none' | 'pending' | 'honored' | 'overridden';
  [key: string]: unknown;
}

export const BOOKING_FILTER_PRESETS: {
  id: BookingFilterPreset;
  label: string;
}[] = [
  { id: 'needs_match', label: 'Needs match' },
  { id: 'preference_pending', label: 'Preference pending' },
  { id: 'today', label: 'Today' },
  { id: 'disputed', label: 'Disputed' },
];

export function bookingPresetHref(preset: BookingFilterPreset): string {
  return `/bookings?preset=${preset}`;
}

/**
 * Expand a named ops preset into concrete filters.
 * Explicit query params still win when both are present (preset applied first).
 */
export function applyBookingPreset(
  preset: string | undefined,
  base: Omit<AdminBookingFilters, 'preset'>,
  today = todayLondonIso(),
): AdminBookingFilters {
  const id =
    preset === 'needs_match' ||
    preset === 'preference_pending' ||
    preset === 'today' ||
    preset === 'disputed'
      ? preset
      : null;

  if (!id) return { ...base, preset: null };

  switch (id) {
    case 'needs_match':
      return { ...base, unassigned: true, withPreference: false, status: undefined, preset: id };
    case 'preference_pending':
      return { ...base, unassigned: true, withPreference: true, status: undefined, preset: id };
    case 'today':
      return { ...base, from: today, to: today, preset: id };
    case 'disputed':
      return {
        ...base,
        status: 'disputed',
        unassigned: false,
        withPreference: false,
        preset: id,
      };
    default: {
      const _exhaustive: never = id;
      return _exhaustive;
    }
  }
}

export function readBookingFilters(
  input: Record<string, string | string[] | undefined>,
  today = todayLondonIso(),
): AdminBookingFilters {
  const base: Omit<AdminBookingFilters, 'preset'> = {
    status: first(input.status) || undefined,
    from: first(input.from) || undefined,
    to: first(input.to) || undefined,
    category: first(input.category) || undefined,
    postcode: first(input.postcode)?.trim() || undefined,
    provider: first(input.provider) || undefined,
    customer: first(input.customer) || undefined,
    unassigned: first(input.unassigned) === '1' || first(input.scope) === 'unassigned',
    withPreference: first(input.preferred) === '1',
  };

  // Preset expands defaults; explicit flags/dates in the URL override after.
  const fromPreset = applyBookingPreset(first(input.preset), base, today);
  const isDateIso = (v: string | undefined) =>
    v !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined;
  const rawFrom = first(input.from) || fromPreset.from;
  const rawTo = first(input.to) || fromPreset.to;
  return {
    ...fromPreset,
    status: first(input.status) || fromPreset.status,
    from: isDateIso(rawFrom),
    to: isDateIso(rawTo),
    unassigned:
      first(input.unassigned) === '1' ||
      first(input.scope) === 'unassigned' ||
      fromPreset.unassigned,
    withPreference: first(input.preferred) === '1' || fromPreset.withPreference,
    preset: fromPreset.preset,
  };
}

const BOOKING_LIST_SELECT = `
  id,
  short_code,
  status,
  scheduled_at,
  created_at,
  total_pence,
  payment_method,
  provider_id,
  customer_id,
  category_id,
  preferred_provider_id,
  customer:profiles!bookings_customer_id_fkey(id, full_name, email),
  provider:profiles!bookings_provider_id_fkey(id, full_name, email),
  preferred_provider:profiles!bookings_preferred_provider_id_fkey(id, full_name, email),
  category:service_categories!bookings_category_id_fkey(id, name, slug),
  address:addresses!inner(id, line1, city, postcode)
`;

function mapAdminBookingRows(data: unknown): AdminBookingRow[] {
  return ((data ?? []) as any[]).map((booking) => {
    const preferredId = booking.preferred_provider_id as string | null;
    const assignedId = booking.provider_id as string | null;
    let preferenceOutcome: 'none' | 'pending' | 'honored' | 'overridden' = 'none';
    if (preferredId) {
      if (!assignedId) preferenceOutcome = 'pending';
      else if (assignedId === preferredId) preferenceOutcome = 'honored';
      else preferenceOutcome = 'overridden';
    }
    return {
      ...booking,
      category_name: booking.category?.name ?? null,
      postcode: booking.address?.postcode ?? null,
      customer_name: booking.customer?.full_name ?? null,
      customer_email: booking.customer?.email ?? null,
      provider_name: booking.provider?.full_name ?? booking.provider?.email ?? null,
      preferred_name:
        booking.preferred_provider?.full_name ?? booking.preferred_provider?.email ?? null,
      preference_outcome: preferenceOutcome,
    };
  });
}

function applyBookingFilters<
  Q extends { in: any; is: any; eq: any; gte: any; lt: any; ilike: any; not: any },
>(query: Q, filters: AdminBookingFilters): Q {
  let q: any = query;
  if (filters.unassigned) {
    q = q.in('status', ['pending_match', 'unmatched']).is('provider_id', null);
  } else if (filters.status) {
    q = q.eq('status', filters.status);
  }
  if (filters.from) q = q.gte('scheduled_at', londonDayBoundsUtc(filters.from).start);
  if (filters.to) q = q.lt('scheduled_at', londonDayBoundsUtc(filters.to).end);
  if (filters.category) q = q.eq('category_id', filters.category);
  if (filters.postcode)
    q = q.ilike('address.postcode', `${filters.postcode.trim()}%`);
  if (filters.provider) q = q.eq('provider_id', filters.provider);
  if (filters.customer) q = q.eq('customer_id', filters.customer);
  if (filters.withPreference) q = q.not('preferred_provider_id', 'is', null);
  return q;
}

export async function listAdminBookings(
  db: SupabaseClient,
  filters: AdminBookingFilters,
  pagingOrLimit: BookingPaging | number = DEFAULT_BOOKING_PAGE_SIZE,
): Promise<{ bookings: AdminBookingRow[]; count: number; page: number; pageCount: number }> {
  if (typeof pagingOrLimit === 'number') {
    const n = Math.min(Math.max(pagingOrLimit, 1), 10_000);
    // Paged: a single .limit(n) is silently capped at PostgREST max_rows (audit #8).
    const data = await fetchAllRows(
      (from, to) =>
        applyBookingFilters(db.from('bookings').select(BOOKING_LIST_SELECT), filters)
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .range(from, to),
      n,
    );
    const bookings = mapAdminBookingRows(data);
    return { bookings, count: bookings.length, page: 1, pageCount: 1 };
  }

  const { page: requestedPage, pageSize, sort, dir } = pagingOrLimit;

  const run = (page: number) =>
    applyBookingFilters(
      db.from('bookings').select(BOOKING_LIST_SELECT, { count: 'exact' }),
      filters,
    )
      .order(sort, { ascending: dir === 'asc' })
      .order('id', { ascending: false })
      .range((page - 1) * pageSize, page * pageSize - 1);

  let { data, error, count } = await run(requestedPage);
  if (error && error.code === 'PGRST103') {
    // Out of range: fetch the exact count cheaply, clamp, run once more.
    const head = await applyBookingFilters(
      db.from('bookings').select('id', { count: 'exact', head: true }),
      filters,
    );
    if (head.error) throw head.error;
    const total = head.count ?? 0;
    const pageCount = Math.max(1, Math.ceil(total / pageSize));
    if (pageCount >= requestedPage) {
      // Count moved under us; nothing sensible to show. Return an empty last page rather than loop.
      return { bookings: [], count: total, page: pageCount, pageCount };
    }
    ({ data, error, count } = await run(pageCount));
    if (error) throw error;
    const bookings = mapAdminBookingRows(data);
    return { bookings, count: count ?? total, page: pageCount, pageCount };
  }
  if (error) throw error;
  const total = count ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const bookings = mapAdminBookingRows(data);
  return { bookings, count: total, page: requestedPage, pageCount };
}

/** Soft-preference KPIs for admin analytics. */
export async function getPreferenceMetrics(db: SupabaseClient) {
  const { data, error } = await db
    .from('bookings')
    .select('id, status, preferred_provider_id, provider_id')
    .not('preferred_provider_id', 'is', null)
    .limit(10_000);
  if (error) throw error;
  const rows = data ?? [];
  const withPreference = rows.length;
  let honored = 0;
  let overridden = 0;
  let pending = 0;
  let completedHonored = 0;
  let completedOverridden = 0;
  let cancelledWithPreference = 0;
  for (const row of rows) {
    const preferred = row.preferred_provider_id;
    const assigned = row.provider_id;
    if (!assigned) {
      pending += 1;
      continue;
    }
    const match = assigned === preferred;
    if (match) honored += 1;
    else overridden += 1;
    if (row.status === 'completed') {
      if (match) completedHonored += 1;
      else completedOverridden += 1;
    }
    if (row.status === 'cancelled') cancelledWithPreference += 1;
  }
  const decided = honored + overridden;
  return {
    withPreference,
    pending,
    honored,
    overridden,
    honorRatePct: decided ? Math.round((honored / decided) * 100) : null,
    completedHonored,
    completedOverridden,
    cancelledWithPreference,
  };
}

export async function getAdminBooking(db: SupabaseClient, bookingId: string) {
  const [{ data: booking, error }, { data: statusLogs }] = await Promise.all([
    db
      .from('bookings')
      .select(`
        *,
        customer:profiles!bookings_customer_id_fkey(id, full_name, email, phone, rating_avg),
        provider:profiles!bookings_provider_id_fkey(id, full_name, email, phone, rating_avg, last_seen_at),
        category:service_categories!bookings_category_id_fkey(id, name, slug, requires_start_otp),
        provider_service:provider_services(id, title, duration_mins, price_pence),
        address:addresses(id, label, line1, line2, city, postcode, lat, lng),
        payments(id, status, method, amount_pence, vat_pence, stripe_payment_intent_id, created_at)
      `)
      .eq('id', bookingId)
      .single(),
    (db as any)
      .from('booking_status_logs')
      .select(`
        id, from_status, to_status, previous_provider_id, provider_id,
        action_type, reason, strategy, admin_user_id, context, created_at,
        admin:profiles!booking_status_logs_admin_user_id_fkey(full_name, email),
        provider:profiles!booking_status_logs_provider_id_fkey(full_name, email),
        previous_provider:profiles!booking_status_logs_previous_provider_id_fkey(full_name, email)
      `)
      .eq('booking_id', bookingId)
      .order('created_at', { ascending: false }),
  ]);

  if (error) throw error;
  return { booking, statusLogs: statusLogs ?? [] };
}

export async function getBookingFilterOptions(db: SupabaseClient) {
  const [{ data: categories }, { data: providers }, { data: customers }] = await Promise.all([
    db.from('service_categories').select('id, name').order('name'),
    db
      .from('profiles')
      .select('id, full_name, email')
      .eq('role', 'provider')
      .order('full_name')
      .limit(500),
    db
      .from('profiles')
      .select('id, full_name, email')
      .eq('role', 'customer')
      .order('full_name')
      .limit(500),
  ]);

  return {
    categories: categories ?? [],
    providers: providers ?? [],
    customers: customers ?? [],
  };
}
