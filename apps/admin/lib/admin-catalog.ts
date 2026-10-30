// Build-time guard: writes through the service role and calls the customer revalidate secret.
import 'server-only';
import { z } from 'zod';
import { logAdminAction } from './admin-audit';
import { revalidateCustomer } from './customer-revalidate';

// Catalogue writes (PR5, module 2). The DB is the source of truth; every
// write here is audited and flushes the customer catalogue cache. The admin
// pages (PR6) call these from server actions; no SQL RPC layer — the service
// role already bypasses RLS and logAdminAction is the project's audit path.

// CATALOG_KINDS are the kinds with art (the media route validates against it).
// SKU options (catalogue L4, 20261030120000) share save/toggle/reorder but have
// no image column, so they stay out of that list.
export const CATALOG_KINDS = ['category', 'subcategory', 'sku'] as const;
export type CatalogKind = (typeof CATALOG_KINDS)[number];
export const OPTION_KINDS = ['variant', 'addon'] as const;
export type OptionKind = (typeof OPTION_KINDS)[number];
type RowKind = CatalogKind | OptionKind;

export const CATALOG_TABLE: Record<RowKind, string> = {
  category: 'service_categories',
  subcategory: 'service_subcategories',
  sku: 'service_skus',
  variant: 'service_sku_variants',
  addon: 'service_sku_addons',
};

export const slugify = (s: string) =>
  s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const Slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'lowercase letters, digits and hyphens');
const Hex6 = z.string().regex(/^#[0-9a-fA-F]{6}$/, '6-digit hex (consumers append alpha suffixes)');
const Pence = z.coerce.number().int().min(0).max(10_000_000);

export const CategoryInput = z
  .object({
    name: z.string().trim().min(1).max(120),
    slug: Slug.optional(),
    description: z.string().trim().max(2000).optional(),
    icon: z.string().trim().max(40).nullable().optional(),
    color: Hex6.optional(),
    min_price_pence: Pence.optional(),
    max_price_pence: Pence.optional(),
    sort_order: z.coerce.number().int().min(0).max(10_000).optional(),
    is_customer_visible: z.boolean().optional(),
  })
  .refine(
    (v) => v.min_price_pence == null || v.max_price_pence == null || v.max_price_pence >= v.min_price_pence,
    { message: 'max price must be at least the min price', path: ['max_price_pence'] },
  );

export const SubcategoryInput = z.object({
  category_id: z.string().uuid(),
  name: z.string().trim().min(1).max(120),
  slug: Slug.optional(),
  description: z.string().trim().max(2000).optional(),
  icon: z.string().trim().max(40).nullable().optional(),
  sort_order: z.coerce.number().int().min(0).max(10_000).optional(),
});

export const SkuInput = z
  .object({
    subcategory_id: z.string().uuid(),
    name: z.string().trim().min(1).max(200),
    slug: Slug.optional(),
    description: z.string().trim().max(10_000).optional(),
    // Live SKUs are all priced; £0 only ever came from a blank admin form.
    min_price_pence: Pence.min(1, 'price must be above £0'),
    max_price_pence: Pence.min(1, 'price must be above £0'),
    // 0/negative made a booking's tstzrange empty and switched off the
    // double-booking guard (see services/[subcategoryId]/page.tsx); null = unset.
    duration_mins: z.coerce.number().int().min(1).max(1440).nullable().optional(),
    is_popular: z.boolean().optional(),
    sort_order: z.coerce.number().int().min(0).max(10_000).optional(),
    inclusions: z.array(z.string().trim().min(1).max(300)).max(50).optional(),
    exclusions: z.array(z.string().trim().min(1).max(300)).max(50).optional(),
  })
  .refine((v) => v.max_price_pence >= v.min_price_pence, {
    message: 'max price must be at least the min price',
    path: ['max_price_pence'],
  });

// A variant replaces the SKU price (pick one); an add-on stacks 0..max_quantity times.
// Bounds mirror the table CHECKs so a bad form fails here with a readable message.
export const VariantInput = z.object({
  sku_id: z.string().uuid(),
  name: z.string().trim().min(1).max(120),
  slug: Slug.optional(),
  price_pence: Pence.min(1, 'price must be above £0'),
  duration_mins: z.coerce.number().int().min(1).max(1440),
  sort_order: z.coerce.number().int().min(0).max(10_000).optional(),
});

export const AddonInput = z.object({
  sku_id: z.string().uuid(),
  name: z.string().trim().min(1).max(120),
  slug: Slug.optional(),
  price_pence: Pence.min(1, 'price must be above £0'),
  duration_mins: z.coerce.number().int().min(0).max(1440),
  max_quantity: z.coerce.number().int().min(1).max(20),
  sort_order: z.coerce.number().int().min(0).max(10_000).optional(),
});

export type CategoryCatalogInput = z.infer<typeof CategoryInput>;
export type SubcategoryCatalogInput = z.infer<typeof SubcategoryInput>;
export type SkuCatalogInput = z.infer<typeof SkuInput>;
export type VariantCatalogInput = z.infer<typeof VariantInput>;
export type AddonCatalogInput = z.infer<typeof AddonInput>;

type Db = any;
type Actor = { id: string };

const INPUT: Record<RowKind, z.ZodTypeAny> = {
  category: CategoryInput,
  subcategory: SubcategoryInput,
  sku: SkuInput,
  variant: VariantInput,
  addon: AddonInput,
};

const CACHE_TAGS = ['catalog-tree', 'homepage-data'] as const;

/** Insert (id null) or update one catalogue row. Slug defaults to slugify(name) on insert. */
export async function saveCatalogRow(
  db: Db,
  actor: Actor,
  kind: RowKind,
  id: string | null,
  raw: unknown,
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const parsed = INPUT[kind].safeParse(raw);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'invalid' };
  const row: Record<string, unknown> = { ...(parsed.data as Record<string, unknown>) };
  if (!id && !row.slug) row.slug = slugify(String(row.name));
  for (const k of Object.keys(row)) if (row[k] === undefined) delete row[k];

  const table = CATALOG_TABLE[kind];
  const query = id
    ? db.from(table).update(row).eq('id', id).select('id').single()
    : db.from(table).insert(row).select('id').single();
  const { data, error } = await query;
  if (error) {
    // 23505 = unique (category_id|subcategory_id|sku_id, slug) or categories.slug.
    if (error.code === '23505') return { ok: false, error: 'That slug is already used here.' };
    return { ok: false, error: error.message };
  }
  const rowId = data.id as string;
  await logAdminAction(db, actor, {
    action: `${kind.toUpperCase()}_${id ? 'UPDATE' : 'CREATE'}`,
    entityType: `service_${kind}`,
    entityId: rowId,
    context: row,
  });
  void revalidateCustomer([...CACHE_TAGS]);
  return { ok: true, id: rowId };
}

