import Link from 'next/link';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { LayoutGrid, Plus } from 'lucide-react';
import { Button, Input, Textarea, ServiceImage } from '@urban-assist/ui';

import { requireAdminPermission } from '../../../lib/admin-auth';
import {
  CategoryInput,
  SubcategoryInput,
  reorderCatalog,
  saveCatalogRow,
  setCatalogActive,
} from '../../../lib/admin-catalog';
import {
  categoryInputFromFormData,
  subcategoryInputFromFormData,
} from '../../../lib/admin-catalog-forms';
import { CatalogImageUploader } from '@/components/catalog-image-uploader';
import { BentoEmpty, BentoTile, PageHeader, StatusChip, TableTile } from '@/components/bento';

export const dynamic = 'force-dynamic';

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function failure(path: string, error: string): never {
  redirect(`${path}?error=${encodeURIComponent(error)}`);
}

async function createCategory(formData: FormData) {
  'use server';
  const { db, user } = await requireAdminPermission('can_manage_bookings');
  // Boundary check here as well as inside saveCatalogRow: the security lint
  // wants zod evidence in every FormData action.
  const parsed = CategoryInput.safeParse(categoryInputFromFormData(formData));
  if (!parsed.success) failure('/services', parsed.error.issues[0]?.message ?? 'invalid');
  const result = await saveCatalogRow(db, user, 'category', null, parsed.data);
  if (!result.ok) failure('/services', result.error);
  revalidatePath('/services');
  redirect('/services?saved=category');
}

async function updateCategory(formData: FormData) {
  'use server';
  const { db, user } = await requireAdminPermission('can_manage_bookings');
  const id = String(formData.get('id') ?? '');
  if (!id) failure('/services', 'Category id is required.');
  const parsed = CategoryInput.safeParse(categoryInputFromFormData(formData));
  if (!parsed.success) failure('/services', parsed.error.issues[0]?.message ?? 'invalid');
  const result = await saveCatalogRow(db, user, 'category', id, parsed.data);
  if (!result.ok) failure('/services', result.error);
  revalidatePath('/services');
  redirect('/services?saved=category');
}

async function createSubcategory(formData: FormData) {
  'use server';
  const { db, user } = await requireAdminPermission('can_manage_bookings');
  const parsed = SubcategoryInput.safeParse(subcategoryInputFromFormData(formData));
  if (!parsed.success) failure('/services', parsed.error.issues[0]?.message ?? 'invalid');
  const result = await saveCatalogRow(db, user, 'subcategory', null, parsed.data);
  if (!result.ok) failure('/services', result.error);
  revalidatePath('/services');
  redirect('/services?saved=subcategory');
}

async function updateSubcategory(formData: FormData) {
  'use server';
  const { db, user } = await requireAdminPermission('can_manage_bookings');
  const id = String(formData.get('id') ?? '');
  const categoryId = String(formData.get('category_id') ?? '');
  if (!id || !categoryId) failure('/services', 'Subcategory details are incomplete.');
  const parsed = SubcategoryInput.safeParse(subcategoryInputFromFormData(formData));
  if (!parsed.success) failure('/services', parsed.error.issues[0]?.message ?? 'invalid');
  const result = await saveCatalogRow(db, user, 'subcategory', id, parsed.data);
  if (!result.ok) failure('/services', result.error);
  revalidatePath('/services');
  redirect('/services?saved=subcategory');
}

async function toggleSubcategory(formData: FormData) {
  'use server';
  const { db, user } = await requireAdminPermission('can_manage_bookings');
  const id = String(formData.get('id') ?? '');
  const active = formData.get('active') === '1';
  if (!id) failure('/services', 'Subcategory id is required.');
  const result = await setCatalogActive(db, user, 'subcategory', id, active);
  if (!result.ok) failure('/services', result.error);
  revalidatePath('/services');
  redirect('/services?saved=subcategory');
}

async function reorderSubcategories(formData: FormData) {
  'use server';
  const { db, user } = await requireAdminPermission('can_manage_bookings');
  const ids = formData.getAll('ids').map(String);
  if (ids.length === 0) failure('/services', 'No subcategories to reorder.');
  const result = await reorderCatalog(db, user, 'subcategory', ids);
  if (!result.ok) failure('/services', result.error);
  revalidatePath('/services');
  redirect('/services?saved=reorder');
}

