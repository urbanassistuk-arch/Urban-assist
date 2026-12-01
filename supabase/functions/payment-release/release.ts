// Core release + auth helpers for payment-release (shared between Deno entrypoint and Vitest).
import { captureEdgeException } from '../_shared/sentry.ts';

export const STRIPE_API_VERSION = '2026-10-28.endive' as const;
export const STRIPE_TIMEOUT_MS = 20_000;
export const STRIPE_MAX_NETWORK_RETRIES = 2;

export interface PayoutClaim {
  payout_id: string;
  provider_id: string;
  amount_pence: number;
  stripe_account_id: string;
  claim_state: 'claimed' | 'processing' | 'paid';
}

export interface ReleaseDeps {
  db: any;
  stripe: any;
}

// Constant-time string compare: no early exit on first mismatch.
export function timingSafeEqual(a: string, b: string): boolean {
  if (!a || !b) return false;
  const max = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < max; i++) {
    diff |= a.charCodeAt(i % a.length) ^ b.charCodeAt(i % b.length);
  }
  return diff === 0;
}

export function isAuthorizedRequest(
  req: Request,
  edgeFunctionSecret: string,
  serviceRoleKey: string,
): boolean {
  const secret = req.headers.get('x-edge-function-secret') ?? '';
  const bearer = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  // invoke_scheduled_edge_function sends EDGE_FUNCTION_SECRET as Authorization: Bearer;
  // manual callers may use x-edge-function-secret or service_role bearer.
  return Boolean(
    (edgeFunctionSecret &&
      (timingSafeEqual(secret, edgeFunctionSecret) ||
        timingSafeEqual(bearer, edgeFunctionSecret))) ||
      (serviceRoleKey && timingSafeEqual(bearer, serviceRoleKey)),
  );
}

export async function releaseBookingWithDeps(
  deps: ReleaseDeps,
  bookingId: string,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const { db, stripe } = deps;
  const { data, error } = await db.rpc('claim_booking_payout', {
    p_booking_id: bookingId,
  });
  if (error) {
    const message = String(error.message ?? '').includes('provider_stripe_account_missing')
      ? 'provider_stripe_account_missing'
      : 'payout_not_eligible';
    return { status: 409, body: { error: message, booking_id: bookingId } };
  }

  const claim = (data?.[0] ?? null) as PayoutClaim | null;
  if (!claim) {
    await captureEdgeException('payment-release', new Error('payout_claim_failed'), {
      extra: { booking_id: bookingId },
    });
    return { status: 500, body: { error: 'payout_claim_failed' } };
  }
  if (claim.claim_state === 'paid') {
    return { status: 200, body: { booking_id: bookingId, status: 'paid', idempotent: true } };
  }
  if (claim.claim_state === 'processing') {
    return { status: 202, body: { booking_id: bookingId, status: 'processing' } };
  }

  let transfer: { id: string; amount?: number } | null = null;
  try {
    // Same transfer_group as packages/integrations/src/stripe/payouts.ts so both
    // payout paths adopt an existing transfer instead of minting a duplicate.
    const transferGroup = `booking:${bookingId}`;
    const existing = await stripe.transfers.list({ transfer_group: transferGroup, limit: 1 });
    transfer =
      existing.data?.[0] ??
      (await stripe.transfers.create(
        {
          amount: claim.amount_pence,
          currency: 'gbp',
          destination: claim.stripe_account_id,
          transfer_group: transferGroup,
          metadata: { booking_id: bookingId, payout_id: claim.payout_id },
        },
        { idempotencyKey: `urban-assist:booking:${bookingId}:payout:v1` },
      ));

    const { error: updateError } = await db
      .from('payouts')
      .update({
        stripe_transfer_id: transfer!.id,
        amount_pence: transfer!.amount ?? claim.amount_pence,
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
        amount_pence: transfer!.amount ?? claim.amount_pence,
      },
    });

    await reconcileReversal(
      deps,
      bookingId,
      claim.payout_id,
      transfer!.id,
      transfer!.amount ?? claim.amount_pence,
    ).catch(async (e: unknown) => {
      console.error(
        '[payment-release] post-release reconcile failed',
        bookingId,
        e instanceof Error ? e.message : e,
      );
      await captureEdgeException('payment-release', e, {
        extra: { stage: 'post_release_reconcile', booking_id: bookingId, payout_id: claim.payout_id },
      });
    });

    return {
      status: 200,
      body: {
        booking_id: bookingId,
        payout_id: claim.payout_id,
        transfer_id: transfer!.id,
        amount_pence: transfer!.amount ?? claim.amount_pence,
        status: 'paid',
      },
    };
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'stripe_transfer_failed';
    await captureEdgeException('payment-release', err, {
      extra: {
        stage: 'transfer_or_record',
        booking_id: bookingId,
        payout_id: claim.payout_id,
        transfer_id: transfer?.id ?? null,
      },
    });
    await db
      .from('payouts')
      .update({
        status: 'failed',
        ...(transfer ? { stripe_transfer_id: transfer.id } : {}),
        failure_reason: (transfer ? `transfer_succeeded_row_update_failed: ${reason}` : reason).slice(0, 500),
        updated_at: new Date().toISOString(),
        lease_expires_at: null,
      })
      .eq('id', claim.payout_id)
      .eq('status', 'pending');
    return { status: 502, body: { error: 'stripe_transfer_failed', booking_id: bookingId } };
  }
}

