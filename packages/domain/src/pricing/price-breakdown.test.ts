import { describe, expect, it } from 'vitest';
import { priceBreakdown, walletToApply } from './services/price-breakdown';
import { VAT_RATE } from '@urban-assist/utils';

describe('priceBreakdown', () => {
  it('shows the advertised rate on the item row and names the uplift', () => {
    const b = priceBreakdown({ prePromoPence: 3_000, basePence: 2_600, totalPence: 3_600 });
    expect(b.netPence).toBe(2_600);
    expect(b.extraLines).toEqual([
      { label: 'Peak time / area adjustment', pence: 400, negative: false },
    ]);
  });

  it('names a downward modifier as a reduction, not a negative uplift', () => {
    const b = priceBreakdown({ prePromoPence: 2_400, basePence: 2_600, totalPence: 2_880 });
    expect(b.netPence).toBe(2_600);
    expect(b.extraLines).toEqual([{ label: 'Off-peak reduction', pence: 200, negative: true }]);
  });

  it('adds no adjustment row when the base is unknown', () => {
    // Pre-column rows: asserting "no modifier applied" would be a claim we cannot make.
    const b = priceBreakdown({ prePromoPence: 3_000, basePence: null, totalPence: 3_600 });
    expect(b.netPence).toBe(3_000);
    expect(b.extraLines).toBeUndefined();
  });

  it('keeps the pre-discount charge on the item row so the promo is visible', () => {
    const b = priceBreakdown({
      prePromoPence: 3_000,
      basePence: 3_000,
      discountPence: 500,
      totalPence: 3_000,
    });
    expect(b.netPence).toBe(3_000);
    expect(b.discountPence).toBe(500);
  });

  it('deducts wallet credit from the total and shows it as its own line', () => {
    const b = priceBreakdown({
      prePromoPence: 3_000,
      basePence: 3_000,
      walletPence: 1_000,
      totalPence: 3_600,
    });
    expect(b.totalPence).toBe(2_600);
    expect(b.extraLines).toEqual([{ label: 'Wallet credit', pence: 1_000, negative: true }]);
  });

  it('reconciles: item ± lines − discount + VAT equals the total charged', () => {
    const base = 2_600;
    const b = priceBreakdown({
      prePromoPence: 3_000,
      basePence: base,
      discountPence: 500,
      walletPence: 200,
      totalPence: 3_000,
    });
    const vat = Math.round((3_000 - 500) * VAT_RATE); // VAT on the discounted subtotal
    const lines = (b.extraLines ?? []).reduce(
      (sum, l) => sum + (l.negative ? -l.pence : l.pence),
      0,
    );
    expect(b.netPence + lines - b.discountPence + vat).toBe(b.totalPence);
  });
});

describe('walletToApply', () => {
  it('caps the spend at the total, never the balance', () => {
    expect(walletToApply(10_000, 3_600, 'card')).toBe(3_600);
    expect(walletToApply(1_000, 3_600, 'card')).toBe(1_000);
  });

  it('hands credit back so a card charge clears Stripe’s 30p floor', () => {
    // 3600 - 3590 = 10p due, below the floor: give back 20p so 30p is charged.
    expect(walletToApply(3_590, 3_600, 'card')).toBe(3_570);
  });

  it('does not hold back credit on a cash booking, which Stripe never sees', () => {
    expect(walletToApply(3_590, 3_600, 'cash')).toBe(3_590);
  });

  it('lets credit cover a card booking in full rather than forcing a 30p charge', () => {
    expect(walletToApply(3_600, 3_600, 'card')).toBe(3_600);
  });

  it('treats a missing or negative balance as no credit', () => {
    expect(walletToApply(0, 3_600, 'card')).toBe(0);
    expect(walletToApply(-500, 3_600, 'card')).toBe(0);
  });
});
