import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import { createAnonServer } from '@urban-assist/db/server';
import {
  SERVICE_CATEGORIES,
  type Category,
  type Subcategory,
  type ServiceItem,
} from './services-data';

export type { Category, Subcategory, ServiceItem };

/** Fallback category tint when the DB row has no colour. 6-digit hex is
    REQUIRED (not a token): consumers append hex-alpha suffixes
    (`${color}14`), which break on rgb()/var() values. */
export const DEFAULT_CATEGORY_COLOR = '#004E72';

// Catalog is public and changes rarely: served from the Next data cache with a
// 5-minute TTL (anon client — unstable_cache forbids cookies()), plus cache()
// so getServiceBySlug → getSubcategoryBySlug → getCategoryBySlug share one
// call per request.
const fetchCatalogTree = unstable_cache(async (): Promise<Category[]> => {
  try {
    const db = createAnonServer({ timeoutMs: 3000 });
    // is_customer_visible=false is provider-side only (chef-on-demand). RLS
    // cannot filter columns and `categories public read` is using(true), so
    // this query is the gate: the tree feeds the grid, /browse, the sitemap
    // walk and the provider profile "services offered" list (which intersects
    // provider services with getAllServices()). A row left in here leaks into
    // all four. Customers reach chef via the bespoke /services/chef-on-demand.
    const [categoriesRes, { data: subcategories }, { data: skus }, { data: variants }, { data: addOns }] = await Promise.all([
      db
        .from('service_categories')
        .select('id, slug, name, description, icon, min_price_pence, max_price_pence, sort_order, color, image_url')
        .eq('is_customer_visible', true)
        .order('sort_order'),
      db
        .from('service_subcategories')
        .select('id, category_id, slug, name, description, icon, sort_order, is_active, image_url')
        .order('sort_order'),
      db
        .from('service_skus')
        .select('id, subcategory_id, slug, name, description, min_price_pence, max_price_pence, duration_mins, is_popular, inclusions, exclusions, image_url')
        .eq('is_active', true)
        .order('sort_order'),
      // Catalogue L4 (20261030120000). A query error just means no options shown.
      db.from('service_sku_variants').select('id, sku_id, name, price_pence, duration_mins').eq('is_active', true).order('sort_order'),
      db.from('service_sku_addons').select('id, sku_id, name, price_pence, duration_mins, max_quantity').eq('is_active', true).order('sort_order'),
    ]);

    // Deploy-order guard. Ship the app ahead of 20260922205310 and the filter
    // above names a column that does not exist: PostgREST answers 42703,
    // categories comes back null, and the fallback below silently swaps the
    // ENTIRE customer catalogue to the static taxonomy with nothing logged.
    // The fallback is safe in itself (chef is deliberately absent from
    // services-data.ts), so this stays a fallback rather than a throw - but
    // silent is how a stale catalogue ships for a week before anyone notices.
    if (categoriesRes.error) {
      console.error(
        `catalog: service_categories query failed (${categoriesRes.error.code}), serving the static taxonomy:`,
        categoriesRes.error.message,
      );
    }

    const categories = categoriesRes.data;

    if (!categories || categories.length === 0) {
      return SERVICE_CATEGORIES;
    }

    const subsByCatId = new Map<string, any[]>();
    for (const sub of subcategories ?? []) {
      const list = subsByCatId.get(sub.category_id) ?? [];
      list.push(sub);
      subsByCatId.set(sub.category_id, list);
    }

    const bySku = <T extends { sku_id: string }>(rows: T[] | null) => {
      const m = new Map<string, T[]>();
      for (const r of rows ?? []) m.set(r.sku_id, [...(m.get(r.sku_id) ?? []), r]);
      return m;
    };
    const variantsBySku = bySku(variants);
    const addOnsBySku = bySku(addOns);

    const skusBySubcatId = new Map<string, any[]>();
    for (const sku of skus ?? []) {
      const list = skusBySubcatId.get(sku.subcategory_id) ?? [];
      list.push(sku);
      skusBySubcatId.set(sku.subcategory_id, list);
    }

    return categories.map((c: any) => {
      // is_active landed with 20261012160000 (PR5): filtered here rather than in
      // the query so an app deployed ahead of the migration still gets a tree
      // (a `.eq` on a missing column would 42703 → empty categories).
      const dbSubs = (subsByCatId.get(c.id) ?? []).filter((s: any) => s.is_active !== false);
      const mappedSubs: Subcategory[] = dbSubs.map((s: any) => {
        const dbSkus = skusBySubcatId.get(s.id) ?? [];
        const mappedSkus: ServiceItem[] = dbSkus.map((k: any) => ({
          id: k.id,
          slug: k.slug,
          name: k.name,
          description: k.description ?? '',
          minPricePence: k.min_price_pence ?? c.min_price_pence ?? 0,
          maxPricePence: k.max_price_pence ?? c.max_price_pence ?? 0,
          durationMins: k.duration_mins ?? 60,
          isPopular: Boolean(k.is_popular),
          inclusions: Array.isArray(k.inclusions) ? k.inclusions.filter(Boolean) : [],
          exclusions: Array.isArray(k.exclusions) ? k.exclusions.filter(Boolean) : [],
          imageUrl: k.image_url ?? undefined,
          variants: (variantsBySku.get(k.id) ?? []).map((v) => ({ id: v.id, name: v.name, pricePence: v.price_pence, durationMins: v.duration_mins })),
          addOns: (addOnsBySku.get(k.id) ?? []).map((a) => ({ id: a.id, name: a.name, pricePence: a.price_pence, durationMins: a.duration_mins, maxQuantity: a.max_quantity })),
        }));

        return {
          id: s.id,
          slug: s.slug,
          name: s.name,
          description: s.description ?? '',
          icon: s.icon ?? c.icon ?? 'sparkles',
          sortOrder: s.sort_order ?? 0,
          services: mappedSkus,
          imageUrl: s.image_url ?? undefined,
        };
      });

      return {
        id: c.id,
        slug: c.slug,
        name: c.name,
        description: c.description ?? '',
        icon: c.icon ?? 'wrench',
        minPricePence: c.min_price_pence ?? 0,
        maxPricePence: c.max_price_pence ?? 0,
        sortOrder: c.sort_order ?? 0,
        color: c.color ?? DEFAULT_CATEGORY_COLOR,
        subcategories: mappedSubs,
        imageUrl: c.image_url ?? undefined,
      };
    });
  } catch (err) {
    console.error('Failed to fetch catalog tree from DB, falling back to static taxonomy:', err);
    return SERVICE_CATEGORIES;
  }
  // Tagged so the admin app can flush it on a catalogue write via /api/revalidate (PR3).
}, ['catalog-tree'], { revalidate: 300, tags: ['catalog-tree'] });

