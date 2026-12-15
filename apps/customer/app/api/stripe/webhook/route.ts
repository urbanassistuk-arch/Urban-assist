// Stripe webhook — settles card payments when the PaymentIntent succeeds.
// Configure Stripe CLI forwarding to /api/stripe/webhook on the customer app.
import type { NextRequest} from 'next/server';
import { NextResponse } from 'next/server';
import { reconcilePayoutReversal, stripe } from '@urban-assist/integrations/stripe';
import { track } from '@urban-assist/domain/analytics';
import { settleCancelledBookingMoney } from '@urban-assist/domain/bookings';
import { sendNextOffer } from '@urban-assist/domain/matching';
import { createServiceRole } from '@urban-assist/db/server';
import { chargeMethodLabel } from '../../../../lib/stripe-charge-method';

export const runtime = 'nodejs';

const UNIQUE_VIOLATION = '23505';

// How long an unfinished claim is assumed to still be in flight. Past this, a retry may
// take it over — that is what makes a process killed mid-handler recoverable instead of
// a silently dropped event.
const CLAIM_TAKEOVER_MS = 5 * 60 * 1000;

// Statuses a Stripe event is allowed to move a payment *out of*. Terminal states
// ('succeeded', 'refunded', 'failed') are never regressed, because Stripe does not
// guarantee delivery order: a retried payment_intent.succeeded arriving after a
// charge.refunded must not flip the payment back to succeeded and re-open it for payout.
const NON_TERMINAL = ['pending', 'authorized'];

// payment_intent.succeeded additionally heals a 'failed' row: a failed wallet /
// redirect / 3DS attempt marks the row failed, the customer retries on the SAME
// intent (still confirmable in requires_payment_method), and the success must
// land. 'refunded' stays excluded — a success arriving after a refund must never
// reopen the payment (see NON_TERMINAL above).
const SUCCEEDABLE_FROM = ['pending', 'authorized', 'failed'];

