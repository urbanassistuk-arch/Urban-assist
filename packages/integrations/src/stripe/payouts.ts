import type { SupabaseClient } from '@supabase/supabase-js';
import type { ProviderPayoutReleaseResult } from '@urban-assist/types';
import type Stripe from 'stripe';
import { stripe } from './client';

/** Stripe account fields we can fill from the provider's /register answers. */
export function buildPrefill(
  fullName: string | null | undefined,
  d: {
    date_of_birth?: string | null;
    bank_account_holder_name?: string | null;
    bank_sort_code?: string | null;
    bank_account_number?: string | null;
  } | null,
): Pick<Stripe.AccountCreateParams, 'individual' | 'external_account'> {
  const out: Pick<Stripe.AccountCreateParams, 'individual' | 'external_account'> = {};
  const individual: Stripe.AccountCreateParams.Individual = {};
  const parts = fullName?.trim().split(/\s+/) ?? [];
  if (parts.length >= 2) {
    individual.first_name = parts[0];
    individual.last_name = parts.slice(1).join(' ');
  }
  const dob = d?.date_of_birth?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (dob) individual.dob = { year: +dob[1], month: +dob[2], day: +dob[3] };
  if (Object.keys(individual).length) out.individual = individual;
  if (d?.bank_sort_code && d.bank_account_number) {
    out.external_account = {
      object: 'bank_account',
      country: 'GB',
      currency: 'gbp',
      routing_number: d.bank_sort_code,
      account_number: d.bank_account_number,
      account_holder_name: d.bank_account_holder_name ?? undefined,
      account_holder_type: 'individual',
    };
  }
  return out;
}

async function registrationPrefill(
  db: SupabaseClient,
  providerId: string,
  profile: { full_name?: string | null },
) {
  const { data } = await (db as any)
    .from('provider_sensitive_details')
    .select('date_of_birth, bank_account_holder_name, bank_sort_code, bank_account_number')
    .eq('provider_id', providerId)
    .maybeSingle();
  return buildPrefill(profile.full_name, data);
}

export interface PayoutOnboardingLink {
  url: string;
  expires_at: number;
}

export async function createDashboardLoginLink(
  db: SupabaseClient,
  userId: string,
): Promise<{ url: string }> {
  const { data: profile, error } = await db
    .from('profiles')
    .select('stripe_account_id')
    .eq('id', userId)
    .single();

  if (error || !profile?.stripe_account_id) {
    throw new Error('Stripe account not connected');
  }

  const link = await stripe().accounts.createLoginLink(profile.stripe_account_id);
  return { url: link.url };
}