export const getCatalogTree = cache(fetchCatalogTree);

export async function getCategoryBySlug(slug: string): Promise<Category | undefined> {
  const tree = await getCatalogTree();
  return tree.find((c) => c.slug === slug);
}

export async function getSubcategoryBySlug(
  categorySlug: string,
  subcategorySlug: string,
): Promise<Subcategory | undefined> {
  const category = await getCategoryBySlug(categorySlug);
  return category?.subcategories.find((s) => s.slug === subcategorySlug);
}

export async function getServiceBySlug(
  categorySlug: string,
  subcategorySlug: string,
  serviceSlug: string,
): Promise<ServiceItem | undefined> {
  const subcategory = await getSubcategoryBySlug(categorySlug, subcategorySlug);
  return subcategory?.services.find((k) => k.slug === serviceSlug);
}

/** A bookable service with the slugs needed to link to its detail page. */
export type FlatService = ServiceItem & {
  categorySlug: string;
  categoryName: string;
  categoryId: string;
  subcategorySlug: string;
  subcategoryName: string;
};

/**
 * Every bookable SKU, flattened, from the DB-backed tree.
 *
 * `getAllServicesFlat` in services-data.ts flattens the *static* constant and
 * is the right thing for the client-side search box; this is the server-side
 * twin so /browse lists what the catalogue actually holds. Shares the same
 * cached tree as the category pages, so listing services costs no extra query.
 */
export async function getAllServices(): Promise<FlatService[]> {
  const tree = await getCatalogTree();
  return tree.flatMap((category) =>
    category.subcategories.flatMap((subcategory) =>
      subcategory.services.map((service) => ({
        ...service,
        categorySlug: category.slug,
        categoryName: category.name,
        categoryId: category.id,
        subcategorySlug: subcategory.slug,
        subcategoryName: subcategory.name,
      })),
    ),
  );
}
