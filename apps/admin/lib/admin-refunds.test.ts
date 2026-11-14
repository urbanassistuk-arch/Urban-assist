import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@urban-assist/integrations/stripe', () => ({ refundPaymentIntent: vi.fn(), stripe: vi.fn() }));
vi.mock('@urban-assist/integrations/firebase', () => ({ appendBookingStatus: vi.fn() }));
vi.mock('./admin-audit', () => ({ logAdminAction: vi.fn(async () => 1) }));
vi.mock('./admin-booking-ops', () => ({ setBookingStatus: vi.fn(async () => ({ ok: true })) }));

const { issueRefund, planRefund, refundIdempotencyKey } = await import('./admin-refunds');
const stripeMod = await import('@urban-assist/integrations/stripe');
const { setBookingStatus } = await import('./admin-booking-ops');

describe('planRefund', () => {
  it('refunds everything left when no amount is given', () => {
    expect(planRefund(4000, 0, null)).toEqual({ amount: 4000, remaining: 4000, full: true });
    expect(planRefund(4000, 1500, undefined)).toEqual({ amount: 2500, remaining: 2500, full: true });
  });

  it('caps a partial at what Stripe still allows and marks full when it empties the charge', () => {
    expect(planRefund(4000, 0, 500)).toEqual({ amount: 500, remaining: 4000, full: false });
    expect(planRefund(4000, 3500, 9999)).toEqual({ amount: 500, remaining: 500, full: true });
  });

  it('refuses when nothing is left or the amount is not a positive integer', () => {
    expect(planRefund(4000, 4000, null)).toEqual({ error: 'nothing_left_to_refund' });
    expect(planRefund(4000, 0, 0)).toEqual({ error: 'invalid_refund_amount' });
    expect(planRefund(4000, 0, -5)).toEqual({ error: 'invalid_refund_amount' });
    expect(planRefund(4000, 0, 12.5)).toEqual({ error: 'invalid_refund_amount' });
  });
});

describe('refundIdempotencyKey', () => {
  it('is stable for a double-click and distinct for a genuine second partial', () => {
    expect(refundIdempotencyKey('pi_1', 0, 500)).toBe('urban-assist:refund:pi_1:500');
    expect(refundIdempotencyKey('pi_1', 0, 500)).toBe(refundIdempotencyKey('pi_1', 0, 500));
    expect(refundIdempotencyKey('pi_1', 500, 500)).not.toBe(refundIdempotencyKey('pi_1', 0, 500));
  });
});

describe('issueRefund (audit #18)', () => {
  const ACTOR = { id: 'admin-1' };
  const payment = {
    id: 'pay-1',
    booking_id: 'bk-1',
    method: 'card',
    status: 'succeeded',
    amount_pence: 1000,
    refunded_pence: 200,
    stripe_payment_intent_id: 'pi_1',
  };

  function makeDb(opts: { payment?: Record<string, unknown> | null; insertError?: { message: string } } = {}) {
    const paymentUpdates: Array<{ patch: Record<string, unknown>; lt: [string, number] }> = [];
    const db = {
      from(table: string) {
        if (table === 'payments') {
          const chain: any = {
            select: () => chain,
            eq: () => chain,
            in: () => chain,
            order: () => chain,
            limit: () => chain,
            maybeSingle: async () => ({ data: opts.payment === undefined ? payment : opts.payment }),
            update: (patch: Record<string, unknown>) => ({
              eq: () => ({
                lt: async (col: string, v: number) => {
                  paymentUpdates.push({ patch, lt: [col, v] });
                  return { error: null };
                },
              }),
            }),
          };
          return chain;
        }
        if (table === 'refunds') {
          return {
            insert: () => ({
              select: () => ({
                single: async () =>
                  opts.insertError ? { data: null, error: opts.insertError } : { data: { id: 'rf-1' }, error: null },
              }),
            }),
          };
        }
        throw new Error(`unexpected table ${table}`);
      },
    };
    return { db, paymentUpdates };
  }

  function stripeCharge(amountRefunded: number) {
    vi.mocked(stripeMod.stripe).mockReturnValue({
      paymentIntents: {
        retrieve: vi.fn(async () => ({ amount: 1000, latest_charge: { amount_refunded: amountRefunded } })),
      },
    } as never);
    vi.mocked(stripeMod.refundPaymentIntent).mockResolvedValue({ id: 're_1' } as never);
  }

  beforeEach(() => vi.clearAllMocks());

  it('refuses a non-card payment without touching Stripe', async () => {
    const { db } = makeDb({ payment: { ...payment, method: 'cash' } });
    const res = await issueRefund(db, ACTOR, { bookingId: 'bk-1', reason: 'x' });
    expect(res).toEqual({ ok: false, error: 'no_refundable_payment', status: 400 });
    expect(stripeMod.refundPaymentIntent).not.toHaveBeenCalled();
  });

  it('partial: refunds against what Stripe says is left, increase-only, no cancel', async () => {
    stripeCharge(200);
    const { db, paymentUpdates } = makeDb();
    const res = await issueRefund(db, ACTOR, { bookingId: 'bk-1', amountPence: 300, reason: 'late' });

    expect(stripeMod.refundPaymentIntent).toHaveBeenCalledWith('pi_1', 300, 'urban-assist:refund:pi_1:500');
    expect(paymentUpdates).toEqual([{ patch: { refunded_pence: 500 }, lt: ['refunded_pence', 500] }]);
    expect(setBookingStatus).not.toHaveBeenCalled();
    expect(res).toMatchObject({ ok: true, amountPence: 300, full: false, cancelled: false });
  });

  it('full: refunds the remainder, flips status, cancels with the money settle', async () => {
    stripeCharge(200);
    const { db, paymentUpdates } = makeDb();
    const res = await issueRefund(db, ACTOR, { bookingId: 'bk-1', reason: 'no show' });

    expect(stripeMod.refundPaymentIntent).toHaveBeenCalledWith('pi_1', 800, 'urban-assist:refund:pi_1:1000');
    expect(paymentUpdates[0].patch).toEqual({ refunded_pence: 1000, status: 'refunded' });
    expect(setBookingStatus).toHaveBeenCalledWith(db, ACTOR, expect.objectContaining({ to: 'cancelled', settleMoney: true }));
    expect(res).toMatchObject({ ok: true, amountPence: 800, full: true, cancelled: true });
  });

  it('still records the payment and reports success when the ledger insert fails (money moved)', async () => {
    stripeCharge(0);
    const { db, paymentUpdates } = makeDb({ insertError: { message: 'boom' } });
    const res = await issueRefund(db, ACTOR, { bookingId: 'bk-1', amountPence: 100, reason: 'x' });
    expect(res).toMatchObject({ ok: true, refundId: '', stripeRefundId: 're_1' });
    expect(paymentUpdates).toHaveLength(1);
  });

  it('refuses when Stripe shows nothing left, even if our row disagrees', async () => {
    stripeCharge(1000);
    const { db } = makeDb();
    const res = await issueRefund(db, ACTOR, { bookingId: 'bk-1', reason: 'x' });
    expect(res).toEqual({ ok: false, error: 'nothing_left_to_refund', status: 400 });
    expect(stripeMod.refundPaymentIntent).not.toHaveBeenCalled();
  });
});
