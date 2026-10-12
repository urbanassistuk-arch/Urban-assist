import { describe, expect, it } from 'vitest';
import { computeCommission, paymentDisplayStatus, readPaymentFilters, readPaymentPaging } from './admin-payments';

describe('computeCommission', () => {
  it('rounds the way claim_booking_payout does', () => {
    expect(computeCommission(10000, 1500)).toEqual({ platform_pence: 1500, provider_pence: 8500 });
    expect(computeCommission(3333, 1500)).toEqual({ platform_pence: 500, provider_pence: 2833 });
    expect(computeCommission(3333, 0)).toEqual({ platform_pence: 0, provider_pence: 3333 });
  });
});

describe('paymentDisplayStatus', () => {
  it('derives partial refunds from refunded_pence, not a new enum value', () => {
    expect(paymentDisplayStatus('succeeded', 0)).toBe('succeeded');
    expect(paymentDisplayStatus('succeeded', 500)).toBe('partially_refunded');
    expect(paymentDisplayStatus('refunded', 4000)).toBe('refunded');
    expect(paymentDisplayStatus('failed', 0)).toBe('failed');
  });
});

describe('readPaymentFilters', () => {
  it('drops unknown enum values and malformed ids/dates', () => {
    expect(
      readPaymentFilters({ status: 'weird', method: 'cash', from: '2026-13-99x', customer: 'nope', refunded: '1', q: ' AB12 ' }),
    ).toEqual({
      status: undefined,
      method: 'cash',
      from: undefined,
      to: undefined,
      customer: undefined,
      provider: undefined,
      q: 'AB12',
      refunded: true,
    });
    expect(readPaymentFilters({ status: 'failed', from: '2026-10-01' }).status).toBe('failed');
  });
});

describe('readPaymentPaging', () => {
  it('clamps page and page size to the shared sizes', () => {
    expect(readPaymentPaging({})).toEqual({ page: 1, pageSize: 50 });
    expect(readPaymentPaging({ page: '-3', limit: '100' })).toEqual({ page: 1, pageSize: 100 });
    expect(readPaymentPaging({ page: '4', limit: '7' })).toEqual({ page: 4, pageSize: 50 });
  });
});
