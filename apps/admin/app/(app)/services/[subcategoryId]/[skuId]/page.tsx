import Link from 'next/link';
import { revalidatePath } from 'next/cache';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeft, Plus } from 'lucide-react';
import { Button, Input } from '@urban-assist/ui';
import { z } from 'zod';

import { requireAdminPermission } from '../../../../../lib/admin-auth';
import {
  OPTION_KINDS,
  reorderCatalog,
  saveCatalogRow,
  setCatalogActive,
  type OptionKind,
} from '../../../../../lib/admin-catalog';
import { addonInputFromFormData, variantInputFromFormData } from '../../../../../lib/admin-catalog-forms';
import { PageHeader, StatusChip } from '@/components/bento';

export const dynamic = 'force-dynamic';

// SKU options (catalogue L4, 20261030120000). Variants replace the SKU price and the
// customer picks exactly one ("Standard" = the SKU itself is always offered); extras
// stack 0..max_quantity. Same audited save/toggle/reorder path as every catalogue row,
// so each write also flushes the customer catalogue cache. Never deletes: a booked
// variant is referenced by booking_items, so retiring one means deactivating it.

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function failure(path: string, error: string): never {
  redirect(`${path}?error=${encodeURIComponent(error)}`);
}

// Routing fields every action posts. The option fields themselves are validated by
// VariantInput / AddonInput inside saveCatalogRow.
const OptionContext = z.object({
  kind: z.enum(OPTION_KINDS),
  subcategory_id: z.string().uuid(),
  sku_id: z.string().uuid(),
  id: z.string().uuid().optional(),
  ids: z.array(z.string().uuid()).max(100),
});

function optionContext(formData: FormData): z.infer<typeof OptionContext> & { path: string } {
  const raw = {
    kind: formData.get('kind'),
    subcategory_id: formData.get('subcategory_id'),
    sku_id: formData.get('sku_id'),
    id: formData.get('id') || undefined,
    ids: formData.getAll('ids').map(String),
  };
  const path = `/services/${encodeURIComponent(String(raw.subcategory_id ?? ''))}/${encodeURIComponent(String(raw.sku_id ?? ''))}`;
  const parsed = OptionContext.safeParse(raw);
  if (!parsed.success) failure(path, 'Option details are incomplete.');
  return { ...parsed.data, path };
}

async function saveOption(formData: FormData) {
  'use server';
  const { db, user } = await requireAdminPermission('can_manage_bookings');
  const { kind, path, id: rowId } = optionContext(formData);
  const id = rowId ?? null;
  const input = kind === 'variant' ? variantInputFromFormData(formData) : addonInputFromFormData(formData);
  const result = await saveCatalogRow(db, user, kind, id, input);
  if (!result.ok) failure(path, result.error);
  revalidatePath(path);
  redirect(`${path}?saved=${kind}`);
}

async function toggleOption(formData: FormData) {
  'use server';
  const { db, user } = await requireAdminPermission('can_manage_bookings');
  const { kind, path, id } = optionContext(formData);
  if (!id) failure(path, 'Option id is required.');
  const result = await setCatalogActive(db, user, kind, id, formData.get('active') === '1');
  if (!result.ok) failure(path, result.error);
  revalidatePath(path);
  redirect(`${path}?saved=${kind}`);
}

async function reorderOptions(formData: FormData) {
  'use server';
  const { db, user } = await requireAdminPermission('can_manage_bookings');
  const { kind, path, ids } = optionContext(formData);
  if (ids.length === 0) failure(path, 'Nothing to reorder.');
  const result = await reorderCatalog(db, user, kind, ids);
  if (!result.ok) failure(path, result.error);
  revalidatePath(path);
  redirect(`${path}?saved=reorder`);
}