function moveIds(ids: string[], index: number, offset: -1 | 1): string[] {
  const target = index + offset;
  if (target < 0 || target >= ids.length) return ids;
  const next = [...ids];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

function MoneyInput({
  name,
  label,
  value,
}: {
  name: string;
  label: string;
  value?: number | null;
}) {
  return (
    <label className="text-xs text-muted">
      {label} £
      <Input
        name={name}
        type="number"
        min="0"
        step="0.01"
        defaultValue={value == null ? '' : (value / 100).toFixed(2)}
        className="mt-1"
      />
    </label>
  );
}

function CategoryEditForm({ category }: { category: any }) {
  return (
    <details className="mt-4 rounded-xl border border-hairline bg-bg/45 p-3">
      <summary className="cursor-pointer text-sm font-semibold text-ink">Edit category</summary>
      <form action={updateCategory} className="mt-4 grid gap-3 sm:grid-cols-2">
        <input type="hidden" name="id" value={category.id} />
        <label className="text-xs text-muted">
          Name
          <Input name="name" required defaultValue={category.name} className="mt-1" />
        </label>
        <label className="text-xs text-muted">
          Slug
          <Input name="slug" defaultValue={category.slug} className="mt-1 font-mono text-sm" />
        </label>
        <label className="text-xs text-muted sm:col-span-2">
          Description
          <Textarea
            name="description"
            rows={2}
            defaultValue={category.description ?? ''}
            className="mt-1"
          />
        </label>
        <label className="text-xs text-muted">
          Icon
          <Input name="icon" defaultValue={category.icon ?? ''} className="mt-1" />
        </label>
        <label className="text-xs text-muted">
          Colour (#RRGGBB)
          <Input
            name="color"
            defaultValue={category.color ?? '#004E72'}
            pattern="#[0-9a-fA-F]{6}"
            className="mt-1 font-mono text-sm"
          />
        </label>
        <MoneyInput name="min" label="Min" value={category.min_price_pence} />
        <MoneyInput name="max" label="Max" value={category.max_price_pence} />
        <label className="text-xs text-muted">
          Sort order
          <Input
            name="sort_order"
            type="number"
            min="0"
            defaultValue={category.sort_order}
            className="mt-1"
          />
        </label>
        <label className="flex items-center gap-2 self-end pb-2 text-sm font-semibold text-ink">
          <input type="hidden" name="is_customer_visible" value="off" />
          <input
            type="checkbox"
            name="is_customer_visible"
            value="on"
            defaultChecked={category.is_customer_visible !== false}
            className="h-4 w-4 rounded border-hairline accent-accent"
          />
          Visible to customers
        </label>
        <Button
          type="submit"
          variant="outline"
          size="sm"
          className="w-fit font-semibold sm:col-span-2"
        >
          Save category
        </Button>
      </form>
    </details>
  );
}

function SubcategoryEditForm({ sub }: { sub: any }) {
  return (
    <details className="mt-3 rounded-xl border border-hairline bg-bg/45 p-3">
      <summary className="cursor-pointer text-sm font-semibold text-ink">Edit</summary>
      <form action={updateSubcategory} className="mt-3 grid gap-3 sm:grid-cols-2">
        <input type="hidden" name="id" value={sub.id} />
        <input type="hidden" name="category_id" value={sub.category_id} />
        <label className="text-xs text-muted">
          Name
          <Input name="name" required defaultValue={sub.name} className="mt-1" />
        </label>
        <label className="text-xs text-muted">
          Slug
          <Input name="slug" defaultValue={sub.slug} className="mt-1 font-mono text-sm" />
        </label>
        <label className="text-xs text-muted sm:col-span-2">
          Description
          <Textarea
            name="description"
            rows={2}
            defaultValue={sub.description ?? ''}
            className="mt-1"
          />
        </label>
        <label className="text-xs text-muted">
          Icon
          <Input name="icon" defaultValue={sub.icon ?? ''} className="mt-1" />
        </label>
        <label className="text-xs text-muted">
          Sort order
          <Input
            name="sort_order"
            type="number"
            min="0"
            defaultValue={sub.sort_order}
            className="mt-1"
          />
        </label>
        <Button
          type="submit"
          variant="outline"
          size="sm"
          className="w-fit font-semibold sm:col-span-2"
        >
          Save subcategory
        </Button>
      </form>
    </details>
  );
}

export default async function ServicesPage(props: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const searchParams = await props.searchParams;
  const { db } = await requireAdminPermission('can_manage_bookings');
  const [{ data: categories }, { data: subs }, { data: skus }, { data: gatingRows }] =
    await Promise.all([
      (db as any)
        .from('service_categories')
        .select(
          'id, name, slug, description, icon, color, min_price_pence, max_price_pence, sort_order, is_customer_visible, image_url',
        )
        .order('sort_order')
        .order('name'),
      (db as any)
        .from('service_subcategories')
        .select('id, category_id, name, slug, description, icon, sort_order, is_active, image_url')
        .order('sort_order')
        .order('name'),
      (db as any).from('service_skus').select('id, subcategory_id'),
      (db as any)
        .from('training_items')
        .select('category_id')
        .eq('gates_category', true)
        .eq('is_active', true)
        .not('category_id', 'is', null),
    ]);

  const gatedCategories = new Set(
    ((gatingRows ?? []) as { category_id: string }[]).map((row) => row.category_id),
  );
  const subsByCategory = new Map<string, any[]>();
  for (const sub of subs ?? []) {
    const list = subsByCategory.get(sub.category_id) ?? [];
    list.push(sub);
    subsByCategory.set(sub.category_id, list);
  }
  const skuCount = new Map<string, number>();
  for (const sku of skus ?? []) {
    skuCount.set(sku.subcategory_id, (skuCount.get(sku.subcategory_id) ?? 0) + 1);
  }

  const error = firstParam(searchParams.error);
  const saved = firstParam(searchParams.saved);

  return (
    <div>
      <PageHeader
        title="Services Catalog"
        subtitle="Changes reach customers within seconds. Deactivate instead of deleting: bookings and provider services reference these rows."
        action={<LayoutGrid className="h-5 w-5 text-muted" aria-hidden />}
      />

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
          {saved === 'reorder' ? 'Catalogue order saved.' : 'Catalogue saved.'}
        </p>
      ) : null}

      <BentoTile static className="mb-6 !justify-start">
        <h2 className="font-display text-sm font-bold text-ink">Add category</h2>
        <p className="mt-1 text-xs text-muted">
          Start a customer-visible category. You can fill in the rest after creating it.
        </p>
        <form
          action={createCategory}
          className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_180px_auto] sm:items-end"
        >
          <label className="text-xs text-muted">
            Name
            <Input name="name" required placeholder="e.g. Home cleaning" className="mt-1" />
          </label>
          <label className="text-xs text-muted">
            Slug (optional)
            <Input name="slug" placeholder="home-cleaning" className="mt-1 font-mono text-sm" />
          </label>
          <label className="text-xs text-muted">
            Colour (#RRGGBB)
            <Input
              name="color"
              required
              defaultValue="#004E72"
              pattern="#[0-9a-fA-F]{6}"
              className="mt-1 font-mono text-sm"
            />
          </label>
          <Button type="submit" size="sm" className="w-fit font-semibold">
            <Plus className="h-3.5 w-3.5" aria-hidden /> Add category
          </Button>
        </form>
      </BentoTile>

      <div className="flex flex-col gap-6">
        {(categories ?? []).map((category: any) => {
          const categorySubs = subsByCategory.get(category.id) ?? [];
          const isGated = gatedCategories.has(category.id);
          const siblingIds = categorySubs.map((sub) => sub.id);
          return (
            <section key={category.id}>
              <BentoTile static className="!justify-start">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="relative block h-7 w-7 shrink-0 overflow-hidden rounded-md border border-hairline">
                      <ServiceImage
                        slug={category.slug ?? ''}
                        imageUrl={category.image_url}
                        caption=""
                      />
                    </span>
                    <div className="min-w-0">
                      <h2 className="truncate text-base font-bold text-ink">{category.name}</h2>
                      <p className="font-mono text-[11px] text-muted">{category.slug}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <StatusChip
                      tone={category.is_customer_visible === false ? 'pending' : 'success'}
                    >
                      {category.is_customer_visible === false
                        ? 'Hidden from customers'
                        : 'Visible to customers'}
                    </StatusChip>
                    {isGated ? (
                      <Link href={`/training?category=${encodeURIComponent(category.id)}`}>
                        <StatusChip tone="pending">Training gated</StatusChip>
                      </Link>
                    ) : (
                      <StatusChip tone="success">Open category</StatusChip>
                    )}
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-3">
                  <CatalogImageUploader kind="category" id={category.id} />
                  <span className="text-xs text-muted">
                    {categorySubs.length} subcategor{categorySubs.length === 1 ? 'y' : 'ies'}
                  </span>
                </div>
                <CategoryEditForm category={category} />
              </BentoTile>

              <TableTile className="mt-3">
                {categorySubs.length === 0 ? (
                  <BentoEmpty message="No subcategories yet." className="py-6" />
                ) : null}
                {categorySubs.map((sub: any, index: number) => {
                  const movedUp = moveIds(siblingIds, index, -1);
                  const movedDown = moveIds(siblingIds, index, 1);
                  return (
                    <div key={sub.id} className={`px-5 py-3 ${sub.is_active ? '' : 'opacity-60'}`}>
                      <div className="flex flex-wrap items-center gap-3">
                        <Link
                          href={`/services/${sub.id}`}
                          className="flex min-w-0 flex-1 items-center gap-3 hover:text-accent-deep"
                        >
                          <span className="relative block h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-hairline bg-surface-sunk">
                            <ServiceImage
                              slug={sub.slug ?? ''}
                              imageUrl={sub.image_url}
                              caption=""
                            />
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-semibold text-ink">
                              {sub.name}
                            </span>
                            <span className="block font-mono text-[11px] text-muted">
                              {sub.slug}
                            </span>
                          </span>
                        </Link>
                        {!sub.is_active ? <StatusChip tone="pending">Hidden</StatusChip> : null}
                        <span className="shrink-0 text-xs text-muted">
                          {skuCount.get(sub.id) ?? 0} services
                        </span>
                        <div className="flex shrink-0 items-center gap-1">
                          {index > 0 ? (
                            <form action={reorderSubcategories}>
                              <input type="hidden" name="category_id" value={category.id} />
                              {movedUp.map((id) => (
                                <input key={id} type="hidden" name="ids" value={id} />
                              ))}
                              <Button
                                type="submit"
                                variant="ghost"
                                size="sm"
                                aria-label={`Move ${sub.name} up`}
                                className="px-2"
                              >
                                ↑
                              </Button>
                            </form>
                          ) : null}
                          {index < categorySubs.length - 1 ? (
                            <form action={reorderSubcategories}>
                              <input type="hidden" name="category_id" value={category.id} />
                              {movedDown.map((id) => (
                                <input key={id} type="hidden" name="ids" value={id} />
                              ))}
                              <Button
                                type="submit"
                                variant="ghost"
                                size="sm"
                                aria-label={`Move ${sub.name} down`}
                                className="px-2"
                              >
                                ↓
                              </Button>
                            </form>
                          ) : null}
                        </div>
                        <form action={toggleSubcategory}>
                          <input type="hidden" name="id" value={sub.id} />
                          <input type="hidden" name="active" value={sub.is_active ? '0' : '1'} />
                          <Button
                            type="submit"
                            variant={sub.is_active ? 'outline' : 'primary'}
                            size="sm"
                          >
                            {sub.is_active ? 'Deactivate' : 'Activate'}
                          </Button>
                        </form>
                      </div>
                      <div className="ml-[52px]">
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                          <CatalogImageUploader kind="subcategory" id={sub.id} />
                          <SubcategoryEditForm sub={sub} />
                        </div>
                      </div>
                    </div>
                  );
                })}
                <form
                  action={createSubcategory}
                  className="flex flex-wrap items-center gap-2 border-t border-hairline px-5 py-3"
                >
                  <input type="hidden" name="category_id" value={category.id} />
                  <Input
                    name="name"
                    required
                    placeholder="New subcategory name"
                    className="min-w-[220px] flex-1"
                  />
                  <Button type="submit" size="sm" className="font-semibold">
                    <Plus className="h-3.5 w-3.5" aria-hidden /> Add subcategory
                  </Button>
                </form>
              </TableTile>
            </section>
          );
        })}
      </div>
    </div>
  );
}
