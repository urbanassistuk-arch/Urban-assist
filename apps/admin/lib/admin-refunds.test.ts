import { describe, expect, it, vi } from 'vitest';

vi.mock('@urban-assist/integrations/stripe', () => ({ refundPaymentIntent: vi.fn(), stripe: vi.fn() }));
vi.mock('@urban-assist/integrations/firebase', () => ({ appendBookingStatus: vi.fn() }));
vi.mock('./admin-audit', () => ({ logAdminAction: vi.fn(async () => 1) }));

const { planRefund, refundIdempotencyKey } = await import('./admin-refunds');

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