export async function createPayoutOnboardingLink(
  db: SupabaseClient,
  providerId: string,
  returnUrl: string,
): Promise<PayoutOnboardingLink> {
  const { data: profile, error } = await db
    .from('profiles')
    .select('stripe_account_id, email, full_name, phone')
    .eq('id', providerId)
    .single();

  if (error || !profile) {
    throw error ?? new Error('Provider profile not found');
  }

  let stripeAccountId = profile.stripe_account_id;

  // A saved id can point at an account Stripe no longer has (key rotated to a
  // different platform account, or the account was deleted). Reusing it makes
  // onboarding fail forever, so treat it as never connected.
  if (stripeAccountId) {
    try {
      await stripe().accounts.retrieve(stripeAccountId);
    } catch (e: unknown) {
      if ((e as { code?: string })?.code !== 'resource_missing') throw e;
      console.warn('[stripe-connect] saved account missing, re-creating', stripeAccountId);
      stripeAccountId = null;
    }
  }

  if (!stripeAccountId) {
    // Registration already collected name, DOB and bank details. Prefilling them
    // means Stripe only asks the provider to confirm, not retype. Stripe accepts
    // prefill only before the first account link, so this helps new accounts only.
    const prefill = await registrationPrefill(db, providerId, profile);
    const ind = prefill.individual;
    // Accounts v2: this platform cannot create v1 accounts ("Stripe no longer
    // recommends Accounts v1…"). A v2 account keeps the same acct_ id and works
    // with every v1 call below (account links, login links, transfers).
    const create = (withIdentity: boolean) =>
      stripe().v2.core.accounts.create({
        contact_email: profile.email || undefined,
        display_name: profile.full_name || undefined,
        dashboard: 'express',
        identity: {
          country: 'gb',
          entity_type: 'individual',
          ...(withIdentity && ind
            ? {
                individual: {
                  ...(ind.first_name ? { given_name: ind.first_name, surname: ind.last_name } : {}),
                  ...(ind.dob ? { date_of_birth: ind.dob } : {}),
                  ...(profile.email ? { email: profile.email } : {}),
                  // auth mirrors the phone without "+"; Stripe wants E.164.
                  ...(profile.phone ? { phone: `+${String(profile.phone).replace(/^\+/, '')}` } : {}),
                },
              }
            : {}),
        },
        configuration: {
          // Stripe refuses stripe_transfers without merchant card_payments.
          merchant: { capabilities: { card_payments: { requested: true } } },
          recipient: { capabilities: { stripe_balance: { stripe_transfers: { requested: true } } } },
        },
        defaults: {
          currency: 'gbp',
          responsibilities: { fees_collector: 'application', losses_collector: 'application' },
        },
      } as any); // ponytail: v2 param types lag the API; shape verified against test mode 2026-11-11
    let account: { id: string };
    try {
      account = await create(true);
    } catch (e: unknown) {
      // Bad prefill must not block payouts: fall back to a bare account and let
      // onboarding collect everything.
      if (!ind) throw e;
      console.warn('[stripe-connect] identity prefill rejected, creating bare account:', e);
      account = await create(false);
    }
    if (prefill.external_account) {
      try {
        await stripe().accounts.createExternalAccount(account.id, {
          external_account: prefill.external_account as any,
        });
      } catch (e: unknown) {
        // Onboarding will simply ask for the bank account instead.
        console.warn('[stripe-connect] bank prefill rejected:', (e as Error)?.message);
      }
    }
    stripeAccountId = account.id;

    const { error: updateErr } = await db
      .from('profiles')
      .update({ stripe_account_id: stripeAccountId })
      .eq('id', providerId);

    if (updateErr) {
      throw updateErr;
    }
  }

  const link = await stripe().accountLinks.create({
    account: stripeAccountId,
    refresh_url: returnUrl,
    return_url: returnUrl,
    type: 'account_onboarding',
  });

  return {
    url: link.url,
    expires_at: link.expires_at,
  };
}

/** Throws if the Express account cannot receive transfers yet. */
export async function assertConnectPayoutReady(stripeAccountId: string): Promise<void> {
  const account = await stripe().accounts.retrieve(stripeAccountId);
  if (!account.details_submitted) {
    throw new Error('Connect onboarding incomplete — provider must finish Stripe setup');
  }
  if (!account.payouts_enabled) {
    throw new Error('Connect payouts not enabled on this account yet');
  }
}

interface BookingPayoutClaim {
  payout_id: string;
  provider_id: string;
  amount_pence: number;
  stripe_account_id: string;
  claim_state: 'claimed' | 'processing' | 'paid';
}