function moveIds(ids: string[], index: number, offset: -1 | 1): string[] {
  const target = index + offset;
  if (target < 0 || target >= ids.length) return ids;
  const next = [...ids];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

type OptionRow = {
  id: string;
  name: string;
  slug: string;
  price_pence: number;
  duration_mins: number;
  max_quantity?: number;
  is_active: boolean;
  sort_order: number;
};

function Hidden({ kind, subcategoryId, skuId }: { kind: OptionKind; subcategoryId: string; skuId: string }) {
  return (
    <>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="subcategory_id" value={subcategoryId} />
      <input type="hidden" name="sku_id" value={skuId} />
    </>
  );
}

function OptionFields({ kind, row }: { kind: OptionKind; row?: OptionRow }) {
  return (
    <div className={`grid gap-3 ${kind === 'addon' ? 'sm:grid-cols-6' : 'sm:grid-cols-5'}`}>
      <label className="text-xs text-muted sm:col-span-2">
        Name
        <Input
          name="name"
          required
          defaultValue={row?.name}
          placeholder={kind === 'variant' ? 'e.g. Double oven' : 'e.g. Hob clean'}
          className="mt-1"
        />
      </label>
      <label className="text-xs text-muted">
        Price £
        <Input
          name="price"
          type="number"
          required
          min="0.01"
          step="0.01"
          defaultValue={row ? (row.price_pence / 100).toFixed(2) : ''}
          className="mt-1"
        />
      </label>
      <label className="text-xs text-muted">
        {kind === 'variant' ? 'Mins' : 'Extra mins'}
        <Input
          name="duration"
          type="number"
          required={kind === 'variant'}
          min={kind === 'variant' ? '1' : '0'}
          defaultValue={row?.duration_mins ?? ''}
          className="mt-1"
        />
      </label>
      {kind === 'addon' ? (
        <label className="text-xs text-muted">
          Max qty
          <Input
            name="max_quantity"
            type="number"
            required
            min="1"
            max="20"
            defaultValue={row?.max_quantity ?? 1}
            className="mt-1"
          />
        </label>
      ) : null}
      <label className="text-xs text-muted">
        Slug
        <Input
          name="slug"
          defaultValue={row?.slug}
          placeholder={row ? undefined : 'auto'}
          className="mt-1 font-mono text-sm"
        />
      </label>
    </div>
  );
}

function OptionSection({
  kind,
  title,
  help,
  rows,
  subcategoryId,
  skuId,
}: {
  kind: OptionKind;
  title: string;
  help: string;
  rows: OptionRow[];
  subcategoryId: string;
  skuId: string;
}) {
  const ids = rows.map((r) => r.id);
  const noun = kind === 'variant' ? 'variant' : 'extra';
  return (
    <section className="mb-8">
      <h2 className="font-display text-base font-bold text-ink">{title}</h2>
      <p className="mb-3 text-xs text-muted">{help}</p>
      <div className="flex flex-col gap-3">
        {rows.length === 0 ? (
          <p className="rounded-xl border border-dashed border-hairline px-4 py-3 text-sm text-muted">
            No {noun}s yet.
          </p>
        ) : null}
        {rows.map((row, index) => (
          <div
            key={row.id}
            className={`rounded-2xl border border-hairline bg-white p-4 shadow-card ${row.is_active ? '' : 'opacity-60'}`}
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <StatusChip tone={row.is_active ? 'success' : 'pending'}>
                {row.is_active ? 'Live' : 'Inactive'}
              </StatusChip>
              <div className="flex flex-wrap items-center gap-1">
                {[
                  { show: index > 0, ids: moveIds(ids, index, -1), label: `Move ${row.name} up`, glyph: '↑' },
                  { show: index < rows.length - 1, ids: moveIds(ids, index, 1), label: `Move ${row.name} down`, glyph: '↓' },
                ]
                  .filter((m) => m.show)
                  .map((m) => (
                    <form key={m.glyph} action={reorderOptions}>
                      <Hidden kind={kind} subcategoryId={subcategoryId} skuId={skuId} />
                      {m.ids.map((id) => (
                        <input key={id} type="hidden" name="ids" value={id} />
                      ))}
                      <Button type="submit" variant="ghost" size="sm" aria-label={m.label} className="px-2">
                        {m.glyph}
                      </Button>
                    </form>
                  ))}
                <form action={toggleOption}>
                  <Hidden kind={kind} subcategoryId={subcategoryId} skuId={skuId} />
                  <input type="hidden" name="id" value={row.id} />
                  <input type="hidden" name="active" value={row.is_active ? '0' : '1'} />
                  <Button type="submit" variant={row.is_active ? 'outline' : 'primary'} size="sm">
                    {row.is_active ? 'Deactivate' : 'Activate'}
                  </Button>
                </form>
              </div>
            </div>
            <form action={saveOption}>
              <Hidden kind={kind} subcategoryId={subcategoryId} skuId={skuId} />
              <input type="hidden" name="id" value={row.id} />
              <input type="hidden" name="sort_order" value={row.sort_order} />
              <OptionFields kind={kind} row={row} />
              <div className="mt-3 flex justify-end">
                <Button type="submit" variant="outline" size="sm" className="font-semibold">
                  Save {noun}
                </Button>
              </div>
            </form>
          </div>
        ))}
        <form action={saveOption} className="rounded-2xl border border-hairline bg-surface-sunk/40 p-4">
          <Hidden kind={kind} subcategoryId={subcategoryId} skuId={skuId} />
          <input type="hidden" name="sort_order" value={rows.length + 1} />
          <OptionFields kind={kind} />
          <Button type="submit" size="sm" className="mt-3 w-fit font-semibold">
            <Plus className="h-3.5 w-3.5" /> Add {noun}
          </Button>
        </form>
      </div>
    </section>
  );
}

export default async function SkuOptionsPage(props: {
  params: Promise<{ subcategoryId: string; skuId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await props.params;
  const searchParams = await props.searchParams;
  const { db } = await requireAdminPermission('can_manage_bookings');

  const { data: sku } = await (db as any)
    .from('service_skus')
    .select('id, name, slug, min_price_pence, duration_mins, subcategory_id, subcategory:service_subcategories(id, name)')
    .eq('id', params.skuId)
    .eq('subcategory_id', params.subcategoryId)
    .maybeSingle();
  if (!sku) notFound();

  const [{ data: variants, error: vErr }, { data: addOns, error: aErr }] = await Promise.all([
    (db as any)
      .from('service_sku_variants')
      .select('id, name, slug, price_pence, duration_mins, is_active, sort_order')
      .eq('sku_id', sku.id)
      .order('sort_order')
      .order('name'),
    (db as any)
      .from('service_sku_addons')
      .select('id, name, slug, price_pence, duration_mins, max_quantity, is_active, sort_order')
      .eq('sku_id', sku.id)
      .order('sort_order')
      .order('name'),
  ]);
  // Swallowed errors read as "no options" (admin audit 2026-09-18); say so instead.
  const loadError = vErr?.message ?? aErr?.message;

  const subcategory = Array.isArray(sku.subcategory) ? sku.subcategory[0] : sku.subcategory;
  const error = firstParam(searchParams.error);
  const saved = firstParam(searchParams.saved);
  const base = `£${((sku.min_price_pence ?? 0) / 100).toFixed(2)} · ${sku.duration_mins ?? 60} min`;

  return (
    <div className="max-w-4xl">
      <Link
        href={`/services/${encodeURIComponent(params.subcategoryId)}`}
        className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" /> {subcategory?.name ?? 'Services'}
      </Link>

      <PageHeader title={`${sku.name} options`} subtitle={`Standard ${base} · ${sku.slug}`} />

      {loadError ? (
        <p role="alert" className="mb-5 rounded-xl border border-danger/30 bg-danger/5 px-4 py-3 text-sm font-semibold text-danger">
          Could not load options: {loadError}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="mb-5 rounded-xl border border-danger/30 bg-danger/5 px-4 py-3 text-sm font-semibold text-danger">
          Could not save: {error}
        </p>
      ) : null}
      {saved ? (
        <p role="status" className="mb-5 rounded-xl border border-hairline bg-white px-4 py-3 text-sm text-ink">
          {saved === 'reorder' ? 'Order saved.' : saved === 'variant' ? 'Variant saved.' : 'Extra saved.'}
        </p>
      ) : null}

      <OptionSection
        kind="variant"
        title="Variants"
        help={`Customers pick one. "Standard" (${base}) is always offered; a variant replaces that price and duration.`}
        rows={variants ?? []}
        subcategoryId={params.subcategoryId}
        skuId={sku.id}
      />
      <OptionSection
        kind="addon"
        title="Extras"
        help="Optional add-ons stacked on whichever option is picked, up to the max quantity each."
        rows={addOns ?? []}
        subcategoryId={params.subcategoryId}
        skuId={sku.id}
      />
    </div>
  );
}
