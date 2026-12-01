import { z } from 'zod';

// Promo code inputs + the discount formula (PR11). The formula mirrors
// public.promo_discount_pence so the admin preview and the redeem agree.

const nullableInt = (min: number, max: number) =>
  z.preprocess(
    (v) => (v == null || String(v).trim() === '' ? null : v),
    z.nullable(z.coerce.number().int().min(min).max(max)),
  );
const nullableDate = z.preprocess(
  (v) => (v == null || String(v).trim() === '' ? null : String(v)),
  z.nullable(z.string().refine((s) => !Number.isNaN(Date.parse(s)), 'Invalid date')),
);
const checkbox = z.preprocess((v) => v === 'on' || v === 'true' || v === true, z.boolean());

export const PromoCreateInput = z
  .object({
    code: z.string().trim().min(1).max(32).regex(/^[A-Za-z0-9_-]+$/, 'letters, digits, - and _').transform((s) => s.toUpperCase()),
    name: z.string().trim().max(80).optional(),
    discount_type: z.enum(['percent', 'fixed']),
    /** Percent (1–100) or pounds; converted to pence for fixed. */
    discount_value: z.coerce.number().positive(),
    max_redemptions: nullableInt(1, 1_000_000),
    per_user_limit: nullableInt(1, 100),
    starts_at: nullableDate,
    expires_at: nullableDate,
    min_order_pounds: z.preprocess((v) => (v == null || String(v).trim() === '' ? null : v), z.nullable(z.coerce.number().min(0).max(100_000))),
    max_discount_pounds: z.preprocess((v) => (v == null || String(v).trim() === '' ? null : v), z.nullable(z.coerce.number().positive().max(100_000))),
    category_id: z.preprocess((v) => (v == null || String(v).trim() === '' ? null : v), z.nullable(z.string().uuid())),
    first_booking_only: checkbox,
    show_on_home: checkbox,
    is_public: checkbox,
  })
  .superRefine((v, ctx) => {
    if (v.discount_type === 'percent' && (v.discount_value <= 0 || v.discount_value > 100)) {
      ctx.addIssue({ code: 'custom', path: ['discount_value'], message: 'Percent must be 1–100' });
    }
    if (v.discount_type === 'fixed' && v.discount_value > 100_000) {
      ctx.addIssue({ code: 'custom', path: ['discount_value'], message: 'Too large' });
    }
    if (v.starts_at && v.expires_at && Date.parse(v.starts_at) >= Date.parse(v.expires_at)) {
      ctx.addIssue({ code: 'custom', path: ['expires_at'], message: 'Expiry must be after the start' });
    }
  });

export type PromoCreate = z.infer<typeof PromoCreateInput>;

/** Form input → promo_codes row. */
export function promoRowFromInput(v: PromoCreate, createdBy: string) {
  return {
    code: v.code,
    name: v.name || null,
    discount_type: v.discount_type,
    discount_value: v.discount_type === 'percent' ? Math.round(v.discount_value) : Math.round(v.discount_value * 100),
    max_redemptions: v.max_redemptions,
    per_user_limit: v.per_user_limit,
    starts_at: v.starts_at ? new Date(v.starts_at).toISOString() : null,
    expires_at: v.expires_at ? new Date(v.expires_at).toISOString() : null,
    min_order_pence: v.min_order_pounds == null ? null : Math.round(v.min_order_pounds * 100),
    max_discount_pence: v.max_discount_pounds == null ? null : Math.round(v.max_discount_pounds * 100),
    category_id: v.category_id,
    first_booking_only: v.first_booking_only,
    show_on_home: v.show_on_home,
    is_public: v.is_public,
    is_active: true,
    created_by: createdBy,
  };
}

/** Pure: pence off for a subtotal, same as public.promo_discount_pence. */
export function promoDiscountPence(
  promo: { discount_type: 'percent' | 'fixed'; discount_value: number; max_discount_pence?: number | null },
  subtotalPence: number,
): number {
  if (promo.discount_type === 'percent') {
    const raw = Math.round((subtotalPence * promo.discount_value) / 100);
    return Math.min(raw, promo.max_discount_pence ?? Number.MAX_SAFE_INTEGER, subtotalPence);
  }
  return Math.min(promo.discount_value, subtotalPence);
}

export type PromoLifecycle = 'scheduled' | 'active' | 'expired' | 'exhausted' | 'archived';

/** Pure: the chip a promo row shows. */
export function promoLifecycle(
  p: { is_active: boolean; starts_at: string | null; expires_at: string | null; max_redemptions: number | null; redemption_count: number },
  now = Date.now(),
): PromoLifecycle {
  if (!p.is_active) return 'archived';
  if (p.starts_at && Date.parse(p.starts_at) > now) return 'scheduled';
  if (p.expires_at && Date.parse(p.expires_at) <= now) return 'expired';
  if (p.max_redemptions != null && p.redemption_count >= p.max_redemptions) return 'exhausted';
  return 'active';
}