export async function releaseProviderEarnings(
  db: SupabaseClient,
  providerId: string,
): Promise<ProviderPayoutReleaseResult> {
  const { data: profile, error: profileError } = await db
    .from('profiles')
    .select('stripe_account_id')
    .eq('id', providerId)
    .single();
  if (profileError) throw profileError;
  if (!profile?.stripe_account_id) {
    return { released: 0, processing: 0, alreadyPaid: 0, failed: 0, held: 0 };
  }

  await assertConnectPayoutReady(profile.stripe_account_id);

  // Only what is still payable (+ failed/expired/held in admin mode). The old
  // "every completed booking" read was capped at PostgREST max_rows, so a provider
  // past 1000 completed jobs never had their newest ones released (audit #8).
  // ponytail: 500 per click; a provider with more pending payouts clicks again.
  const { data: queued, error } = await db.rpc('payout_release_queue', {
    p_limit: 500,
    p_provider_id: providerId,
    p_admin_release: true,
  });
  if (error) throw error;
  const bookings = ((queued ?? []) as { booking_id: string }[]).map((row) => ({ id: row.booking_id }));

  let released = 0;
  let processing = 0;
  let alreadyPaid = 0;
  let failed = 0;
  let held = 0;

  for (const booking of bookings ?? []) {
    const { data, error: claimError } = await db.rpc('claim_booking_payout', {
      p_booking_id: booking.id,
    });
    if (claimError) {
      // A partial refund or open dispute blocks this booking (202608080004). Counted and
      // returned rather than swallowed, otherwise "Release all" reports a clean run and
      // the admin never learns a disputed booking was passed over.
      if ((claimError.message ?? '').includes('payout_on_hold')) held += 1;
      continue;
    }

    const claim = (data?.[0] ?? null) as BookingPayoutClaim | null;
    if (!claim || claim.provider_id !== providerId) continue;
    if (claim.claim_state === 'paid') {
      alreadyPaid += 1;
      continue;
    }
    if (claim.claim_state === 'processing') {
      processing += 1;
      continue;
    }

    let transfer: { id: string; amount: number } | null = null;
    try {
      // Stripe is the source of truth for "did this booking already get paid" (audit #13).
      // A transfer that succeeded before the row update failed leaves the row 'failed', and
      // admin release retries failed rows; the idempotency key only dedupes for ~24h, so a
      // later retry minted a second transfer. Adopt the existing one instead.
      const transferGroup = `booking:${booking.id}`;
      const existing = await stripe().transfers.list({ transfer_group: transferGroup, limit: 1 });
      transfer =
        existing.data[0] ??
        (await stripe().transfers.create(
          {
            amount: claim.amount_pence,
            currency: 'gbp',
            destination: claim.stripe_account_id,
            transfer_group: transferGroup,
            metadata: { booking_id: booking.id, payout_id: claim.payout_id },
          },
          { idempotencyKey: `urban-assist:booking:${booking.id}:payout:v1` },
        ));
      const { error: payoutError } = await db
        .from('payouts')
        .update({
          stripe_transfer_id: transfer.id,
          // An adopted transfer carries what was actually sent, not today's recomputed claim.
          amount_pence: transfer.amount,
          status: 'paid',
          updated_at: new Date().toISOString(),
          lease_expires_at: null,
          failure_reason: null,
        })
        .eq('id', claim.payout_id)
        .eq('status', 'pending');
      if (payoutError) throw payoutError;

      await db.from('notifications').insert({
        profile_id: providerId,
        type: 'payment.released',
        payload: {
          booking_id: booking.id,
          payout_id: claim.payout_id,
          amount_pence: claim.amount_pence,
        },
      });
      released += 1;

      // A refund can land between the claim (amount computed) and the transfer. The
      // webhook defers while the payout is pending; reconciling here closes that
      // window without relying on Stripe's retry schedule. Outside the transfer's
      // failure path on purpose: the money moved, so this payout is NOT "failed".
      await reconcilePayoutReversal(db, booking.id, 'post_release').catch((reconcileError) =>
        console.error('[payouts] post-release reconcile failed', booking.id, reconcileError instanceof Error ? reconcileError.message : reconcileError),
      );
    } catch (releaseError) {
      const reason = releaseError instanceof Error ? releaseError.message : 'stripe_transfer_failed';
      await db
        .from('payouts')
        .update({
          status: 'failed',
          // Money moved but the row didn't record it: keep the id so ops can see it; the
          // next release adopts this transfer via transfer_group rather than paying again.
          ...(transfer ? { stripe_transfer_id: transfer.id } : {}),
          failure_reason: (transfer ? `transfer_succeeded_row_update_failed: ${reason}` : reason).slice(0, 500),
          updated_at: new Date().toISOString(),
          lease_expires_at: null,
        })
        .eq('id', claim.payout_id)
        .eq('status', 'pending');
      failed += 1;
    }
  }

  return { released, processing, alreadyPaid, failed, held };
}

export type PayoutReversalOutcome =
  | { status: 'none' }
  | { status: 'in_flight' }
  | { status: 'reversed'; reversedPence: number; transferId: string };

/**
 * Claws back from an already-paid transfer whatever the provider is no longer owed
 * after refunds / lost disputes (audit #4). Safe to call any number of times:
 *
 *  - owed comes from public.payout_entitlement_pence — the same number the claim
 *    pays — so a refund before or after the claim is never deducted twice;
 *  - already-reversed comes from STRIPE (transfer.amount_reversed), never a local
 *    counter: a reversal that landed before a DB/network error must not repeat when
 *    a retry outlives Stripe's ~24h idempotency window;
 *  - the idempotency key encodes the target reversed total, so concurrent callers
 *    that read the same state issue one reversal.
 *
 * 'in_flight' = a payout claim is mid-transfer; the caller decides (the webhook
 * throws so Stripe retries; the release paths reconcile after marking paid).
 * A failed reversal (e.g. the connected account's balance can't cover it) is written
 * to audit_log as payout.reversal_failed BEFORE rethrowing, so the loss stays
 * visible after Stripe stops retrying the webhook.
 */
