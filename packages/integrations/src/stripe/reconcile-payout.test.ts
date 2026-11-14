import { beforeEach, describe, expect, it, vi } from 'vitest';

const retrieve = vi.fn();
const createReversal = vi.fn();
vi.mock('./client', () => ({
  stripe: () => ({ transfers: { retrieve, createReversal } }),
}));

const { reconcilePayoutReversal } = await import('./payouts');

type Payout = { id: string; status: string; amount_pence: number; offset_pence?: number; stripe_transfer_id: string | null } | null;

function fakeDb(payout: Payout, owed: number, { lockAvailable = true } = {}) {
  const audit: Array<Record<string, unknown>> = [];
  const lockWrites: Array<unknown> = [];
  const rpcCalls: string[] = [];
  const db = {
    from: (table: string) => {
      if (table === 'payouts') {
        return {
          select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: payout, error: null }) }) }),
          update: (values: { reversal_locked_until: string | null }) => {
            lockWrites.push(values.reversal_locked_until);
            return {
              // acquire: update().eq().or().select()
              eq: () => ({
                or: () => ({ select: async () => ({ data: lockAvailable ? [{ id: payout?.id }] : [], error: null }) }),
                // release: update().eq() awaited directly
                then: (resolve: (v: unknown) => void) => resolve({ error: null }),
              }),
            };
          },
        };
      }
      if (table === 'audit_log') {
        return { insert: async (row: Record<string, unknown>) => { audit.push(row); return { error: null }; } };
      }
      throw new Error(`unexpected table ${table}`);
    },
    rpc: async (name: string) => {
      rpcCalls.push(name);
      // The SQL clamp is covered by cash-setoff.db.test.ts; here it only has to be called.
      if (name === 'clamp_payout_offset') return { data: payout?.offset_pence ?? 0, error: null };
      expect(name).toBe('payout_entitlement_pence');
      return { data: owed, error: null };
    },
  };
  return { db: db as any, audit, lockWrites, rpcCalls };
}

const PAID = { id: 'po_1', status: 'paid', amount_pence: 17500, stripe_transfer_id: 'tr_1' };

beforeEach(() => {
  retrieve.mockReset();
  createReversal.mockReset();
});

