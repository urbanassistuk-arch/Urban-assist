// Releases provider earnings for completed, settled bookings.
// Invoke from a trusted scheduler with x-edge-function-secret: EDGE_FUNCTION_SECRET.

// @ts-expect-error Deno globals
import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
// @ts-expect-error Deno remote import
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';
// @ts-expect-error Deno remote import
import Stripe from 'https://esm.sh/stripe@22.4.0?target=denonext';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const EDGE_FUNCTION_SECRET = Deno.env.get('EDGE_FUNCTION_SECRET') ?? '';
const STRIPE_SECRET_KEY = Deno.env.get('STRIPE_SECRET_KEY') ?? '';

const db = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});
// Kept in step with packages/integrations/src/stripe/client.ts by hand — this function
// imports its own Stripe from esm.sh rather than the npm package, so Dependabot cannot bump it
// and a version drift between the two transfers.create() callers is silent until it isn't.
const stripe = new Stripe(STRIPE_SECRET_KEY || 'sk_test_placeholder', {
  apiVersion: '2026-08-26.dahlia',
});

interface PayoutClaim {
  payout_id: string;
  provider_id: string;
  amount_pence: number;
  stripe_account_id: string;
  claim_state: 'claimed' | 'processing' | 'paid';
}

serve(async (req: Request) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  if (!isAuthorized(req)) return json({ error: 'unauthorized' }, 401);
  if (!STRIPE_SECRET_KEY) return json({ error: 'stripe_not_configured' }, 503);

  const body = await req.json().catch(() => ({}));
  const bookingId = typeof body.booking_id === 'string' ? body.booking_id : null;
  if (bookingId) {
    if (!isUuid(bookingId)) return json({ error: 'invalid_booking_id' }, 400);
    const result = await releaseBooking(bookingId);
    return json(result.body, result.status);
  }

  // Only bookings that are payable and have NO payout row yet. The old query took
  // the 50 oldest completed bookings unfiltered, so after 50 payouts it re-checked
  // the same paid ones forever and newer bookings were never released.
  // Failed/stuck payouts are excluded on purpose (see the migration): retried by
  // an admin, never automatically.
  const { data: completed, error } = await db.rpc('payout_release_queue', { p_limit: 50 });
  if (error) return json({ error: 'release_queue_failed' }, 500);

  const results = await Promise.all(
    ((completed ?? []) as { booking_id: string }[]).map(({ booking_id }) => releaseBooking(booking_id)),
  );
  return json({
    scanned: completed?.length ?? 0,
    released: results.filter((result) => result.body.status === 'paid').length,
    processing: results.filter((result) => result.body.status === 'processing').length,
    skipped: results.filter((result) => result.status >= 400).length,
  });
});

async function releaseBooking(
  bookingId: string,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const { data, error } = await db.rpc('claim_booking_payout', {
    p_booking_id: bookingId,
  });
  if (error) {
    const message = error.message.includes('provider_stripe_account_missing')
      ? 'provider_stripe_account_missing'
      : 'payout_not_eligible';
    return { status: 409, body: { error: message, booking_id: bookingId } };
  }

  const claim = (data?.[0] ?? null) as PayoutClaim | null;
  if (!claim) return { status: 500, body: { error: 'payout_claim_failed' } };
  if (claim.claim_state === 'paid') {
    return { status: 200, body: { booking_id: bookingId, status: 'paid', idempotent: true } };
  }
  if (claim.claim_state === 'processing') {
    return { status: 202, body: { booking_id: bookingId, status: 'processing' } };
  }

  try {
    const transfer = await stripe.transfers.create(
      {
        amount: claim.amount_pence,
        currency: 'gbp',
        destination: claim.stripe_account_id,
        metadata: { booking_id: bookingId, payout_id: claim.payout_id },
      },
      { idempotencyKey: `urban-assist:booking:${bookingId}:payout:v1` },
    );

    const { error: updateError } = await db
      .from('payouts')
      .update({
        stripe_transfer_id: transfer.id,
        status: 'paid',
        updated_at: new Date().toISOString(),
        lease_expires_at: null,
        failure_reason: null,
      })
      .eq('id', claim.payout_id)
      .eq('status', 'pending');
    if (updateError) throw updateError;

    await db.from('notifications').insert({
      profile_id: claim.provider_id,
      type: 'payment.released',
      payload: {
        booking_id: bookingId,
        payout_id: claim.payout_id,
        amount_pence: claim.amount_pence,
      },
    });

    // A refund can land between the claim and the transfer; claw back the provider's
    // share now rather than waiting on the webhook retry. Never marks the payout
    // failed — the money moved.
    await reconcileReversal(bookingId, claim.payout_id, transfer.id, claim.amount_pence).catch((e: unknown) =>
      console.error('[payment-release] post-release reconcile failed', bookingId, e instanceof Error ? e.message : e),
    );

    return {
      status: 200,
      body: {
        booking_id: bookingId,
        payout_id: claim.payout_id,
        transfer_id: transfer.id,
        amount_pence: claim.amount_pence,
        status: 'paid',
      },
    };
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'stripe_transfer_failed';
    await db
      .from('payouts')
      .update({
        status: 'failed',
        failure_reason: reason.slice(0, 500),
        updated_at: new Date().toISOString(),
        lease_expires_at: null,
      })
      .eq('id', claim.payout_id)
      .eq('status', 'pending');
    return { status: 502, body: { error: 'stripe_transfer_failed', booking_id: bookingId } };
  }
}

