import { describe, expect, it } from 'vitest';
import { cartItemLabel, cartSelectionsPayload, type CartItem } from '../components/cart-context';

const base: CartItem = { id: 'sku-1', title: 'Deep clean', pricePence: 10_000, durationMins: 240 };

describe('cart selections', () => {
  const picked: CartItem = {
    ...base,
    selection: { variantId: 'v-1', variantName: 'Large home', addOns: [{ addOnId: 'a-1', name: 'Fridge', quantity: 2 }] },
  };

  it('sends IDs and quantities only, keyed by SKU, and skips plain or provider-service lines', () => {
    const legacy: CartItem = { ...picked, id: 'ps-1', selectionType: 'provider_service' };
    expect(cartSelectionsPayload(picked, [base, legacy])).toEqual({
      'sku-1': { variant_id: 'v-1', addons: [{ addon_id: 'a-1', quantity: 2 }] },
    });
    expect(cartSelectionsPayload(base, [])).toBeUndefined();
  });

  it('labels a line with what its price covers', () => {
    expect(cartItemLabel(picked)).toBe('Deep clean · Large home · Fridge ×2');
    expect(cartItemLabel(base)).toBe('Deep clean');
  });
});
