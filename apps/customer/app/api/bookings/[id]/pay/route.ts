import { NextResponse } from 'next/server';
import { getSupabaseServer, createServiceRole } from '@urban-assist/db/server';
import { isUuid } from '@urban-assist/utils';
import { createBookingIntent, stripe, stripeConfigured } from '@urban-assist/integrations/stripe';
import { paymentIntentRateLimit, rateLimited } from '@urban-assist/integrations/redis';
import { getRouteUser } from '@urban-assist/db/route-auth';

/**
 * Recover an interrupted card payment. The booking flow creates the booking
 * and the PaymentIntent before the card is confirmed, so a crash or closed
 * tab at "Pay card" leaves a live booking with a payments row stuck on
 * `pending` and no way to pay from the UI. This returns a client secret the
 * booking screen can confirm — reusing the original intent when it is still
 * confirmable, replacing it when Stripe has cancelled it, and healing the
 * payments row when the intent actually succeeded (webhook missed/raced).
 */
export async function POST(_req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  if (!isUuid(params.id)) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  const { user, denied } = await getRouteUser(await getSupabaseServer());
  if (!user) return denied;

  const rlRes = await paymentIntentRateLimit().limit(user.id);
  if (!rlRes.success) return rateLimited(rlRes);

  const admin = createServiceRole();
  const { data: booking } = await admin
    .from('bookings')
    .select('id, customer_id, short_code, status, payment_method')
    .eq('id', params.id)
    .single();
  if (!booking || booking.customer_id !== user.id) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  if (booking.payment_method !== 'card') {
    return NextResponse.json({ error: 'not_card' }, { status: 400 });
  }
  if (booking.status === 'cancelled') {
    return NextResponse.json({ error: 'booking_cancelled' }, { status: 400 });
  }

  const { data: payment } = await admin
    .from('payments')
    .select('id, status, amount_pence, stripe_payment_intent_id')
    .eq('booking_id', booking.id)
    .eq('method', 'card')
    .order('created_at', { ascending: false })
    .limit(1)
    .single();
  if (!payment) return NextResponse.json({ error: 'no_payment' }, { status: 404 });
  if (payment.status === 'succeeded') return NextResponse.json({ status: 'succeeded' });
  // A refund is terminal. Its PaymentIntent still reads 'succeeded' (the refund
  // lives on the charge), so without this the heal below would flip the row
  // back to 'succeeded' and re-open the provider payout claim.
  if (payment.status === 'refunded') {
    return NextResponse.json({ error: 'payment_refunded' }, { status: 409 });
  }
  if (!stripeConfigured()) {
    return NextResponse.json({ error: 'payments_unavailable' }, { status: 503 });
  }

  try {
    if (payment.stripe_payment_intent_id) {
      const pi = await stripe().paymentIntents.retrieve(payment.stripe_payment_intent_id);
      if (pi.status === 'succeeded') {
        // Intent charged but the row never updated (missed webhook) — heal it.
        // Same from-set as the webhook, so a concurrent refund is never overwritten.
        await admin
          .from('payments')
          .update({ status: 'succeeded' })
          .eq('id', payment.id)
          .in('status', ['pending', 'authorized', 'failed']);
        return NextResponse.json({ status: 'succeeded' });
      }
      if (pi.status === 'processing') {
        // Async rail (wallet / redirect) still in flight: confirming again
        // errors instead of charging twice, so stand the client down into a
        // pending state and let the webhook settle it.
        return NextResponse.json({ status: 'processing' });
      }
      if (pi.status !== 'canceled') {
        return NextResponse.json({ clientSecret: pi.client_secret });
      }
    }

    // No usable intent — issue a fresh one for the same amount. Keyed on the row and
    // the intent it replaces (audit #12): a double click sent two requests that both saw
    // the cancelled intent and each created one; the row kept the last, and paying the
    // other charged the card on an intent nothing tracked. Same key → same intent.
    const pi = await createBookingIntent({
      bookingId: booking.id,
      customerId: user.id,
      amountPence: payment.amount_pence,
      description: `Urban Assist booking ${booking.short_code}`,
      idempotencyKey: `urban-assist:payment:${payment.id}:replaces:${payment.stripe_payment_intent_id ?? 'none'}:${payment.amount_pence}`,
    });
    await admin
      .from('payments')
      .update({ stripe_payment_intent_id: pi.id })
      .eq('id', payment.id);
    return NextResponse.json({ clientSecret: pi.client_secret });
  } catch {
    return NextResponse.json({ error: 'payment_setup_failed' }, { status: 502 });
  }
}
