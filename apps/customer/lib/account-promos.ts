export interface AccountPromoRow {
  id: string;
  code: string;
  discount_type: string;
  discount_value: number;
  expires_at: string | null;
  max_redemptions: number | null;
  redemption_count: number;
  is_active: boolean;
  is_public?: boolean | null;
  starts_at: string | null;
}

export interface AvailableAccountPromo {
  id: string;
  code: string;
  discount_type: string;
  discount_value: number;
  expires_at: string | null;
  status: 'available';
}

export const ACCOUNT_PROMO_SELECT =
  'id,code,discount_type,discount_value,expires_at,max_redemptions,redemption_count,is_active,is_public,starts_at';

/**
 * Only active, explicitly public codes inside their validity/redemption window
 * appear on /account. Private/targeted codes fail closed when `is_public` is falsy.
 */
export function filterAvailableAccountPromos(
  rows: readonly AccountPromoRow[],
  redeemedIds: ReadonlySet<string>,
  nowIso: string,
): AvailableAccountPromo[] {
  return rows
    .filter(
      (promo) =>
        promo.is_active === true &&
        promo.is_public === true &&
        !redeemedIds.has(promo.id) &&
        (!promo.starts_at || promo.starts_at <= nowIso) &&
        (!promo.expires_at || promo.expires_at > nowIso) &&
        (promo.max_redemptions == null || promo.redemption_count < promo.max_redemptions),
    )
    .map(({ id, code, discount_type, discount_value, expires_at }) => ({
      id,
      code,
      discount_type,
      discount_value,
      expires_at,
      status: 'available' as const,
    }));
}
