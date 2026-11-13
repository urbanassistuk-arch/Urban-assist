import { refundPaymentIntent, stripe } from '@urban-assist/integrations/stripe';
import { logAdminAction } from './admin-audit';
import { setBookingStatus } from './admin-booking-ops';

// One refund path (PR7, module 3). The ticket action and the booking page both
// come here, so a refund always: checks what Stripe says is still refundable,
// issues with an idempotency key, records a refunds row, bumps
// payments.refunded_pence (status → 'refunded' only when nothing is left), and
// optionally cancels the booking through the audited status override.

export type RefundPlan = { amount: number; remaining: number; full: boolean };

/** Pure: what to refund given the charge, what Stripe already refunded, and the request (null = all). */
export function planRefund(
  chargeAmount: number,
  alreadyRefunded: number,
  requested: number | null | undefined,
): RefundPlan | { error: 'nothing_left_to_refund' | 'invalid_refund_amount' } {
  const remaining = Math.max(chargeAmount - alreadyRefunded, 0);
  if (remaining <= 0) return { error: 'nothing_left_to_refund' };
  if (requested != null && (!Number.isInteger(requested) || requested <= 0)) return { error: 'invalid_refund_amount' };
  const amount = requested == null ? remaining : Math.min(requested, remaining);
  return { amount, remaining, full: amount >= remaining };
}

/** Pure: a double-click issues one refund; a genuine second partial (new snapshot) still goes through. */
export function refundIdempotencyKey(paymentIntentId: string, alreadyRefunded: number, amount: number) {
  return `urban-assist:refund:${paymentIntentId}:${alreadyRefunded + amount}`;
}

type Db = any;
type Actor = { id: string };

export type RefundInput = {
  bookingId: string;
  /** null/undefined = everything still refundable. */
  amountPence?: number | null;
  reason: string;
  ticketId?: string | null;
  /** Defaults to true when the refund empties the charge. */
  cancelBooking?: boolean;
  request?: Request | null;
};

export type RefundOutcome =
  | {
      ok: true;
      refundId: string;
      paymentId: string;
      amountPence: number;
      full: boolean;
      cancelled: boolean;
      stripeRefundId: string;
    }
  | { ok: false; error: string; status: number };

export async function issueRefund(db: Db, actor: Actor, input: RefundInput): Promise<RefundOutcome> {
  const { data: payment } = await db
    .from('payments')
    .select('id, booking_id, method, status, amount_pence, refunded_pence, stripe_payment_intent_id')
    .eq('booking_id', input.bookingId)
    .in('status', ['succeeded', 'authorized', 'refunded'])
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!payment || payment.method !== 'card' || !payment.stripe_payment_intent_id) {
    return { ok: false, error: 'no_refundable_payment', status: 400 };
  }

  // amount_refunded lives on the Charge, not the PaymentIntent — Stripe is the truth.
  const pi = await stripe().paymentIntents.retrieve(payment.stripe_payment_intent_id, {
    expand: ['latest_charge'],
  });
  const charge = typeof pi.latest_charge === 'object' && pi.latest_charge ? pi.latest_charge : null;
  const alreadyRefunded = charge?.amount_refunded ?? 0;
  const plan = planRefund(pi.amount, alreadyRefunded, input.amountPence);
  if ('error' in plan) return { ok: false, error: plan.error, status: 400 };

  const stripeRefund = await refundPaymentIntent(
    payment.stripe_payment_intent_id,
    plan.amount,
    refundIdempotencyKey(payment.stripe_payment_intent_id, alreadyRefunded, plan.amount),
  );

  const { data: row, error: insertErr } = await db
    .from('refunds')
    .insert({
      payment_id: payment.id,
      booking_id: input.bookingId,
      amount_pence: plan.amount,
      reason: input.reason,
      stripe_refund_id: stripeRefund.id,
      ticket_id: input.ticketId ?? null,
      actor_user_id: actor.id,
      source: 'admin',
    })
    .select('id')
    .single();
  // The money moved even if our ledger write failed: keep going, audit it.
  if (insertErr) console.error('[admin-refunds] refunds insert failed', insertErr.message);

  const totalRefunded = alreadyRefunded + plan.amount;
  const fullyRefunded = totalRefunded >= payment.amount_pence;
  await db
    .from('payments')
    .update({
      refunded_pence: totalRefunded,
      ...(fullyRefunded ? { status: 'refunded' } : {}),
    })
    .eq('id', payment.id)
    // Increase-only: the charge.refunded webhook writes the same running total and may
    // land first with a newer one; this column drives the payout entitlement, so it
    // must never move backwards. (A full refund's status flip is also done by the
    // webhook, so skipping this update when it got there first loses nothing.)
    .lt('refunded_pence', totalRefunded);

  let cancelled = false;
  const shouldCancel = input.cancelBooking ?? plan.full;
  if (shouldCancel) {
    const moved = await setBookingStatus(db, actor, {
      bookingId: input.bookingId,
      to: 'cancelled',
      reason: `refund: ${input.reason}`,
      request: input.request ?? null,
      // Partial refund: the admin chose this amount, never top it up (and mark it so
      // re-entry can't either). Full refund: run the normal settle — the card
      // remainder is 0, so it only returns the WALLET credit, which a full refund +
      // cancel used to leave behind (audit #6).
      settleMoney: plan.full,
    });
    // Already cancelled / completed: the refund stands, the status does not move.
    cancelled = moved.ok;
  }

  await logAdminAction(db, actor, {
    action: 'REFUND_ISSUE',
    entityType: 'booking',
    entityId: input.bookingId,
    context: {
      payment_id: payment.id,
      refund_id: row?.id ?? null,
      stripe_refund_id: stripeRefund.id,
      ticket_id: input.ticketId ?? null,
      amount_pence: plan.amount,
      already_refunded_pence: alreadyRefunded,
      full: plan.full,
      cancelled,
      reason: input.reason,
    },
    request: input.request ?? null,
  });

  return {
    ok: true,
    refundId: row?.id ?? '',
    paymentId: payment.id,
    amountPence: plan.amount,
    full: plan.full,
    cancelled,
    stripeRefundId: stripeRefund.id,
  };
}
