import { describe, expect, it } from 'vitest';
import {
  payoutBasisPence,
  payoutEntitlementPence,
  payoutReversalDeltaPence,
} from './services/payout-entitlement';

// £200 job, no VAT, 12.5% commission → £175 owed with no refunds.
const PRICE = 20000;
const BPS = 1250;

describe('payout entitlement', () => {
  it('no refunds → commission-net on the full price', () => {
    expect(payoutEntitlementPence(PRICE, PRICE, 0, BPS)).toBe(17500);
  });

  it('only the ex-VAT share of refunded cash comes off the basis', () => {
    // £30 + £6 VAT = £36; refund £18 (half) → basis £15.
    expect(payoutBasisPence(3000, 3600, 1800)).toBe(1500);
  });

  it('wallet-funded part is not over-deducted (card = total − wallet)', () => {
    // £60 job, £20 wallet + £40 card; £20 card refunded → basis £40, not £30.
    expect(payoutBasisPence(6000, 6000, 2000)).toBe(4000);
  });

  it('never goes below zero, even if refunds exceed the total', () => {
    expect(payoutBasisPence(PRICE, PRICE, 99999)).toBe(0);
    expect(payoutEntitlementPence(PRICE, PRICE, PRICE, BPS)).toBe(0);
  });

  it('a lost partial dispute counts like a refund of that amount', () => {
    // The entitlement takes refunded + dispute-lost as one cash figure, so a lost
    // £50 dispute must land exactly where a £50 refund does.
    expect(payoutEntitlementPence(PRICE, PRICE, 5000, BPS)).toBe(13125); // basis 150 − 12.5%
  });
});

describe('payout reversal delta is order-independent', () => {
  const owed = (lost: number) => payoutEntitlementPence(PRICE, PRICE, lost, BPS);

  it('claim → refund: paid full, then £50 refunded → claw back the share of £50 only', () => {
    const paid = owed(0); // 17500
    expect(payoutReversalDeltaPence(paid, owed(5000), 0)).toBe(17500 - 13125); // 4375
  });

  it('refund → claim → second refund: the first refund is never deducted twice', () => {
    const paid = owed(5000); // claimed after £50 refund: 13125
    // Second £50 refund: cumulative £100 lost. Pro-rating the paid amount by the
    // cumulative refund would reverse ~£65.63; the real loss is the share of £50.
    expect(payoutReversalDeltaPence(paid, owed(10000), 0)).toBe(13125 - 8750); // 4375
  });

  it('two partial refunds after payout, second run sees the first reversal in Stripe', () => {
    const paid = owed(0);
    const first = payoutReversalDeltaPence(paid, owed(5000), 0);
    const second = payoutReversalDeltaPence(paid, owed(10000), first);
    expect(first + second).toBe(paid - owed(10000));
  });

  it('a retry after the reversal already landed reverses nothing more', () => {
    const paid = owed(0);
    const delta = payoutReversalDeltaPence(paid, owed(5000), 0);
    expect(payoutReversalDeltaPence(paid, owed(5000), delta)).toBe(0);
  });

  it('full refund after payout reverses the whole transfer', () => {
    expect(payoutReversalDeltaPence(owed(0), owed(PRICE), 0)).toBe(17500);
  });

  it('nothing owed back when entitlement still covers what was paid', () => {
    expect(payoutReversalDeltaPence(owed(5000), owed(5000), 0)).toBe(0);
  });
});
