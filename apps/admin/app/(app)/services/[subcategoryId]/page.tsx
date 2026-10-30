import Link from 'next/link';
import { revalidatePath } from 'next/cache';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeft, Plus } from 'lucide-react';
import { Button, Input, Textarea, ServiceImage } from '@urban-assist/ui';

import { requireAdminPermission } from '../../../../lib/admin-auth';
import { SkuInput, reorderCatalog, saveCatalogRow, setCatalogActive } from '../../../../lib/admin-catalog';
import { skuInputFromFormData } from '../../../../lib/admin-catalog-forms';
import { CatalogImageUploader } from '@/components/catalog-image-uploader';
import { listToLines } from '../../../../lib/admin-service-sku-copy';
import { BentoTile, PageHeader, StatusChip } from '@/components/bento';

export const dynamic = 'force-dynamic';

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function failure(path: string, error: string): never {
  redirect(`${path}?error=${encodeURIComponent(error)}`);
}

async function createSku(formData: FormData) {
  'use server';
  const { db, user } = await requireAdminPermission('can_manage_bookings');
  const input = skuInputFromFormData(formData);
  const path = `/services/${encodeURIComponent(input.subcategory_id)}`;
  // Boundary check here as well as inside saveCatalogRow: the security lint
  // wants zod evidence in every FormData action.
  const parsed = SkuInput.safeParse(input);
  if (!parsed.success) failure(path, parsed.error.issues[0]?.message ?? 'invalid');
  const result = await saveCatalogRow(db, user, 'sku', null, parsed.data);
  if (!result.ok) failure(path, result.error);
  revalidatePath(path);
  redirect(`${path}?saved=sku`);
}

async function updateSku(formData: FormData) {
  'use server';
  const { db, user } = await requireAdminPermission('can_manage_bookings');
  const id = String(formData.get('id') ?? '');
  const input = skuInputFromFormData(formData);
  const path = `/services/${encodeURIComponent(input.subcategory_id)}`;
  if (!id) failure(path, 'SKU id is required.');
  const parsed = SkuInput.safeParse(input);
  if (!parsed.success) failure(path, parsed.error.issues[0]?.message ?? 'invalid');
  const result = await saveCatalogRow(db, user, 'sku', id, parsed.data);
  if (!result.ok) failure(path, result.error);
  revalidatePath(path);
  redirect(`${path}?saved=sku`);
}

async function toggleSku(formData: FormData) {
  'use server';
  const { db, user } = await requireAdminPermission('can_manage_bookings');
  const id = String(formData.get('id') ?? '');
  const subcategoryId = String(formData.get('subcategory_id') ?? '');
  const path = `/services/${encodeURIComponent(subcategoryId)}`;
  if (!id || !subcategoryId) failure(path, 'SKU details are incomplete.');
  const result = await setCatalogActive(db, user, 'sku', id, formData.get('active') === '1');
  if (!result.ok) failure(path, result.error);
  revalidatePath(path);
  redirect(`${path}?saved=sku`);
}

