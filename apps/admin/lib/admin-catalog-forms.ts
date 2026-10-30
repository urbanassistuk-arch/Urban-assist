import type {
  AddonCatalogInput,
  CategoryCatalogInput,
  SkuCatalogInput,
  SubcategoryCatalogInput,
  VariantCatalogInput,
} from './admin-catalog';
import { linesToList } from './admin-service-sku-copy';

export type CategoryFormInput = CategoryCatalogInput;
export type SubcategoryFormInput = SubcategoryCatalogInput;
export type SkuFormInput = SkuCatalogInput;
export type VariantFormInput = VariantCatalogInput;
export type AddonFormInput = AddonCatalogInput;

function text(formData: FormData, name: string): string {
  return String(formData.get(name) ?? '').trim();
}

function optionalSlug(formData: FormData): string | undefined {
  const value = text(formData, 'slug');
  return value || undefined;
}

function optionalPence(formData: FormData, name: string): number | undefined {
  const value = text(formData, name);
  if (!value) return undefined;
  return Math.round(Number(value) * 100);
}

function optionalNumber(formData: FormData, name: string): number | undefined {
  const value = text(formData, name);
  if (!value) return undefined;
  return Number(value);
}

function checked(formData: FormData, name: string): boolean | undefined {
  const values = formData.getAll(name).map(String);
  return values.length > 0
    ? values.some((value) => ['on', 'true', '1'].includes(value))
    : undefined;
}

export function categoryInputFromFormData(formData: FormData): CategoryFormInput {
  return {
    name: text(formData, 'name'),
    slug: optionalSlug(formData),
    description: text(formData, 'description'),
    // Null, never '': customer catalog does s.icon ?? c.icon, so '' would hide the category icon.
    icon: text(formData, 'icon') || null,
    color: text(formData, 'color') || undefined,
    min_price_pence: optionalPence(formData, 'min'),
    max_price_pence: optionalPence(formData, 'max'),
    sort_order: optionalNumber(formData, 'sort_order'),
    is_customer_visible: checked(formData, 'is_customer_visible'),
  };
}

export function subcategoryInputFromFormData(formData: FormData): SubcategoryFormInput {
  return {
    category_id: text(formData, 'category_id'),
    name: text(formData, 'name'),
    slug: optionalSlug(formData),
    description: text(formData, 'description'),
    // Null, never '': customer catalog does s.icon ?? c.icon, so '' would hide the category icon.
    icon: text(formData, 'icon') || null,
    sort_order: optionalNumber(formData, 'sort_order'),
  };
}

export function skuInputFromFormData(formData: FormData): SkuFormInput {
  const duration = text(formData, 'duration');
  return {
    subcategory_id: text(formData, 'subcategory_id'),
    name: text(formData, 'name'),
    slug: optionalSlug(formData),
    description: text(formData, 'description'),
    min_price_pence: optionalPence(formData, 'min') ?? 0,
    max_price_pence: optionalPence(formData, 'max') ?? 0,
    duration_mins: duration ? Number(duration) : null,
    is_popular: checked(formData, 'is_popular'),
    sort_order: optionalNumber(formData, 'sort_order'),
    inclusions: linesToList(text(formData, 'inclusions')),
    exclusions: linesToList(text(formData, 'exclusions')),
  };
}

// Blank required numbers become NaN, not 0, so the zod schema rejects them by name
// instead of silently saving a £0 option or a zero-minute variant.
function requiredPence(formData: FormData, name: string): number {
  const value = text(formData, name);
  return value ? Math.round(Number(value) * 100) : Number.NaN;
}

function requiredNumber(formData: FormData, name: string): number {
  const value = text(formData, name);
  return value ? Number(value) : Number.NaN;
}

export function variantInputFromFormData(formData: FormData): VariantFormInput {
  return {
    sku_id: text(formData, 'sku_id'),
    name: text(formData, 'name'),
    slug: optionalSlug(formData),
    price_pence: requiredPence(formData, 'price'),
    duration_mins: requiredNumber(formData, 'duration'),
    sort_order: optionalNumber(formData, 'sort_order'),
  };
}

export function addonInputFromFormData(formData: FormData): AddonFormInput {
  return {
    sku_id: text(formData, 'sku_id'),
    name: text(formData, 'name'),
    slug: optionalSlug(formData),
    price_pence: requiredPence(formData, 'price'),
    // Extras may add no time (e.g. a product upgrade); blank = 0.
    duration_mins: optionalNumber(formData, 'duration') ?? 0,
    max_quantity: requiredNumber(formData, 'max_quantity'),
    sort_order: optionalNumber(formData, 'sort_order'),
  };
}

export const formDataToCategoryInput = categoryInputFromFormData;
export const formDataToSubcategoryInput = subcategoryInputFromFormData;
export const formDataToSkuInput = skuInputFromFormData;