async function reconcileReversal(
  deps: ReleaseDeps,
  bookingId: string,
  payoutId: string,
  transferId: string,
  transferPence: number,
) {
  const { db } = deps;
  const { data: offset, error: clampError } = await db.rpc('clamp_payout_offset', {
    p_booking_id: bookingId,
  });
  if (clampError) throw clampError;
  const paidPence = transferPence + Number(offset ?? 0);
  const { data: locked, error: lockError } = await db
    .from('payouts')
    .update({ reversal_locked_until: new Date(Date.now() + 2 * 60_000).toISOString() })
    .eq('id', payoutId)
    .or(`reversal_locked_until.is.null,reversal_locked_until.lt.${new Date().toISOString()}`)
    .select('id');
  if (lockError) throw lockError;
  if (!locked?.length) return;
  try {
    await reverseLocked(deps, bookingId, payoutId, transferId, paidPence);
  } finally {
    await db.from('payouts').update({ reversal_locked_until: null }).eq('id', payoutId);
  }
}

async function reverseLocked(
  deps: ReleaseDeps,
  bookingId: string,
  payoutId: string,
  transferId: string,
  paidPence: number,
) {
  const { db, stripe } = deps;
  const { data: owed, error } = await db.rpc('payout_entitlement_pence', {
    p_booking_id: bookingId,
  });
  if (error) throw error;
  const transfer = await stripe.transfers.retrieve(transferId);
  const alreadyReversed = transfer.amount_reversed ?? 0;
  const delta = Math.max(paidPence - Number(owed ?? 0) - alreadyReversed, 0);
  if (delta <= 0) return;
  const target = alreadyReversed + delta;
  const context = {
    payout_id: payoutId,
    transfer_id: transferId,
    delta_pence: delta,
    target_reversed_pence: target,
    owed_pence: Number(owed ?? 0),
    trigger: 'post_release',
  };
  try {
    await stripe.transfers.createReversal(
      transferId,
      { amount: delta, metadata: { booking_id: bookingId, payout_id: payoutId, trigger: 'post_release' } },
      { idempotencyKey: `urban-assist:payout:${payoutId}:reversed-to:${target}` },
    );
  } catch (e) {
    await db.from('audit_log').insert({
      actor_id: null,
      action: 'payout.reversal_failed',
      entity_type: 'booking',
      entity_id: bookingId,
      new_data: { ...context, error: e instanceof Error ? e.message.slice(0, 500) : 'unknown' },
    });
    throw e;
  }
  await db.from('audit_log').insert({
    actor_id: null,
    action: 'payout.reversed',
    entity_type: 'booking',
    entity_id: bookingId,
    new_data: context,
  });
}