export async function reconcilePayoutReversal(
  db: SupabaseClient,
  bookingId: string,
  trigger: string,
): Promise<PayoutReversalOutcome> {
  // Cash-commission set-off (20261116090100): an offset larger than the booking can
  // still carry goes back on the provider's ledger. Before the status checks on
  // purpose — a failed or held payout that will never be re-claimed must not keep
  // debt relief for a job that was refunded. Idempotent.
  const { error: clampError } = await db.rpc('clamp_payout_offset', { p_booking_id: bookingId });
  if (clampError) throw clampError;

  const { data: payout, error } = await db
    .from('payouts')
    .select('id, status, amount_pence, offset_pence, stripe_transfer_id')
    .eq('booking_id', bookingId)
    .maybeSingle();
  if (error) throw error;
  if (!payout) return { status: 'none' };
  if (payout.status === 'pending') return { status: 'in_flight' };
  if (payout.status !== 'paid' || !payout.stripe_transfer_id) return { status: 'none' };

  // Per-payout lock (compare-and-set): two reconciles reading the same
  // amount_reversed but different entitlements would compute different targets —
  // different idempotency keys — and BOTH reverse. Not acquired → in_flight; the
  // webhook throws on that and Stripe retries. Expires on its own if we crash.
  const { data: locked, error: lockError } = await db
    .from('payouts')
    .update({ reversal_locked_until: new Date(Date.now() + 2 * 60_000).toISOString() })
    .eq('id', payout.id)
    .or(`reversal_locked_until.is.null,reversal_locked_until.lt.${new Date().toISOString()}`)
    .select('id');
  if (lockError) throw lockError;
  if (!locked?.length) return { status: 'in_flight' };

  try {
    return await reverseLocked(db, bookingId, trigger, payout as { id: string; amount_pence: number; offset_pence: number | null; stripe_transfer_id: string });
  } finally {
    await db.from('payouts').update({ reversal_locked_until: null }).eq('id', payout.id);
  }
}

async function reverseLocked(
  db: SupabaseClient,
  bookingId: string,
  trigger: string,
  payout: { id: string; amount_pence: number; offset_pence: number | null; stripe_transfer_id: string },
): Promise<PayoutReversalOutcome> {
  // What the provider received for this booking: the transfer plus any cash-commission
  // debt settled out of it. Comparing the transfer alone against the entitlement would
  // under-reverse by the offset.
  const received = payout.amount_pence + (payout.offset_pence ?? 0);
  const { data: owed, error: owedError } = await db.rpc('payout_entitlement_pence', {
    p_booking_id: bookingId,
  });
  if (owedError) throw owedError;

  const transfer = await stripe().transfers.retrieve(payout.stripe_transfer_id);
  const alreadyReversed = transfer.amount_reversed ?? 0;
  // Same rule as payoutReversalDeltaPence in @urban-assist/domain/pricing (not
  // imported: domain depends on integrations). paid − owed − already reversed, ≥ 0.
  const delta = Math.max(received - Number(owed ?? 0) - alreadyReversed, 0);
  if (delta <= 0) return { status: 'none' };

  const target = alreadyReversed + delta;
  const context = { payout_id: payout.id, transfer_id: payout.stripe_transfer_id, delta_pence: delta, target_reversed_pence: target, owed_pence: Number(owed ?? 0), trigger };
  try {
    await stripe().transfers.createReversal(
      payout.stripe_transfer_id,
      { amount: delta, metadata: { booking_id: bookingId, payout_id: payout.id, trigger } },
      { idempotencyKey: `urban-assist:payout:${payout.id}:reversed-to:${target}` },
    );
  } catch (reversalError) {
    await db.from('audit_log').insert({
      actor_id: null,
      action: 'payout.reversal_failed',
      entity_type: 'booking',
      entity_id: bookingId,
      new_data: { ...context, error: reversalError instanceof Error ? reversalError.message.slice(0, 500) : 'unknown' },
    });
    throw reversalError;
  }

  await db.from('audit_log').insert({
    actor_id: null,
    action: 'payout.reversed',
    entity_type: 'booking',
    entity_id: bookingId,
    new_data: context,
  });
  return { status: 'reversed', reversedPence: delta, transferId: payout.stripe_transfer_id };
}
