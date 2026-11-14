import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// client.ts builds a process-wide Stripe singleton off STRIPE_SECRET_KEY, so every
// test drives payouts.ts through this stubbed module instead of letting a real
// client exist. Assertions below inspect the exact transfer calls made.
const accountsRetrieve = vi.fn();
const transfersCreate = vi.fn();
const transfersList = vi.fn();

vi.mock('./client', () => ({
  stripe: () => ({
    accounts: { retrieve: accountsRetrieve },
    transfers: { create: transfersCreate, list: transfersList },
  }),
}));

const { assertConnectPayoutReady, buildPrefill, releaseProviderEarnings } = await import('./payouts');

const PROVIDER_ID = 'a0000000-0000-4000-8000-0000000000aa';
const STRIPE_ACCOUNT_ID = 'acct_test_provider';

// Scripted responses for db.rpc('claim_booking_payout'), keyed by booking id.
interface ClaimScript {
  error?: { message: string };
  claim?: {
    payout_id: string;
    provider_id?: string;
    amount_pence?: number;
    claim_state: 'claimed' | 'processing' | 'paid';
  };
}

interface DbOptions {
  stripeAccountId?: string | null;
  failFirstPayoutUpdateWith?: string;
}

// Minimal fluent stub matching only the query shapes payouts.ts uses:
// profiles.select().eq().single(), bookings.select().eq().eq().order(),
// payouts.update().eq().eq(), notifications.insert(), rpc().
function makeDb(claims: Record<string, ClaimScript>, opts: DbOptions = {}) {
  const payoutUpdates: Array<Record<string, unknown>> = [];
  const notifications: Array<Record<string, unknown>> = [];
  let payoutUpdateCalls = 0;

  const db = {
    from(table: string) {
      switch (table) {
        case 'profiles':
          return {
            select: () => ({
              eq: () => ({
                single: async () => ({
                  data: {
                    stripe_account_id:
                      opts.stripeAccountId === undefined ? STRIPE_ACCOUNT_ID : opts.stripeAccountId,
                  },
                  error: null,
                }),
              }),
            }),
          };
        case 'payouts':
          return {
            update: (patch: Record<string, unknown>) => {
              payoutUpdates.push(patch);
              payoutUpdateCalls += 1;
              const fails =
                opts.failFirstPayoutUpdateWith !== undefined && payoutUpdateCalls === 1;
              return {
                eq: () => ({
                  eq: async () => ({
                    error: fails ? { message: opts.failFirstPayoutUpdateWith } : null,
                  }),
                }),
              };
            },
          };
        case 'notifications':
          return {
            insert: async (row: Record<string, unknown>) => {
              notifications.push(row);
              return { error: null };
            },
          };
        default:
          throw new Error(`unexpected table: ${table}`);
      }
    },
    rpc(fn: string, args: { p_booking_id: string; p_provider_id?: string; p_admin_release?: boolean }) {
      if (fn === 'payout_release_queue') {
        // The release path asks the payable queue (admin mode, scoped to the provider).
        expect(args.p_admin_release).toBe(true);
        expect(args.p_provider_id).toBe(PROVIDER_ID);
        return Promise.resolve({ data: Object.keys(claims).map((booking_id) => ({ booking_id, provider_id: PROVIDER_ID })), error: null });
      }
      const script = claims[args.p_booking_id];
      if (script?.error) {
        return Promise.resolve({ data: null, error: script.error });
      }
      const claim = script?.claim ?? null;
      return Promise.resolve({
        data: [
          claim
            ? {
                payout_id: claim.payout_id,
                provider_id: claim.provider_id ?? PROVIDER_ID,
                amount_pence: claim.amount_pence ?? 1234,
                stripe_account_id: STRIPE_ACCOUNT_ID,
                claim_state: claim.claim_state,
              }
            : null,
        ],
        error: null,
      });
    },
  };

  return { db: db as unknown as SupabaseClient, payoutUpdates, notifications };
}

