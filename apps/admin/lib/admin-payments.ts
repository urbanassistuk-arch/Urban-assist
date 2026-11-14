import type { SupabaseClient } from '@supabase/supabase-js';
import { payoutBasisPence } from '@urban-assist/domain/pricing';
import { BOOKING_PAGE_SIZES, type BookingPageSize, DEFAULT_BOOKING_PAGE_SIZE } from './admin-bookings';
import { fetchAllRows } from './csv-export';

// Transactions list + per-booking commission breakdown (PR7, module 3).
// Same PostgREST paging/clamp pattern as admin-bookings.ts so PR8 can drop
// the Pager straight on it.

export interface PaymentFilters {
  status?: string;
  method?: string;
  /** YYYY-MM-DD on payments.created_at */
  from?: string;
  to?: string;
  customer?: string;
  provider?: string;
  /** pi_… matches the Stripe intent; anything else prefixes the booking short code. */
  q?: string;
  /** Only payments with refunded_pence > 0. */
  refunded: boolean;
}

export interface PaymentPaging {
  page: number;
  pageSize: BookingPageSize;
}

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function readPaymentFilters(values: Record<string, string | string[] | undefined>): PaymentFilters {
  const v = (k: string) => first(values[k])?.trim() || undefined;
  const status = v('status');
  const method = v('method');
  const customer = v('customer');
  const provider = v('provider');
  return {
    status: status && ['pending', 'authorized', 'succeeded', 'failed', 'refunded'].includes(status) ? status : undefined,
    method: method && ['card', 'cash'].includes(method) ? method : undefined,
    from: v('from') && DATE.test(v('from')!) ? v('from') : undefined,
    to: v('to') && DATE.test(v('to')!) ? v('to') : undefined,
    customer: customer && UUID.test(customer) ? customer : undefined,
    provider: provider && UUID.test(provider) ? provider : undefined,
    q: v('q')?.slice(0, 64),
    refunded: first(values.refunded) === '1',
  };
}

export function readPaymentPaging(values: Record<string, string | string[] | undefined>): PaymentPaging {
  const page = Math.max(1, Number(first(values.page) ?? 1) || 1);
  const limit = Number(first(values.limit) ?? DEFAULT_BOOKING_PAGE_SIZE);
  const pageSize = (BOOKING_PAGE_SIZES as readonly number[]).includes(limit)
    ? (limit as BookingPageSize)
    : DEFAULT_BOOKING_PAGE_SIZE;
  return { page, pageSize };
}

export interface AdminPaymentRow {
  id: string;
  booking_id: string;
  method: string;
  status: string;
  amount_pence: number;
  vat_pence: number;
  refunded_pence: number;
  stripe_payment_intent_id: string | null;
  created_at: string;
  short_code: string | null;
  booking_status: string | null;
  customer_id: string | null;
  customer_name: string | null;
  customer_email: string | null;
  provider_id: string | null;
  provider_name: string | null;
  category_name: string | null;
  /** 'refunded' | 'partially_refunded' | status — the UI chip. */
  display_status: string;
}

const PAYMENT_LIST_SELECT = `
  id, booking_id, method, status, amount_pence, vat_pence, refunded_pence, stripe_payment_intent_id, created_at,
  booking:bookings!inner(
    id, short_code, status, customer_id, provider_id,
    customer:profiles!bookings_customer_id_fkey(full_name, email),
    provider:profiles!bookings_provider_id_fkey(full_name),
    category:service_categories!bookings_category_id_fkey(name)
  )
`;

/** Pure: the chip a payment row shows. */
export function paymentDisplayStatus(status: string, refundedPence: number): string {
  if (status === 'refunded') return 'refunded';
  if (refundedPence > 0) return 'partially_refunded';
  return status;
}

function mapRows(data: unknown): AdminPaymentRow[] {
  return ((data ?? []) as any[]).map((p) => ({
    id: p.id,
    booking_id: p.booking_id,
    method: p.method,
    status: p.status,
    amount_pence: p.amount_pence,
    vat_pence: p.vat_pence,
    refunded_pence: p.refunded_pence ?? 0,
    stripe_payment_intent_id: p.stripe_payment_intent_id ?? null,
    created_at: p.created_at,
    short_code: p.booking?.short_code ?? null,
    booking_status: p.booking?.status ?? null,
    customer_id: p.booking?.customer_id ?? null,
    customer_name: p.booking?.customer?.full_name ?? null,
    customer_email: p.booking?.customer?.email ?? null,
    provider_id: p.booking?.provider_id ?? null,
    provider_name: p.booking?.provider?.full_name ?? null,
    category_name: p.booking?.category?.name ?? null,
    display_status: paymentDisplayStatus(p.status, p.refunded_pence ?? 0),
  }));
}

function applyFilters(query: any, f: PaymentFilters) {
  let q = query;
  if (f.status) q = q.eq('status', f.status);
  if (f.method) q = q.eq('method', f.method);
  if (f.from) q = q.gte('created_at', `${f.from}T00:00:00Z`);
  if (f.to) q = q.lt('created_at', `${f.to}T23:59:59.999Z`);
  if (f.customer) q = q.eq('booking.customer_id', f.customer);
  if (f.provider) q = q.eq('booking.provider_id', f.provider);
  if (f.refunded) q = q.gt('refunded_pence', 0);
  if (f.q) {
    if (/^pi_/.test(f.q)) q = q.eq('stripe_payment_intent_id', f.q);
    else q = q.ilike('booking.short_code', `${f.q.toUpperCase()}%`);
  }
  return q;
}

