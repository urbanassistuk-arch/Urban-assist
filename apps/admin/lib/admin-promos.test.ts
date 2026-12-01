import { describe, expect, it } from 'vitest';
import { PromoCreateInput, promoDiscountPence, promoLifecycle, promoRowFromInput } from './admin-promos';

describe('PromoCreateInput', () => {
  const base = { code: 'sum mer', discount_type: 'percent', discount_value: '15', first_booking_only: 'on' };

  it('uppercases and restricts the code, rejects percent outside 1–100 and inverted windows', () => {
    expect(PromoCreateInput.safeParse({ ...base, code: 'summer-25' }).success).toBe(true);
    expect(PromoCreateInput.parse({ ...base, code: 'summer-25' }).code).toBe('SUMMER-25');
    expect(PromoCreateInput.safeParse(base).success).toBe(false); // space
    expect(PromoCreateInput.safeParse({ ...base, code: 'X', discount_value: '150' }).success).toBe(false);
    expect(
      PromoCreateInput.safeParse({ ...base, code: 'X', starts_at: '2026-12-01', expires_at: '2026-11-01' }).success,
    ).toBe(false);
  });

  it('maps pounds to pence and blanks to null', () => {
    const row = promoRowFromInput(
      PromoCreateInput.parse({
        code: 'five',
        discount_type: 'fixed',
        discount_value: '5',
        max_redemptions: '',
        per_user_limit: '1',
        min_order_pounds: '20',
        max_discount_pounds: '',
        category_id: '',
        first_booking_only: 'on',
        show_on_home: undefined,
        is_public: 'on',
      }),
      'admin-1',
    );
    expect(row).toMatchObject({
      code: 'FIVE',
      discount_value: 500,
      max_redemptions: null,
      per_user_limit: 1,
      min_order_pence: 2000,
      max_discount_pence: null,
      category_id: null,
      first_booking_only: true,
      show_on_home: false,
      is_public: true,
      is_active: true,
      created_by: 'admin-1',
    });

    const defaults = PromoCreateInput.parse({ code: 'priv', discount_type: 'percent', discount_value: '10' });
    expect(defaults.is_public).toBe(false);
    expect(defaults.show_on_home).toBe(false);
  });
});

describe('promoDiscountPence', () => {
  it('rounds, caps and never exceeds the subtotal (mirrors the SQL)', () => {
    expect(promoDiscountPence({ discount_type: 'percent', discount_value: 10 }, 3333)).toBe(333);
    expect(promoDiscountPence({ discount_type: 'percent', discount_value: 50, max_discount_pence: 1000 }, 5000)).toBe(1000);
    expect(promoDiscountPence({ discount_type: 'fixed', discount_value: 500 }, 300)).toBe(300);
    expect(promoDiscountPence({ discount_type: 'fixed', discount_value: 500 }, 5000)).toBe(500);
  });
});

describe('promoLifecycle', () => {
  const now = Date.parse('2026-10-12T12:00:00Z');
  const p = { is_active: true, starts_at: null, expires_at: null, max_redemptions: null, redemption_count: 0 };
  it('orders archived > scheduled > expired > exhausted > active', () => {
    expect(promoLifecycle({ ...p, is_active: false }, now)).toBe('archived');
    expect(promoLifecycle({ ...p, starts_at: '2026-11-01T00:00:00Z' }, now)).toBe('scheduled');
    expect(promoLifecycle({ ...p, expires_at: '2026-10-01T00:00:00Z' }, now)).toBe('expired');
    expect(promoLifecycle({ ...p, max_redemptions: 1, redemption_count: 1 }, now)).toBe('exhausted');
    expect(promoLifecycle(p, now)).toBe('active');
  });
});
