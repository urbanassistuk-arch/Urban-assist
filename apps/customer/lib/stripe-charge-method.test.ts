import { describe, it, expect } from 'vitest';
import { chargeMethodLabel } from './stripe-charge-method';

describe('chargeMethodLabel', () => {
  it('prefers the wallet type for wallet-funded card charges', () => {
    expect(
      chargeMethodLabel({ payment_method_details: { type: 'card', card: { wallet: { type: 'apple_pay' } } } }),
    ).toBe('apple_pay');
  });

  it('falls back to the payment method type', () => {
    expect(chargeMethodLabel({ payment_method_details: { type: 'card', card: { wallet: null } } })).toBe('card');
    expect(chargeMethodLabel({ payment_method_details: { type: 'link' } })).toBe('link');
  });

  it('is undefined when details are missing', () => {
    expect(chargeMethodLabel({})).toBeUndefined();
    expect(chargeMethodLabel({ payment_method_details: null })).toBeUndefined();
  });
});
