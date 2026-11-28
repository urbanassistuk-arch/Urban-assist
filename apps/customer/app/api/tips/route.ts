import type { NextRequest} from 'next/server';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSupabaseServer, createServiceRole } from '@urban-assist/db/server';
import { createTipIntent } from '@urban-assist/integrations/stripe';
import { paymentIntentRateLimit } from '@urban-assist/integrations/redis';
import { getRouteUser } from '@urban-assist/db/route-auth';

const Schema = z.object({
  booking_id: z.string().uuid(),
  amount_pence: z.number().int().min(100).max(50_000), // min £1, max £500 per tip
});

export async function POST(req: NextRequest) {
  try {
    const db = await getSupabaseServer();
    const { user, denied } = await getRouteUser(db);
    if (!user) return denied;

    const rl = paymentIntentRateLimit();
    const { success } = await rl.limit(user.id);
    if (!success) return NextResponse.json({ error: 'too_many_requests' }, { status: 429 });

    const parsed = Schema.safeParse(await req.json());
    if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    const { booking_id, amount_pence } = parsed.data;

    // Fetch booking
    const { data: booking, error: bookingErr } = await db
      .from('bookings')
      .select('id, customer_id, provider_id')
      .eq('id', booking_id)
      .single();

    if (bookingErr || !booking) {
      return NextResponse.json({ error: 'booking_not_found' }, { status: 404 });
    }

    if (booking.customer_id !== user.id) {
      return NextResponse.json({ error: 'forbidden' }, { status: 403 });
    }

    if (!booking.provider_id) {
      return NextResponse.json({ error: 'no_provider_assigned' }, { status: 400 });
    }

    // profiles.stripe_account_id is the system of record: payouts.ts writes it
    // there on Connect onboarding and reads it back for login links and payout
    // claims. The old provider_sensitive_details lookup this replaced was never
    // written by anything, so it always returned null and fell through to here.
    const admin = createServiceRole();
    const { data: profile } = await admin
      .from('profiles')
      .select('stripe_account_id')
      .eq('id', booking.provider_id)
      .maybeSingle();

    const providerStripeAccountId = profile?.stripe_account_id;
    if (!providerStripeAccountId) {
      return NextResponse.json({ error: 'provider_not_setup_for_payouts' }, { status: 400 });
    }

    // Create the Connect-routed tip payment intent
    const intent = await createTipIntent({
      bookingId: booking.id,
      customerId: user.id,
      providerStripeAccountId,
      amountPence: amount_pence,
    });

    return NextResponse.json({
      clientSecret: intent.client_secret,
      paymentIntentId: intent.id,
    });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
