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