export async function listAdminPayments(
  db: SupabaseClient,
  filters: PaymentFilters,
  pagingOrLimit: PaymentPaging | number,
): Promise<{ payments: AdminPaymentRow[]; count: number; page: number; pageCount: number }> {
  if (typeof pagingOrLimit === 'number') {
    const n = Math.min(Math.max(pagingOrLimit, 1), 10_000);
    // Paged: a single .limit(n) is silently capped at PostgREST max_rows (audit #8).
    const data = await fetchAllRows(
      (from, to) =>
        applyFilters(db.from('payments').select(PAYMENT_LIST_SELECT), filters)
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .range(from, to),
      n,
    );
    const payments = mapRows(data);
    return { payments, count: payments.length, page: 1, pageCount: 1 };
  }

  const { page: requestedPage, pageSize } = pagingOrLimit;
  const run = (page: number) =>
    applyFilters(db.from('payments').select(PAYMENT_LIST_SELECT, { count: 'exact' }), filters)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range((page - 1) * pageSize, page * pageSize - 1);

  let { data, error, count } = await run(requestedPage);
  if (error && error.code === 'PGRST103') {
    // Past the end: .range() throws rather than returning an empty page. Clamp and rerun once.
    const head = await applyFilters(db.from('payments').select('id, booking:bookings!inner(id)', { count: 'exact', head: true }), filters);
    if (head.error) throw head.error;
    const total = head.count ?? 0;
    const pageCount = Math.max(1, Math.ceil(total / pageSize));
    if (pageCount >= requestedPage) return { payments: [], count: total, page: pageCount, pageCount };
    ({ data, error, count } = await run(pageCount));
    if (error) throw error;
    return { payments: mapRows(data), count: count ?? total, page: pageCount, pageCount };
  }
  if (error) throw error;
  const total = count ?? 0;
  return { payments: mapRows(data), count: total, page: requestedPage, pageCount: Math.max(1, Math.ceil(total / pageSize)) };
}

// ── Commission breakdown ────────────────────────────────────────────────────

export interface CommissionBreakdown {
  price_pence: number;
  base_price_pence: number | null;
  discount_pence: number;
  vat_pence: number;
  total_pence: number;
  commission_bps: number;
  platform_pence: number;
  provider_pence: number;
  refunded_pence: number;
  payment_method: string;
  payment_status: string | null;
  payout_status: string | null;
  payout_amount_pence: number | null;
  payout_held_at: string | null;
  payout_hold_reason: string | null;
}

/** Pure: same rounding as claim_booking_payout / get_admin_financial_dashboard. */
export function computeCommission(pricePence: number, commissionBps: number) {
  const platform = Math.round((pricePence * commissionBps) / 10000);
  return { platform_pence: platform, provider_pence: pricePence - platform };
}

export async function getBookingCommissionBreakdown(
  db: SupabaseClient,
  bookingId: string,
): Promise<CommissionBreakdown | null> {
  const { data: b, error } = await db
    .from('bookings')
    .select('id, price_pence, base_price_pence, discount_pence, vat_pence, total_pence, category_id, payment_method, payout_held_at, payout_hold_reason')
    .eq('id', bookingId)
    .maybeSingle();
  if (error) throw error;
  if (!b) return null;
  const [{ data: bps }, { data: payment }, { data: payout }] = await Promise.all([
    (db as any).rpc('commission_bps', { p_category_id: b.category_id }),
    (db as any)
      .from('payments')
      .select('status, refunded_pence, dispute_lost_pence')
      .eq('booking_id', bookingId)
      .in('status', ['succeeded', 'authorized', 'refunded'])
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    (db as any).from('payouts').select('status, amount_pence').eq('booking_id', bookingId).maybeSingle(),
  ]);
  const commissionBps = Number(bps ?? 0);
  return {
    price_pence: b.price_pence,
    base_price_pence: b.base_price_pence ?? null,
    discount_pence: b.discount_pence ?? 0,
    vat_pence: b.vat_pence ?? 0,
    total_pence: b.total_pence,
    commission_bps: commissionBps,
    // Refund-aware: the provider/platform split is on what the provider is actually
    // owed (public.payout_entitlement_pence), not the gross price.
    ...computeCommission(
      payoutBasisPence(
        b.price_pence,
        b.total_pence,
        (payment?.refunded_pence ?? 0) + (payment?.dispute_lost_pence ?? 0),
      ),
      commissionBps,
    ),
    refunded_pence: payment?.refunded_pence ?? 0,
    payment_method: b.payment_method,
    payment_status: payment?.status ?? null,
    payout_status: payout?.status ?? null,
    payout_amount_pence: payout?.amount_pence ?? null,
    payout_held_at: b.payout_held_at ?? null,
    payout_hold_reason: b.payout_hold_reason ?? null,
  };
}