export async function POST(req: NextRequest) {
  const sig = req.headers.get('stripe-signature');
  if (!sig) return NextResponse.json({ error: 'no_sig' }, { status: 400 });
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return NextResponse.json({ error: 'no_secret' }, { status: 500 });

  const body = await req.text();
  let event;
  try {
    event = stripe().webhooks.constructEvent(body, sig, secret);
  } catch (err: unknown) {
    console.warn('[stripe/webhook] invalid signature:', err instanceof Error ? err.message : err);
    return NextResponse.json({ error: 'invalid_signature' }, { status: 400 });
  }

  const db = createServiceRole();

  const claim = await claimEvent(db, event.id, event.type);
  if (claim === 'already_processed') {
    return NextResponse.json({ received: true, deduped: true });
  }
  if (claim === 'in_flight') {
    // Another attempt holds the claim. 409 (not 200) so Stripe retries rather than
    // recording a success for work that may never complete.
    return NextResponse.json({ error: 'event_in_flight' }, { status: 409 });
  }
  if (claim === 'claim_failed') {
    return NextResponse.json({ error: 'claim_failed' }, { status: 500 });
  }

  try {
    await handleEvent(db, event);
  } catch (err: any) {
    // The claim row is deliberately left in place with processed_at still null. It
    // expires into a retryable state after CLAIM_TAKEOVER_MS, so Stripe's retry can
    // pick it up. Deleting it here is what previously made an overlapping retry
    // unrecoverable.
    console.error('[stripe-webhook] handler failed', event.id, event.type, err);
    return NextResponse.json({ error: 'handler_failed' }, { status: 500 });
  }

  const { error: doneErr } = await db
    .from('stripe_webhook_events')
    .update({ processed_at: new Date().toISOString() })
    .eq('event_id', event.id);
  if (doneErr) {
    // The work succeeded but the marker did not land. Fail so Stripe retries; the
    // handler's own guards make a second run a no-op.
    console.error('[stripe-webhook] could not mark processed', event.id, doneErr);
    return NextResponse.json({ error: 'mark_processed_failed' }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}

type ClaimResult = 'claimed' | 'already_processed' | 'in_flight' | 'claim_failed';

async function claimEvent(
  db: ReturnType<typeof createServiceRole>,
  eventId: string,
  type: string,
): Promise<ClaimResult> {
  const { error } = await db.from('stripe_webhook_events').insert({ event_id: eventId, type });
  if (!error) return 'claimed';
  if (error.code !== UNIQUE_VIOLATION) {
    console.error('[stripe-webhook] claim insert failed', eventId, error);
    return 'claim_failed';
  }

  const { data: existing, error: readErr } = await db
    .from('stripe_webhook_events')
    .select('processed_at, received_at')
    .eq('event_id', eventId)
    .maybeSingle();
  if (readErr || !existing) {
    console.error('[stripe-webhook] claim re-read failed', eventId, readErr);
    return 'claim_failed';
  }
  if (existing.processed_at) return 'already_processed';

  const age = Date.now() - new Date(existing.received_at).getTime();
  if (age < CLAIM_TAKEOVER_MS) return 'in_flight';

  // Stale claim: take it over by bumping received_at, conditioned on the value we read
  // so only one concurrent attempt wins.
  const { data: taken, error: takeErr } = await db
    .from('stripe_webhook_events')
    .update({ received_at: new Date().toISOString() })
    .eq('event_id', eventId)
    .eq('received_at', existing.received_at)
    .is('processed_at', null)
    .select('event_id')
    .maybeSingle();
  if (takeErr) {
    console.error('[stripe-webhook] claim takeover failed', eventId, takeErr);
    return 'claim_failed';
  }
  return taken ? 'claimed' : 'in_flight';
}

// The event's PaymentIntent carries only a charge id, so one retrieve resolves
// which rail settled (card / apple_pay / google_pay / link / …) for the funnel
// split. Best-effort: a failed lookup must never fail the webhook.
async function settledMethod(pi: any): Promise<string | undefined> {
  const chargeId = typeof pi.latest_charge === 'string' ? pi.latest_charge : pi.latest_charge?.id;
  if (!chargeId) return undefined;
  try {
    return chargeMethodLabel(await stripe().charges.retrieve(chargeId));
  } catch {
    return undefined;
  }
}

async function handleEvent(db: ReturnType<typeof createServiceRole>, event: any) {
  if (event.type === 'payment_intent.succeeded') {
    const pi = event.data.object as any;
    const bookingId = pi.metadata?.booking_id;
    if (!bookingId) return;

    // Tips go straight to the provider via Connect and have no `payments` row
    // (api/tips/route.ts creates none). Treating them as booking payments made the
    // update below match zero rows and recorded the tip amount as a booking payment in
    // analytics. Keep them on their own event type.
    if (pi.metadata?.is_tip === 'true') {
      await track(db, pi.metadata?.customer_profile_id ?? null, {
        type: 'tip.succeeded',
        payload: { booking_id: bookingId, amount_pence: pi.amount },
      } as any);
      return;
    }

    const { error, count } = await db
      .from('payments')
      .update({ status: 'succeeded' }, { count: 'exact' })
      .eq('stripe_payment_intent_id', pi.id)
      .in('status', SUCCEEDABLE_FROM);
    if (error) throw error;

    // Paid AFTER the booking was cancelled (a bank redirect or wallet that settled
    // late, audit #5): the customer must not be charged for a cancelled job. Checked
    // BEFORE the zero-rows return below: if the settle throws, the retry finds the
    // row already 'succeeded' (count 0) and must still reach this. The booking comes
    // from the payments row, never metadata. Throws → event retried.
    const { data: paid, error: paidErr } = await db
      .from('payments')
      .select('booking_id, bookings!inner(status)')
      .eq('stripe_payment_intent_id', pi.id)
      .maybeSingle();
    if (paidErr) throw paidErr;
    if ((paid as any)?.bookings?.status === 'cancelled') {
      await settleCancelledBookingMoney(db, (paid as any).booking_id);
    }

    // Zero rows means either no payments row exists for this intent, or the payment is
    // already terminal. Neither is an error worth retrying, but both are worth seeing.
    if (!count) {
      console.warn('[stripe-webhook] no non-terminal payment for intent', pi.id);
      return;
    }

    // Aikido 9.7: card bookings wait here, unoffered, until they are paid. This is the
    // first succeeded transition (count > 0), so it dispatches once. A failure is logged,
    // not thrown: the match-cascade sweeper picks up a paid pending_match booking anyway.
    if ((paid as any)?.bookings?.status === 'pending_match') {
      try {
        await sendNextOffer(db, (paid as any).booking_id);
      } catch (err) {
        console.error('[stripe-webhook] sendNextOffer failed', (paid as any).booking_id, err instanceof Error ? err.message : err);
      }
    }

    await track(db, pi.metadata?.customer_profile_id ?? null, {
      type: 'payment.succeeded',
      payload: { booking_id: bookingId, amount_pence: pi.amount, method: await settledMethod(pi) },
    });
    return;
  }

  if (event.type === 'payment_intent.payment_failed') {
    const pi = event.data.object as any;
    const { error } = await db
      .from('payments')
      .update({ status: 'failed' })
      .eq('stripe_payment_intent_id', pi.id)
      .in('status', NON_TERMINAL);
    if (error) throw error;
    return;
  }

  if (event.type === 'payment_intent.processing') {
    // Async rails (wallets, bank redirects): money is in flight, not paid. The
    // row deliberately stays 'pending' — payment_status has no 'processing'
    // value, claim_booking_payout only pays out 'succeeded', and the client
    // shows a pending state until succeeded/payment_failed settles it. This
    // branch exists so the event is claimed, marked processed, and visible,
    // rather than falling through silently.
    return;
  }

  if (event.type === 'charge.refunded') {
    const charge = event.data.object as any;
    const paymentIntentId = charge.payment_intent;
    if (!paymentIntentId) return;

    // A full refund flips the payment to 'refunded', which claim_booking_payout already
    // treats as ineligible. A partial refund cannot: payment_status has no
    // 'partially_refunded' value, so the payment stays 'succeeded' and the payout would
    // be computed from the full bookings.price_pence — the platform funding the
    // difference. Hold the payout instead.
    const fullyRefunded = charge.amount_refunded >= charge.amount;
    // refunded_pence (PR7) mirrors Stripe's running total whether the refund
    // came from the admin app or the Stripe dashboard; status only flips on full.
    {
      const { error } = await db
        .from('payments')
        .update({ refunded_pence: charge.amount_refunded })
        .eq('stripe_payment_intent_id', paymentIntentId)
        // Increase-only: two charge.refunded events can arrive out of order, and an
        // older running total must never overwrite a newer one now that this column
        // drives the payout amount (payout_entitlement_pence).
        .lt('refunded_pence', charge.amount_refunded);
      if (error) throw error;
    }
    if (fullyRefunded) {
      const { error } = await db
        .from('payments')
        .update({ status: 'refunded' })
        .eq('stripe_payment_intent_id', paymentIntentId)
        .eq('status', 'succeeded');
      if (error) throw error;
    } else {
      await holdPayout(
        db,
        paymentIntentId,
        `partial_refund:${charge.amount_refunded}_of_${charge.amount}`,
      );
    }

    // Already paid out? Claw back the provider's share (audit #4). Covers refunds from
    // the admin app AND the Stripe dashboard. A payout mid-transfer throws so Stripe
    // retries this event once it settles (the release paths also reconcile after
    // marking paid, so the retry is a backstop, not the only guard).
    // Logged BEFORE the reconcile: a payout stuck mid-transfer makes the reconcile
    // throw on every retry, and the refund must still have its audit row after
    // Stripe stops retrying.
    await logPaymentEvent(
      db,
      paymentIntentId,
      fullyRefunded ? 'payment.refunded' : 'payment.partially_refunded',
      {
        charge_id: charge.id,
        amount_pence: charge.amount,
        amount_refunded_pence: charge.amount_refunded,
      },
      charge.metadata?.booking_id ?? null,
    );

    await reconcileBookingPayout(db, paymentIntentId, 'refund');
    return;
  }

  if (event.type === 'charge.dispute.created') {
    const dispute = event.data.object as any;
    const paymentIntentId = dispute.payment_intent;
    if (!paymentIntentId) return;

    // No 'disputed' payment_status exists, so the payment stays 'succeeded'. Without a
    // hold the provider gets paid while Stripe claws the funds back from the platform
    // balance — the platform absorbs the chargeback and the payout.
    await holdPayout(db, paymentIntentId, `dispute:${dispute.reason ?? 'unknown'}`);

    await logPaymentEvent(
      db,
      paymentIntentId,
      'payment.disputed',
      {
        dispute_id: dispute.id,
        amount_pence: dispute.amount,
        reason: dispute.reason,
        status: dispute.status,
      },
      dispute.metadata?.booking_id ?? null,
    );
    return;
  }

  if (event.type === 'charge.dispute.closed') {
    const dispute = event.data.object as any;
    const paymentIntentId = dispute.payment_intent;
    if (!paymentIntentId) return;

    // Only a dispute resolved in the platform's favour releases the payout. 'lost' leaves
    // the hold in place: Stripe has taken the money back, so the provider must not be
    // paid. Without this branch a won dispute left the provider permanently unpayable.
    const won = dispute.status === 'won' || dispute.status === 'warning_closed';
    if (won) {
      // Only a DISPUTE hold: a partial-refund hold set earlier stays for admin review.
      await releaseHold(db, paymentIntentId, `dispute_closed:${dispute.status}`, 'dispute:');
    } else if (dispute.status === 'lost') {
      // Lost: the disputed cash is gone. Record it so it reduces the provider's
      // entitlement exactly like a refund, then claw back any paid share.
      const { error: lostErr } = await db
        .from('payments')
        .update({ dispute_lost_pence: dispute.amount })
        .eq('stripe_payment_intent_id', paymentIntentId);
      if (lostErr) throw lostErr;
    }

    // Logged before the reconcile (see charge.refunded): the outcome must be on record
    // even if a stuck payout keeps the reconcile retrying until Stripe gives up.
    await logPaymentEvent(
      db,
      paymentIntentId,
      won ? 'payment.dispute_won' : 'payment.dispute_lost',
      { dispute_id: dispute.id, amount_pence: dispute.amount, status: dispute.status },
      dispute.metadata?.booking_id ?? null,
    );

    if (dispute.status === 'lost') {
      await reconcileBookingPayout(db, paymentIntentId, 'dispute_lost');
    }
  }
}

// Blocks the payout for the booking behind a PaymentIntent. Throws rather than warning:
// the whole point is that money must not move, so a hold that fails to land has to leave
// the event unprocessed and retryable.
//
// Deliberately resolves the booking from the `payments` row ONLY, never from Stripe
// metadata. Tips have no payments row but their charge metadata carries the real
// booking_id (createTipIntent sets it), so a metadata fallback here meant a £2 refund on a
// £5 tip blocked the provider's entire job payout.
async function holdPayout(
  db: ReturnType<typeof createServiceRole>,
  paymentIntentId: string,
  reason: string,
) {
  const { data: payment, error: readErr } = await db
    .from('payments')
    .select('booking_id')
    .eq('stripe_payment_intent_id', paymentIntentId)
    .maybeSingle();
  if (readErr) throw readErr;

  // No payments row means this intent is not a booking charge (a tip), so there is no
  // payout of ours to hold. logPaymentEvent still records it.
  if (!payment?.booking_id) return;

  const { error } = await db.rpc('set_booking_payout_hold', {
    p_booking_id: payment.booking_id,
    p_reason: reason,
  });
  if (error) throw error;
}

// Releases a hold once a dispute closes in the platform's favour. Without this a won
// dispute left the provider permanently unpayable.
async function releaseHold(
  db: ReturnType<typeof createServiceRole>,
  paymentIntentId: string,
  reason: string,
  onlyReasonPrefix: string | null = null,
) {
  const { data: payment, error: readErr } = await db
    .from('payments')
    .select('booking_id')
    .eq('stripe_payment_intent_id', paymentIntentId)
    .maybeSingle();
  if (readErr) throw readErr;
  if (!payment?.booking_id) return;

  const { error } = await db.rpc('clear_booking_payout_hold', {
    p_booking_id: payment.booking_id,
    p_reason: reason,
    p_only_reason_prefix: onlyReasonPrefix,
  });
  if (error) throw error;
}

// Reverses any paid share the provider is no longer owed. Resolves the booking from
// the payments row ONLY (same rule as holdPayout): a refunded tip has no payments row
// and must never claw back a job payout.
async function reconcileBookingPayout(
  db: ReturnType<typeof createServiceRole>,
  paymentIntentId: string,
  trigger: string,
) {
  const { data: payment, error } = await db
    .from('payments')
    .select('booking_id')
    .eq('stripe_payment_intent_id', paymentIntentId)
    .maybeSingle();
  if (error) throw error;
  if (!payment?.booking_id) return;

  const outcome = await reconcilePayoutReversal(db, payment.booking_id, trigger);
  if (outcome.status === 'in_flight') {
    // Unprocessed → Stripe retries; by then the payout is paid (or failed) and the
    // reconcile can act on settled numbers.
    throw new Error(`payout_in_flight:${payment.booking_id}`);
  }
}

async function resolveBookingId(
  db: ReturnType<typeof createServiceRole>,
  paymentIntentId: string,
  fallbackBookingId: string | null,
): Promise<string | null> {
  const { data: payment, error } = await db
    .from('payments')
    .select('booking_id')
    .eq('stripe_payment_intent_id', paymentIntentId)
    .maybeSingle();
  if (error) throw error;
  return payment?.booking_id ?? fallbackBookingId;
}

// Resolves the booking behind a PaymentIntent and writes an audit_log row.
// entity_id is not nullable, so the booking id is resolved from the payments row and,
// failing that, from the Stripe object's metadata — tips have no payments row, and a
// refunded or disputed tip must still be recorded somewhere.
async function logPaymentEvent(
  db: ReturnType<typeof createServiceRole>,
  paymentIntentId: string,
  action: string,
  newData: Record<string, unknown>,
  fallbackBookingId: string | null,
) {
  const bookingId = await resolveBookingId(db, paymentIntentId, fallbackBookingId);
  if (!bookingId) {
    // Refusing silently here is how a chargeback disappears. Throw so the event stays
    // unprocessed, Stripe retries, and the failure is visible in logs.
    throw new Error(`cannot resolve booking for ${action} on intent ${paymentIntentId}`);
  }

  const { error } = await db.from('audit_log').insert({
    actor_id: null,
    action,
    entity_type: 'booking',
    entity_id: bookingId,
    new_data: { ...newData, stripe_payment_intent_id: paymentIntentId },
  });
  if (error) throw error;
}