async function reorderSkus(formData: FormData) {
  'use server';
  const { db, user } = await requireAdminPermission('can_manage_bookings');
  const subcategoryId = String(formData.get('subcategory_id') ?? '');
  const path = `/services/${encodeURIComponent(subcategoryId)}`;
  const ids = formData.getAll('ids').map(String);
  if (!subcategoryId || ids.length === 0) failure(path, 'No SKUs to reorder.');
  const result = await reorderCatalog(db, user, 'sku', ids);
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

function MoneyInput({ name, label, value }: { name: string; label: string; value: number }) {
  return (
    <label className="text-xs text-muted">
      {label} £
      <Input
        name={name}
        type="number"
        required
        min="0.01"
        step="0.01"
        defaultValue={value ? (value / 100).toFixed(2) : ''}
        className="mt-1"
      />
    </label>
  );
}

function ReorderForm({
  subcategoryId,
  ids,
  label,
  name,
}: {
  subcategoryId: string;
  ids: string[];
  label: string;
  name: string;
}) {
  return (
    <form action={reorderSkus}>
      <input type="hidden" name="subcategory_id" value={subcategoryId} />
      {ids.map((id) => (
        <input key={id} type="hidden" name="ids" value={id} />
      ))}
      <Button type="submit" variant="ghost" size="sm" aria-label={label} className="px-2">
        {name}
      </Button>
    </form>
  );
}

export default async function SubcategoryDetailPage(props: {
  params: Promise<{ subcategoryId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await props.params;
  const searchParams = await props.searchParams;
  const { db } = await requireAdminPermission('can_manage_bookings');

  const { data: sub } = await (db as any)
    .from('service_subcategories')
    .select(
      'id, name, slug, description, icon, category_id, is_active, image_url, category:service_categories(id, name)',
    )
    .eq('id', params.subcategoryId)
    .maybeSingle();
  if (!sub) notFound();

  const category = Array.isArray(sub.category) ? sub.category[0] : sub.category;
  const categoryId = category?.id ?? sub.category_id;
  const [{ data: skuRows }, { count: gatingCount }] = await Promise.all([
    (db as any)
      .from('service_skus')
      .select(
        'id, name, slug, description, min_price_pence, max_price_pence, duration_mins, is_popular, is_active, sort_order, inclusions, exclusions, image_url, variants:service_sku_variants(count), addons:service_sku_addons(count)',
      )
      .eq('subcategory_id', params.subcategoryId)
      .order('sort_order')
      .order('name'),
    categoryId
      ? (db as any)
          .from('training_items')
          .select('id', { count: 'exact', head: true })
          .eq('category_id', categoryId)
          .eq('gates_category', true)
          .eq('is_active', true)
      : Promise.resolve({ count: 0 }),
  ]);

  const skus = skuRows ?? [];
  const trainingGated = (gatingCount ?? 0) > 0;
  const skuIds = skus.map((sku: any) => sku.id);
  const error = firstParam(searchParams.error);
  const saved = firstParam(searchParams.saved);
  const categoryLabel = category?.name ?? 'Category';

  return (
    <div className="max-w-4xl">
      <Link
        href="/services"
        className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" /> Catalog
      </Link>

      <PageHeader
        title={sub.name}
        subtitle={`${categoryLabel} · ${sub.slug} · ${skus.length} services`}
        action={
          trainingGated ? (
            <Link href={`/training?category=${encodeURIComponent(categoryId)}`}>
              <StatusChip tone="pending">Training gated · {gatingCount} modules</StatusChip>
            </Link>
          ) : (
            <StatusChip tone="success">No training gate</StatusChip>
          )
        }
      />

      {!sub.is_active ? (
        <div
          role="alert"
          className="mb-5 rounded-xl border border-danger/30 bg-danger/5 px-4 py-3 text-sm font-semibold text-danger"
        >
          Hidden from customers. Activate this subcategory from the catalogue page when it is ready
          to publish.
        </div>
      ) : null}
      {error ? (
        <p
          role="alert"
          className="mb-5 rounded-xl border border-danger/30 bg-danger/5 px-4 py-3 text-sm font-semibold text-danger"
        >
          Could not save: {error}
        </p>
      ) : null}
      {saved ? (
        <p
          role="status"
          className="mb-5 rounded-xl border border-hairline bg-white px-4 py-3 text-sm text-ink"
        >
          {saved === 'reorder' ? 'Service order saved.' : 'Service saved.'}
        </p>
      ) : null}

      <div className="mb-6 flex flex-col gap-4">
        {skus.map((sku: any, index: number) => {
          const movedUp = moveIds(skuIds, index, -1);
          const movedDown = moveIds(skuIds, index, 1);
          return (
            <div
              key={sku.id}
              className={`rounded-2xl border border-hairline bg-white p-4 shadow-card ${sku.is_active ? '' : 'opacity-60'}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="relative block h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-hairline bg-surface-sunk">
                    <ServiceImage slug={sku.slug ?? ''} imageUrl={sku.image_url} caption="" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">{sku.name}</p>
                    <p className="font-mono text-[11px] text-muted">{sku.slug}</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {index > 0 ? (
                    <ReorderForm
                      subcategoryId={params.subcategoryId}
                      ids={movedUp}
                      label={`Move ${sku.name} up`}
                      name="↑"
                    />
                  ) : null}
                  {index < skus.length - 1 ? (
                    <ReorderForm
                      subcategoryId={params.subcategoryId}
                      ids={movedDown}
                      label={`Move ${sku.name} down`}
                      name="↓"
                    />
                  ) : null}
                  <Link
                    href={`/services/${encodeURIComponent(params.subcategoryId)}/${encodeURIComponent(sku.id)}`}
                    className="inline-flex min-h-9 items-center rounded-lg px-2 text-xs font-semibold text-accent-deep hover:underline"
                  >
                    Options ({sku.variants?.[0]?.count ?? 0} variants · {sku.addons?.[0]?.count ?? 0} extras)
                  </Link>
                  <form action={toggleSku}>
                    <input type="hidden" name="id" value={sku.id} />
                    <input type="hidden" name="subcategory_id" value={params.subcategoryId} />
                    <input type="hidden" name="active" value={sku.is_active ? '0' : '1'} />
                    <Button type="submit" variant={sku.is_active ? 'outline' : 'primary'} size="sm">
                      {sku.is_active ? 'Deactivate' : 'Activate'}
                    </Button>
                  </form>
                </div>
              </div>

              <form action={updateSku} className="mt-4">
                <input type="hidden" name="id" value={sku.id} />
                <input type="hidden" name="subcategory_id" value={params.subcategoryId} />
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-xs text-muted">
                    Name
                    <Input name="name" required defaultValue={sku.name} className="mt-1" />
                  </label>
                  <label className="text-xs text-muted">
                    Slug
                    <Input name="slug" defaultValue={sku.slug} className="mt-1 font-mono text-sm" />
                  </label>
                </div>
                <label className="mt-3 block text-xs text-muted">
                  Description
                  <Textarea
                    name="description"
                    rows={2}
                    defaultValue={sku.description ?? ''}
                    className="mt-1"
                    placeholder="Short customer-facing summary"
                  />
                </label>
                <div className="mt-3 grid gap-3 sm:grid-cols-4">
                  <MoneyInput name="min" label="Min" value={sku.min_price_pence} />
                  <MoneyInput name="max" label="Max" value={sku.max_price_pence} />
                  <label className="text-xs text-muted">
                    Mins
                    <Input
                      name="duration"
                      type="number"
                      min="1"
                      defaultValue={sku.duration_mins ?? ''}
                      className="mt-1"
                    />
                  </label>
                  <label className="text-xs text-muted">
                    Sort order
                    <Input
                      name="sort_order"
                      type="number"
                      min="0"
                      defaultValue={sku.sort_order}
                      className="mt-1"
                    />
                  </label>
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <label className="block text-xs text-muted">
                    Inclusions (one per line)
                    <Textarea
                      name="inclusions"
                      rows={4}
                      defaultValue={listToLines(sku.inclusions)}
                      className="mt-1"
                      placeholder="Dust surfaces&#10;Vacuum floors"
                    />
                  </label>
                  <label className="block text-xs text-muted">
                    Exclusions (one per line)
                    <Textarea
                      name="exclusions"
                      rows={4}
                      defaultValue={listToLines(sku.exclusions)}
                      className="mt-1"
                      placeholder="Exterior windows&#10;Laundry"
                    />
                  </label>
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                    <input type="hidden" name="is_popular" value="off" />
                    <input
                      type="checkbox"
                      name="is_popular"
                      defaultChecked={sku.is_popular}
                      className="h-4 w-4 rounded border-hairline accent-accent"
                    />
                    Popular
                  </label>
                  <Button type="submit" variant="outline" size="sm" className="font-semibold">
                    Save service
                  </Button>
                </div>
              </form>
              <div className="mt-3 border-t border-hairline pt-3">
                <CatalogImageUploader kind="sku" id={sku.id} />
              </div>
            </div>
          );
        })}
      </div>

      <BentoTile static className="!justify-start">
        <h2 className="mb-3 font-display text-sm font-bold text-ink">Add service</h2>
        <form action={createSku} className="flex flex-col gap-3">
          <input type="hidden" name="subcategory_id" value={params.subcategoryId} />
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-xs text-muted">
              Name
              <Input name="name" required placeholder="e.g. Oven Cleaning" className="mt-1" />
            </label>
            <label className="text-xs text-muted">
              Slug (optional)
              <Input name="slug" placeholder="oven-cleaning" className="mt-1 font-mono text-sm" />
            </label>
            <label className="text-xs text-muted">
              Sort order
              <Input name="sort_order" type="number" min="0" className="mt-1" />
            </label>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <MoneyInput name="min" label="Min" value={0} />
            <MoneyInput name="max" label="Max" value={0} />
            <label className="text-xs text-muted">
              Mins
              <Input name="duration" type="number" min="1" className="mt-1 w-24" />
            </label>
          </div>
          <label className="block text-xs text-muted">
            Description
            <Textarea name="description" rows={2} className="mt-1" />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs text-muted">
              Inclusions (one per line)
              <Textarea name="inclusions" rows={3} className="mt-1" />
            </label>
            <label className="block text-xs text-muted">
              Exclusions (one per line)
              <Textarea name="exclusions" rows={3} className="mt-1" />
            </label>
          </div>
          <Button type="submit" size="sm" className="w-fit font-semibold">
            <Plus className="h-3.5 w-3.5" /> Add service
          </Button>
        </form>
      </BentoTile>
    </div>
  );
}
