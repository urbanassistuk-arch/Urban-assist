import { NextResponse } from 'next/server';
import { createServiceRole, getSupabaseServer } from '@urban-assist/db/server';
import { payoutBasisPence } from '@urban-assist/domain/pricing';
import { loadCommissionRates, splitCommission } from '../../../../lib/provider-data';
import { getRouteRole } from '@urban-assist/db/route-auth';

export const dynamic = 'force-dynamic';

interface PaymentRow {
  status: string;
  method: string;
  refunded_pence: number | null;
  dispute_lost_pence: number | null;
}

interface PayoutRow {
  booking_id: string | null;
  amount_pence: number;
  status: string;
  lease_expires_at: string | null;
}

/**
 * Commission-net payout balance. The earnings page previously showed gross card
 * takings minus net payouts — overstated by the commission on every job.
 * Commission rules are service-role-only, so the net must be computed here.
 *
 * Eligibility mirrors claim_booking_payout exactly, because a figure this route
 * shows that the payout RPC would refuse is money the platform cannot move:
 *   - settled-card bookings only, judged on the payments row (not
 *     bookings.payment_method — refunds flip payments.status off 'succeeded'),
 *   - payout holds excluded (partial refund / open dispute),
 *   - payouts already in flight under an active claim lease excluded —
 *     releaseProviderEarnings answers "processing" for those and transfers nothing.
 */
export async function GET() {
  const { user, denied } = await getRouteRole(await getSupabaseServer(), 'provider');
  if (!user) return denied;

  const admin = createServiceRole();
  const [{ data: bookings }, rateFor, { data: payouts }, { data: ledger }, { data: setting }] = await Promise.all([
    admin
      .from('bookings')
      .select('id, price_pence, total_pence, category_id, payout_held_at, payments(status, method, refunded_pence, dispute_lost_pence)')
      .eq('provider_id', user.id)
      .eq('status', 'completed'),
    loadCommissionRates(admin),
    admin
      .from('payouts')
      .select('booking_id, amount_pence, status, lease_expires_at')
      .eq('provider_id', user.id),
    // Commission accrued on cash jobs (20261116090000). Shown, not yet deducted.
    // Summed in SQL; the RPC is not in the generated types yet.
    (admin as any).rpc('provider_ledger_balances', { p_provider_id: user.id }),
    admin.from('platform_settings').select('value').eq('key', 'cash_commission').maybeSingle(),
  ]);
  // Share of each card payout that goes toward the cash balance (0 = set-off is off).
  const setoffBps = Math.min(
    Math.max(Number((setting?.value as { setoff_bps?: unknown } | null)?.setoff_bps ?? 0) || 0, 0),
    5000,
  );
  const commissionOwed = Number((ledger as Array<{ owed_pence: number }> | null)?.[0]?.owed_pence ?? 0);

  // Per-booking commission split for the earnings list (all methods — cash keeps
  // its net too, it just never enters the payable balance below).
  const splits: Record<string, { net_pence: number; commission_pence: number; bps: number }> = {};

  const payoutByBooking = new Map<string, PayoutRow>();
  for (const po of (payouts ?? []) as PayoutRow[]) {
    if (po.booking_id) payoutByBooking.set(po.booking_id, po);
  }

  let releasableNet = 0;
  for (const b of (bookings ?? []) as Array<{
    id: string;
    price_pence: number;
    total_pence: number;
    category_id: string | null;
    payout_held_at: string | null;
    payments: PaymentRow[] | null;
  }>) {
    // Refund-aware basis — the same number public.payout_entitlement_pence (and so
    // claim_booking_payout) uses: card cash refunded + disputes lost come off.
    const lostCash = (b.payments ?? [])
      .filter((pay) => pay.method === 'card')
      .reduce((sum, pay) => sum + (pay.refunded_pence ?? 0) + (pay.dispute_lost_pence ?? 0), 0);
    const split = splitCommission(payoutBasisPence(b.price_pence, b.total_pence, lostCash), rateFor(b.category_id));
    splits[b.id] = { net_pence: split.net, commission_pence: split.commission, bps: split.bps };

    // Same predicate as claim_booking_payout: at least one succeeded card payment
    // on the booking.
    if (!(b.payments ?? []).some((pay) => pay.method === 'card' && pay.status === 'succeeded')) {
      continue;
    }
    if (b.payout_held_at != null) continue;

    const po = payoutByBooking.get(b.id);
    if (po?.status === 'paid') continue;
    // An unexpired claim lease means another runner holds the booking mid-release.
    if (
      po?.status === 'pending' &&
      po.lease_expires_at != null &&
      new Date(po.lease_expires_at) > new Date()
    ) {
      continue;
    }

    releasableNet += split.net;
  }

  return NextResponse.json({
    balance_pence: Math.max(0, releasableNet),
    commission_owed_pence: Math.max(0, commissionOwed),
    setoff_bps: setoffBps,
    splits,
  });
}
