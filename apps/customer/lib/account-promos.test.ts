import { describe, expect, it } from 'vitest';
import { filterAvailableAccountPromos, type AccountPromoRow } from './account-promos';

const NOW = '2026-12-01T12:00:00.000Z';

function makePromo(overrides: Partial<AccountPromoRow> = {}): AccountPromoRow {
  return {
    id: 'promo-1',
    code: 'WELCOME10',
    discount_type: 'percent',
    discount_value: 10,
    expires_at: '2026-12-31T23:59:59.000Z',
    max_redemptions: 100,
    redemption_count: 5,
    is_active: true,
    is_public: true,
    starts_at: '2026-11-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('filterAvailableAccountPromos', () => {
  it('excludes private (is_public = false / missing) promo codes even when active', () => {
    const result = filterAvailableAccountPromos(
      [
        makePromo({ id: 'pub-1', code: 'PUBLIC10', is_public: true }),
        makePromo({ id: 'priv-1', code: 'VIP50', is_public: false }),
        makePromo({ id: 'priv-2', code: 'STAFF20', is_public: undefined }),
      ],
      new Set(),
      NOW,
    );
    expect(result.map((p) => p.code)).toEqual(['PUBLIC10']);
  });

  it('respects redeemed set, inactive, unstarted, expired, and exhausted caps', () => {
    const result = filterAvailableAccountPromos(
      [
        makePromo({ id: 'ok', code: 'OK' }),
        makePromo({ id: 'redeemed', code: 'USED' }),
        makePromo({ id: 'inactive', code: 'OFF', is_active: false }),
        makePromo({ id: 'future', code: 'SOON', starts_at: '2026-12-10T00:00:00.000Z' }),
        makePromo({ id: 'expired', code: 'OLD', expires_at: '2026-12-01T11:59:59.000Z' }),
        makePromo({ id: 'full', code: 'FULL', max_redemptions: 5, redemption_count: 5 }),
      ],
      new Set(['redeemed']),
      NOW,
    );
    expect(result).toEqual([
      {
        id: 'ok',
        code: 'OK',
        discount_type: 'percent',
        discount_value: 10,
        expires_at: '2026-12-31T23:59:59.000Z',
        status: 'available',
      },
    ]);
  });
});