beforeEach(() => {
  vi.clearAllMocks();
  accountsRetrieve.mockResolvedValue({ details_submitted: true, payouts_enabled: true });
  transfersList.mockResolvedValue({ data: [] });
});

describe('assertConnectPayoutReady', () => {
  it('rejects until Connect onboarding is submitted', async () => {
    accountsRetrieve.mockResolvedValue({ details_submitted: false, payouts_enabled: true });

    await expect(assertConnectPayoutReady(STRIPE_ACCOUNT_ID)).rejects.toThrow(
      /onboarding incomplete/i,
    );
    expect(accountsRetrieve).toHaveBeenCalledWith(STRIPE_ACCOUNT_ID);
  });

  it('rejects while payouts are disabled on the account', async () => {
    accountsRetrieve.mockResolvedValue({ details_submitted: true, payouts_enabled: false });

    await expect(assertConnectPayoutReady(STRIPE_ACCOUNT_ID)).rejects.toThrow(
      /payouts not enabled/i,
    );
  });

  it('accepts an account with both flags set', async () => {
    await expect(assertConnectPayoutReady(STRIPE_ACCOUNT_ID)).resolves.toBeUndefined();
  });
});

describe('releaseProviderEarnings', () => {
  it('releases nothing and never touches Stripe without a Connect account', async () => {
    const { db } = makeDb({}, { stripeAccountId: null });

    const res = await releaseProviderEarnings(db, PROVIDER_ID);

    expect(res).toEqual({ released: 0, processing: 0, alreadyPaid: 0, failed: 0, held: 0 });
    expect(accountsRetrieve).not.toHaveBeenCalled();
    expect(transfersCreate).not.toHaveBeenCalled();
  });

  it('classifies every completed booking into exactly one bucket', async () => {
    const { db, payoutUpdates, notifications } = makeDb({
      bk_held: { error: { message: 'payout_on_hold: dispute:fraudulent' } },
      bk_paid: { claim: { payout_id: 'pay_paid', claim_state: 'paid' } },
      bk_processing: { claim: { payout_id: 'pay_proc', claim_state: 'processing' } },
      bk_release: {
        claim: { payout_id: 'pay_rel', amount_pence: 1234, claim_state: 'claimed' },
      },
      // A claim row owned by someone else must never be paid from this release run.
      bk_foreign: {
        claim: { payout_id: 'pay_foreign', provider_id: 'other-provider', claim_state: 'claimed' },
      },
    });
    transfersCreate.mockResolvedValue({ id: 'tr_test_1' });

    const res = await releaseProviderEarnings(db, PROVIDER_ID);

    // The hold substring counts as held, never as failed — ops must be able to tell
    // "blocked on purpose" apart from "the transfer went wrong".
    expect(res).toEqual({ released: 1, processing: 1, alreadyPaid: 1, failed: 0, held: 1 });

    expect(transfersCreate).toHaveBeenCalledTimes(1);
    expect(transfersCreate).toHaveBeenCalledWith(
      {
        amount: 1234,
        currency: 'gbp',
        destination: STRIPE_ACCOUNT_ID,
        transfer_group: 'booking:bk_release',
        metadata: { booking_id: 'bk_release', payout_id: 'pay_rel' },
      },
      { idempotencyKey: 'urban-assist:booking:bk_release:payout:v1' },
    );

    expect(payoutUpdates[0]).toMatchObject({
      stripe_transfer_id: 'tr_test_1',
      status: 'paid',
      lease_expires_at: null,
      failure_reason: null,
    });
    expect(notifications).toHaveLength(1);
    expect(notifications[0]).toMatchObject({
      profile_id: PROVIDER_ID,
      type: 'payment.released',
    });
  });

  it('freezes the Stripe idempotency key — changing it risks double payment', async () => {
    const { db } = makeDb({ bk_x: { claim: { payout_id: 'pay_x', claim_state: 'claimed' } } });
    transfersCreate.mockResolvedValue({ id: 'tr_x' });

    await releaseProviderEarnings(db, PROVIDER_ID);

    expect(transfersCreate.mock.calls[0][1]).toEqual({
      idempotencyKey: 'urban-assist:booking:bk_x:payout:v1',
    });
  });

  it('marks the row failed after the transfer succeeded and the follow-up update failed', async () => {
    const { db, payoutUpdates, notifications } = makeDb(
      { bk_danger: { claim: { payout_id: 'pay_danger', amount_pence: 500, claim_state: 'claimed' } } },
      { failFirstPayoutUpdateWith: 'row updated concurrently' },
    );
    transfersCreate.mockResolvedValue({ id: 'tr_moved' });

    const res = await releaseProviderEarnings(db, PROVIDER_ID);

    // The transfer DID go out, then the payouts update failed. The row is 'failed' (so
    // admin release retries it) but records the transfer and says the money moved.
    expect(transfersCreate).toHaveBeenCalledTimes(1);
    expect(res).toEqual({ released: 0, processing: 0, alreadyPaid: 0, failed: 1, held: 0 });
    expect(payoutUpdates[0]).toMatchObject({ stripe_transfer_id: 'tr_moved', status: 'paid' });
    expect(payoutUpdates[1]).toMatchObject({
      status: 'failed',
      stripe_transfer_id: 'tr_moved',
      failure_reason: 'transfer_succeeded_row_update_failed: stripe_transfer_failed',
    });
    expect(notifications).toHaveLength(0);
  });

  it('adopts a transfer Stripe already has instead of paying twice (audit #13)', async () => {
    const { db, payoutUpdates } = makeDb({
      bk_retry: { claim: { payout_id: 'pay_retry', amount_pence: 900, claim_state: 'claimed' } },
    });
    // Earlier run: transfer of 800 went out, row update failed, row left 'failed'.
    transfersList.mockResolvedValue({ data: [{ id: 'tr_earlier', amount: 800 }] });

    const res = await releaseProviderEarnings(db, PROVIDER_ID);

    expect(transfersList).toHaveBeenCalledWith({ transfer_group: 'booking:bk_retry', limit: 1 });
    expect(transfersCreate).not.toHaveBeenCalled();
    expect(res.released).toBe(1);
    expect(payoutUpdates[0]).toMatchObject({ stripe_transfer_id: 'tr_earlier', amount_pence: 800, status: 'paid' });
  });

  it('marks the payout failed when Stripe refuses the transfer', async () => {
    const { db, payoutUpdates } = makeDb({
      bk_fail: { claim: { payout_id: 'pay_f', claim_state: 'claimed' } },
    });
    transfersCreate.mockRejectedValue(new Error('transfer not permitted'));

    const res = await releaseProviderEarnings(db, PROVIDER_ID);

    expect(res.failed).toBe(1);
    expect(res.released).toBe(0);
    expect(payoutUpdates[0]).toMatchObject({
      status: 'failed',
      failure_reason: 'transfer not permitted',
      lease_expires_at: null,
    });
  });
});

describe('buildPrefill', () => {
  it('maps registration answers onto the Stripe account', () => {
    const p = buildPrefill('Mary Ann Smith', {
      date_of_birth: '1990-04-07',
      bank_account_holder_name: 'Mary Smith',
      bank_sort_code: '108800',
      bank_account_number: '00012345',
    });
    expect(p.individual).toEqual({ first_name: 'Mary', last_name: 'Ann Smith', dob: { year: 1990, month: 4, day: 7 } });
    expect(p.external_account).toMatchObject({ routing_number: '108800', account_number: '00012345', currency: 'gbp' });
  });

  it('prefills nothing it cannot trust', () => {
    expect(buildPrefill('Cher', null)).toEqual({});
    expect(buildPrefill(null, { date_of_birth: 'bad', bank_sort_code: '108800', bank_account_number: null })).toEqual({});
  });
});