// Inline twin of reconcilePayoutReversal (packages/integrations/src/stripe/payouts.ts):
// this function cannot import the npm package. Keep the two in step.
// owed = public.payout_entitlement_pence; already reversed = Stripe's amount_reversed.
async function reconcileReversal(bookingId: string, payoutId: string, transferId: string, transferPence: number) {
  // Cash-commission set-off (20261116090100), same as the npm twin: clamp the offset to
  // what the booking can still carry, then treat transfer + offset as what was received.
  const { data: offset, error: clampError } = await db.rpc('clamp_payout_offset', { p_booking_id: bookingId });
  if (clampError) throw clampError;
  const paidPence = transferPence + Number(offset ?? 0);
  // Same per-payout lock as the npm twin: a concurrent reconcile (webhook) holds it →
  // skip; the webhook will act on settled numbers.
  const { data: locked, error: lockError } = await db
    .from('payouts')
    .update({ reversal_locked_until: new Date(Date.now() + 2 * 60_000).toISOString() })
    .eq('id', payoutId)
    .or(`reversal_locked_until.is.null,reversal_locked_until.lt.${new Date().toISOString()}`)
    .select('id');
  if (lockError) throw lockError;
  if (!locked?.length) return;
  try {
    await reverseLocked(bookingId, payoutId, transferId, paidPence);
  } finally {
    await db.from('payouts').update({ reversal_locked_until: null }).eq('id', payoutId);
  }
}

async function reverseLocked(bookingId: string, payoutId: string, transferId: string, paidPence: number) {
  const { data: owed, error } = await db.rpc('payout_entitlement_pence', { p_booking_id: bookingId });
  if (error) throw error;
  const transfer = await stripe.transfers.retrieve(transferId);
  const alreadyReversed = transfer.amount_reversed ?? 0;
  const delta = Math.max(paidPence - Number(owed ?? 0) - alreadyReversed, 0);
  if (delta <= 0) return;
  const target = alreadyReversed + delta;
  const context = { payout_id: payoutId, transfer_id: transferId, delta_pence: delta, target_reversed_pence: target, owed_pence: Number(owed ?? 0), trigger: 'post_release' };
  try {
    await stripe.transfers.createReversal(
      transferId,
      { amount: delta, metadata: { booking_id: bookingId, payout_id: payoutId, trigger: 'post_release' } },
      { idempotencyKey: `urban-assist:payout:${payoutId}:reversed-to:${target}` },
    );
  } catch (e) {
    await db.from('audit_log').insert({ actor_id: null, action: 'payout.reversal_failed', entity_type: 'booking', entity_id: bookingId, new_data: { ...context, error: e instanceof Error ? e.message.slice(0, 500) : 'unknown' } });
    throw e;
  }
  await db.from('audit_log').insert({ actor_id: null, action: 'payout.reversed', entity_type: 'booking', entity_id: bookingId, new_data: context });
}

// Constant-time string compare: no early exit on first mismatch.
function timingSafeEqual(a: string, b: string): boolean {
  if (!a || !b) return false;
  const max = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < max; i++) {
    diff |= a.charCodeAt(i % a.length) ^ b.charCodeAt(i % b.length);
  }
  return diff === 0;
}

function isAuthorized(req: Request): boolean {
  const secret = req.headers.get('x-edge-function-secret') ?? '';
  const bearer = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  // Service-role-as-bearer kept for manual/legacy invocation; both branches
  // compare in constant time.
  return Boolean(
    (EDGE_FUNCTION_SECRET && timingSafeEqual(secret, EDGE_FUNCTION_SECRET)) ||
      (SERVICE_ROLE_KEY && timingSafeEqual(bearer, SERVICE_ROLE_KEY)),
  );
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function json(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}