/** Categories toggle customer visibility; subcategories and SKUs toggle is_active. Never deletes. */
export async function setCatalogActive(
  db: Db,
  actor: Actor,
  kind: RowKind,
  id: string,
  active: boolean,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const column = kind === 'category' ? 'is_customer_visible' : 'is_active';
  const { error } = await db.from(CATALOG_TABLE[kind]).update({ [column]: active }).eq('id', id);
  if (error) return { ok: false, error: error.message };
  await logAdminAction(db, actor, {
    action: `${kind.toUpperCase()}_${active ? 'ACTIVATE' : 'DEACTIVATE'}`,
    entityType: `service_${kind}`,
    entityId: id,
    context: { [column]: active },
  });
  void revalidateCustomer([...CACHE_TAGS]);
  return { ok: true };
}

/** Pure: the (id, sort_order) pairs a reorder writes, in the order given. */
export function reorderUpdates(ids: string[]): { id: string; sort_order: number }[] {
  return Array.from(new Set(ids)).map((id, index) => ({ id, sort_order: index + 1 }));
}

export async function reorderCatalog(
  db: Db,
  actor: Actor,
  kind: RowKind,
  ids: string[],
): Promise<{ ok: true } | { ok: false; error: string }> {
  const updates = reorderUpdates(ids);
  // ponytail: one UPDATE per row (≤ a few dozen siblings); a VALUES join if a
  // category ever grows hundreds of subcategories.
  for (const u of updates) {
    const { error } = await db.from(CATALOG_TABLE[kind]).update({ sort_order: u.sort_order }).eq('id', u.id);
    if (error) return { ok: false, error: error.message };
  }
  await logAdminAction(db, actor, {
    action: 'CATALOG_REORDER',
    entityType: `service_${kind}`,
    context: { ids: updates.map((u) => u.id) },
  });
  void revalidateCustomer([...CACHE_TAGS]);
  return { ok: true };
}

// ── Media ───────────────────────────────────────────────────────────────────

export const MEDIA_BUCKET = 'service-media';
export const MEDIA_MAX_BYTES = 2 * 1024 * 1024;
export type ImageMime = 'image/webp' | 'image/png' | 'image/jpeg';
const EXT: Record<ImageMime, string> = { 'image/webp': 'webp', 'image/png': 'png', 'image/jpeg': 'jpg' };

/** Pure: the real image type from the first bytes, or null. The declared Content-Type is not trusted. */
export function sniffImageType(bytes: Uint8Array): ImageMime | null {
  if (bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46
    && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return 'image/webp';
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  return null;
}

export async function uploadServiceMedia(
  db: Db,
  actor: Actor,
  kind: CatalogKind,
  id: string,
  bytes: Uint8Array,
): Promise<{ ok: true; url: string } | { ok: false; error: string; status: number }> {
  if (bytes.byteLength === 0) return { ok: false, error: 'empty_file', status: 400 };
  if (bytes.byteLength > MEDIA_MAX_BYTES) return { ok: false, error: 'file_too_large', status: 413 };
  const mime = sniffImageType(bytes);
  if (!mime) return { ok: false, error: 'unsupported_image_type', status: 415 };

  const path = `${kind}/${id}/${Date.now()}.${EXT[mime]}`;
  const { error: upErr } = await db.storage
    .from(MEDIA_BUCKET)
    .upload(path, bytes, { contentType: mime, upsert: false, cacheControl: '31536000' });
  if (upErr) return { ok: false, error: upErr.message, status: 502 };
  const url = db.storage.from(MEDIA_BUCKET).getPublicUrl(path).data.publicUrl as string;

  const { error: rowErr } = await db.from(CATALOG_TABLE[kind]).update({ image_url: url }).eq('id', id);
  if (rowErr) return { ok: false, error: rowErr.message, status: 400 };

  await logAdminAction(db, actor, {
    action: 'SERVICE_MEDIA_UPLOAD',
    entityType: `service_${kind}`,
    entityId: id,
    context: { path, bytes: bytes.byteLength, mime },
  });
  void revalidateCustomer([...CACHE_TAGS]);
  return { ok: true, url };
}