describe('reconcilePayoutReversal', () => {
  it('does nothing when there is no payout yet (the claim will be refund-aware)', async () => {
    const { db } = fakeDb(null, 0);
    await expect(reconcilePayoutReversal(db, 'b1', 'refund')).resolves.toEqual({ status: 'none' });
    expect(createReversal).not.toHaveBeenCalled();
  });

  it('reports in_flight for a pending payout instead of guessing', async () => {
    const { db } = fakeDb({ ...PAID, status: 'pending' }, 0);
    await expect(reconcilePayoutReversal(db, 'b1', 'refund')).resolves.toEqual({ status: 'in_flight' });
    expect(createReversal).not.toHaveBeenCalled();
  });

  it('counts cash-commission set-off as received: transfer + offset − owed is reversed', async () => {
    retrieve.mockResolvedValue({ amount_reversed: 0 });
    // Entitlement was £175: £145 transferred, £30 settled against cash-commission debt.
    const { db, rpcCalls } = fakeDb({ ...PAID, amount_pence: 14500, offset_pence: 3000 }, 13125);
    const out = await reconcilePayoutReversal(db, 'b1', 'refund');
    // Without the offset this would reverse only 14500 − 13125 = 1375 and leave £30 unrecovered.
    expect(out).toMatchObject({ status: 'reversed', reversedPence: 4375 });
    expect(rpcCalls[0]).toBe('clamp_payout_offset');
  });

  it('clamps the offset even when there is nothing to reverse (failed payout, refunded job)', async () => {
    const { db, rpcCalls } = fakeDb({ ...PAID, status: 'failed', offset_pence: 3000 }, 0);
    await expect(reconcilePayoutReversal(db, 'b1', 'refund')).resolves.toEqual({ status: 'none' });
    expect(rpcCalls).toEqual(['clamp_payout_offset']);
  });

  it('reverses paid − owed − already-reversed, keyed by the target total', async () => {
    retrieve.mockResolvedValue({ amount_reversed: 0 });
    const { db, audit } = fakeDb(PAID, 13125); // £50 of £200 refunded at 12.5%
    const out = await reconcilePayoutReversal(db, 'b1', 'refund');

    expect(out).toEqual({ status: 'reversed', reversedPence: 4375, transferId: 'tr_1' });
    expect(createReversal).toHaveBeenCalledWith(
      'tr_1',
      expect.objectContaining({ amount: 4375 }),
      { idempotencyKey: 'urban-assist:payout:po_1:reversed-to:4375' },
    );
    expect(audit.map((a) => a.action)).toEqual(['payout.reversed']);
  });

  it('trusts Stripe for what was already reversed — a retry after success reverses nothing', async () => {
    retrieve.mockResolvedValue({ amount_reversed: 4375 });
    const { db } = fakeDb(PAID, 13125);
    await expect(reconcilePayoutReversal(db, 'b1', 'refund')).resolves.toEqual({ status: 'none' });
    expect(createReversal).not.toHaveBeenCalled();
  });

  it('second partial refund reverses only the new share on top of the first', async () => {
    retrieve.mockResolvedValue({ amount_reversed: 4375 });
    const { db } = fakeDb(PAID, 8750); // £100 refunded in total
    const out = await reconcilePayoutReversal(db, 'b1', 'refund');
    expect(out).toMatchObject({ status: 'reversed', reversedPence: 4375 });
    expect(createReversal).toHaveBeenCalledWith('tr_1', expect.objectContaining({ amount: 4375 }), {
      idempotencyKey: 'urban-assist:payout:po_1:reversed-to:8750',
    });
  });

  it('no reversal while the entitlement still covers the paid amount', async () => {
    retrieve.mockResolvedValue({ amount_reversed: 0 });
    const { db } = fakeDb(PAID, 17500);
    await expect(reconcilePayoutReversal(db, 'b1', 'refund')).resolves.toEqual({ status: 'none' });
  });

  it('lock held by another reconcile → in_flight, and no reversal (no double clawback)', async () => {
    retrieve.mockResolvedValue({ amount_reversed: 0 });
    const { db } = fakeDb(PAID, 0, { lockAvailable: false });
    await expect(reconcilePayoutReversal(db, 'b1', 'refund')).resolves.toEqual({ status: 'in_flight' });
    expect(retrieve).not.toHaveBeenCalled();
    expect(createReversal).not.toHaveBeenCalled();
  });

  it('releases the lock even when the reversal throws', async () => {
    retrieve.mockResolvedValue({ amount_reversed: 0 });
    createReversal.mockRejectedValue(new Error('boom'));
    const { db, lockWrites } = fakeDb(PAID, 0);
    await expect(reconcilePayoutReversal(db, 'b1', 'refund')).rejects.toThrow('boom');
    // acquire (a timestamp) then release (null)
    expect(lockWrites).toHaveLength(2);
    expect(lockWrites[0]).toEqual(expect.any(String));
    expect(lockWrites[1]).toBeNull();
  });

  it('records payout.reversal_failed BEFORE rethrowing, so the loss outlives webhook retries', async () => {
    retrieve.mockResolvedValue({ amount_reversed: 0 });
    createReversal.mockRejectedValue(new Error('insufficient_funds'));
    const { db, audit } = fakeDb(PAID, 0);

    await expect(reconcilePayoutReversal(db, 'b1', 'dispute_lost')).rejects.toThrow('insufficient_funds');
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({
      action: 'payout.reversal_failed',
      entity_id: 'b1',
      new_data: expect.objectContaining({ delta_pence: 17500, trigger: 'dispute_lost', error: 'insufficient_funds' }),
    });
  });
});
