import { NextResponse } from 'next/server';
import { createServiceRole, getSupabaseServer } from '@urban-assist/db/server';
import { loadCommissionRates, splitCommission } from '../../../../lib/provider-data';

export const dynamic = 'force-dynamic';

interface PaymentRow {
  status: string;
  method: string;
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
  const { data: { user } } = await (await getSupabaseServer()).auth.getUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const admin = createServiceRole();
  const [{ data: bookings }, rateFor, { data: payouts }] = await Promise.all([
    admin
      .from('bookings')
      .select('id, price_pence, category_id, payout_held_at, payments(status, method)')
      .eq('provider_id', user.id)
      .eq('status', 'completed'),
    loadCommissionRates(admin),
    admin
      .from('payouts')
      .select('booking_id, amount_pence, status, lease_expires_at')
      .eq('provider_id', user.id),
  ]);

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
    category_id: string | null;
    payout_held_at: string | null;
    payments: PaymentRow[] | null;
  }>) {
    const split = splitCommission(b.price_pence, rateFor(b.category_id));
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
    splits,
  });
}
