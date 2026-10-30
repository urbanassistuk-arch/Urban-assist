import { describe, expect, it } from 'vitest';
import { linePrice, resolveSelection } from './catalogue';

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

describe('resolveSelection', () => {
  const base = { skuId: 'sku-1', pricePence: 4_000, durationMins: 60 };
  const row = { slug: 's', sort_order: 0, is_active: true };
  const variants = [
    { ...row, id: 'v-1', sku_id: 'sku-1', name: 'Double oven', price_pence: 6_000, duration_mins: 90 },
    { ...row, id: 'v-other', sku_id: 'sku-2', name: 'Other', price_pence: 1, duration_mins: 1 },
  ];
  const addOns = [
    { ...row, id: 'a-1', sku_id: 'sku-1', name: 'Extra shelf', price_pence: 500, duration_mins: 10, max_quantity: 3 },
    { ...row, id: 'a-off', sku_id: 'sku-1', name: 'Retired', price_pence: 500, duration_mins: 10, max_quantity: 3, is_active: false },
  ];

  it('prices variant + add-ons and returns a receipt', () => {
    const r = resolveSelection(base, { variantId: 'v-1', addOns: [{ addOnId: 'a-1', quantity: 2 }] }, variants, addOns);
    expect(r).toMatchObject({ pence: 7_000, durationMins: 110, variant: { id: 'v-1' } });
    expect(r.receipt).toEqual([{ addon_id: 'a-1', name: 'Extra shelf', price_pence: 500, duration_mins: 10, quantity: 2 }]);
  });

  it('rejects options that belong to another SKU, are inactive, repeated or over max', () => {
    expect(() => resolveSelection(base, { variantId: 'v-other' }, variants, addOns)).toThrow('variant_not_found');
    expect(() => resolveSelection(base, { addOns: [{ addOnId: 'a-off', quantity: 1 }] }, variants, addOns)).toThrow('addon_option_not_found');
    expect(() =>
      resolveSelection(base, { addOns: [{ addOnId: 'a-1', quantity: 1 }, { addOnId: 'a-1', quantity: 1 }] }, variants, addOns),
    ).toThrow('addon_option_invalid');
    expect(() => resolveSelection(base, { addOns: [{ addOnId: 'a-1', quantity: 4 }] }, variants, addOns)).toThrow('addon_option_invalid');
  });
});
