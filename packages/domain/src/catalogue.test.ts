import { describe, expect, it } from 'vitest';
import { linePrice } from './catalogue';

describe('linePrice', () => {
  const addOn = { price_pence: 500, duration_mins: 10, max_quantity: 3 };

  it('variant replaces the base, add-ons stack by quantity', () => {
    expect(
      linePrice({
        basePence: 4_000,
        baseDurationMins: 60,
        variant: { price_pence: 6_000, duration_mins: 90 },
        addOns: [{ addOn, quantity: 2 }],
      }),
    ).toEqual({ pence: 7_000, durationMins: 110 });
  });

  it('falls back to the SKU base with no selections', () => {
    expect(linePrice({ basePence: 4_000, baseDurationMins: 60 })).toEqual({ pence: 4_000, durationMins: 60 });
  });

  it('rejects quantities a client could forge', () => {
    for (const quantity of [4, -1, 1.5]) {
      expect(() => linePrice({ basePence: 0, baseDurationMins: 0, addOns: [{ addOn, quantity }] })).toThrow(RangeError);
    }
  });
});
