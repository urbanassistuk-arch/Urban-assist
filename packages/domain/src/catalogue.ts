// Catalogue domain model: the 4-tier taxonomy in our own vocabulary.
//
//   L1 category     → service_categories      (exists)
//   L2 subcategory  → service_subcategories   (exists)
//   L3 sku          → service_skus            (exists; the bookable package)
//   L4 variant      → service_sku_variants    (20261030120000, live)
//   L4 add-on       → service_sku_addons      (20261030120000, live)
//   booking line    → booking_items           (+ variant_id, addons jsonb receipt)
//   questions       → service_attributes      (exists; per-SKU intake fields)
//   price rules     → pricing_modifiers       (exists; region/time % adjustments)
//
// Informed by docs/reverse-engineering/catalogue-and-taxonomy/, not a port of it:
// presentation/SDUI fields, surge/happy-hour (pricing_modifiers covers it), care
// plans, subscriptions and per-package ratings are deliberately absent (honest-V1,
// see docs/UC-ADAPTATION-PLAN.md). Money is integer pence, stored net of VAT.

import type { Database } from '@urban-assist/db';

type Row<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Row'];

export type CatalogueCategory = Row<'service_categories'>;
export type CatalogueSubcategory = Row<'service_subcategories'>;
export type CatalogueSku = Row<'service_skus'>;
export type SkuQuestionRow = Row<'service_attributes'>;

/** service_attributes.input_type is free text in the DB; these are the values the app renders. */
export type SkuQuestionInputType = 'text' | 'number' | 'select' | 'boolean';

/** L4: a mutually exclusive size/type of one SKU (e.g. "Single oven" vs "Double oven"). Pick exactly one; replaces the SKU price. */
export type SkuVariant = Row<'service_sku_variants'>;

/** L4: an optional extra stacked on a SKU (e.g. "Extra shelf"). Pick 0..max_quantity. */
export type SkuAddOn = Row<'service_sku_addons'>;

export interface LineSelection {
  basePence: number;
  baseDurationMins: number;
  variant?: Pick<SkuVariant, 'price_pence' | 'duration_mins'>;
  addOns?: { addOn: Pick<SkuAddOn, 'price_pence' | 'duration_mins' | 'max_quantity'>; quantity: number }[];
}

/** Net price + duration of one cart line before pricing_modifiers, promo and VAT. */
export function linePrice({ basePence, baseDurationMins, variant, addOns = [] }: LineSelection) {
  let pence = variant?.price_pence ?? basePence;
  let durationMins = variant?.duration_mins ?? baseDurationMins;
  for (const { addOn, quantity } of addOns) {
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > addOn.max_quantity) {
      throw new RangeError(`add-on quantity ${quantity} outside 0..${addOn.max_quantity}`);
    }
    pence += addOn.price_pence * quantity;
    durationMins += addOn.duration_mins * quantity;
  }
  return { pence, durationMins };
}

/** What the client sends per SKU: IDs and quantities only, never pence. */
export interface SkuSelection {
  variantId?: string | null;
  addOns?: { addOnId: string; quantity: number }[];
}

/** booking_items.addons element: a receipt that survives catalogue edits. */
export interface AddOnReceipt {
  addon_id: string;
  name: string;
  price_pence: number;
  duration_mins: number;
  quantity: number;
}

/**
 * Prices one SKU line from DB rows. Throws the booking-service error codes when the
 * client names a variant/add-on that is missing, inactive or belongs to another SKU.
 */
export function resolveSelection(
  base: { skuId: string; pricePence: number; durationMins: number },
  selection: SkuSelection | undefined,
  variants: SkuVariant[],
  addOns: SkuAddOn[],
) {
  let variant: SkuVariant | undefined;
  if (selection?.variantId) {
    variant = variants.find((v) => v.id === selection.variantId);
    if (!variant || variant.sku_id !== base.skuId || !variant.is_active) throw new Error('variant_not_found');
  }
  const picked = (selection?.addOns ?? []).filter((a) => a.quantity !== 0);
  if (new Set(picked.map((a) => a.addOnId)).size !== picked.length) throw new Error('addon_option_invalid');
  const rows = picked.map(({ addOnId, quantity }) => {
    const addOn = addOns.find((a) => a.id === addOnId);
    if (!addOn || addOn.sku_id !== base.skuId || !addOn.is_active) throw new Error('addon_option_not_found');
    return { addOn, quantity };
  });
  let line: { pence: number; durationMins: number };
  try {
    line = linePrice({ basePence: base.pricePence, baseDurationMins: base.durationMins, variant, addOns: rows });
  } catch {
    throw new Error('addon_option_invalid');
  }
  const receipt: AddOnReceipt[] = rows.map(({ addOn, quantity }) => ({
    addon_id: addOn.id,
    name: addOn.name,
    price_pence: addOn.price_pence,
    duration_mins: addOn.duration_mins,
    quantity,
  }));
  return { ...line, variant: variant ?? null, receipt };
}

/** "Deep clean (Large home) + Fridge ×2": a booking_items row as one readable line. */
export function bookingItemLabel(item: { name: string; addons?: unknown }): string {
  const addOns = Array.isArray(item.addons) ? (item.addons as Partial<AddOnReceipt>[]) : [];
  return [item.name, ...addOns.map((a) => `${a.name}${(a.quantity ?? 1) > 1 ? ` ×${a.quantity}` : ''}`)].join(' + ');
}
