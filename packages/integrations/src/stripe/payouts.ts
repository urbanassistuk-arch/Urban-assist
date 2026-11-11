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

  const { data: bookings, error } = await db
    .from('bookings')
    .select('id')
    .eq('provider_id', providerId)
    .eq('status', 'completed')
    .order('completed_at', { ascending: true });
  if (error) throw error;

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

    try {
      const transfer = await stripe().transfers.create(
        {
          amount: claim.amount_pence,
          currency: 'gbp',
          destination: claim.stripe_account_id,
          metadata: { booking_id: booking.id, payout_id: claim.payout_id },
        },
        { idempotencyKey: `urban-assist:booking:${booking.id}:payout:v1` },
      );
      const { error: payoutError } = await db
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
    } catch (releaseError) {
      const reason = releaseError instanceof Error ? releaseError.message : 'stripe_transfer_failed';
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
      failed += 1;
    }
  }

  return { released, processing, alreadyPaid, failed, held };
}
