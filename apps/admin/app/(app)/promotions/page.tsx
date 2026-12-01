import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { Percent, PoundSterling, Tag, Ticket } from 'lucide-react';
import { Button, Input, Select } from '@urban-assist/ui';
import { z } from 'zod';

import { requireAdminPermission } from '../../../lib/admin-auth';
import { logAdminAction } from '../../../lib/admin-audit';
import { revalidateCustomer } from '../../../lib/customer-revalidate';
import { PromoCreateInput, promoLifecycle, promoRowFromInput } from '../../../lib/admin-promos';
import {
  buildPromoCampaignStats,
  redemptionUtilization,
  summarizePromoCampaigns,
} from '../../../lib/admin-promo-analytics';
import {
  PageHeader,
  BentoTile,
  BentoGrid,
  StatTile,
  TableTile,
  StatusChip,
  BentoEmpty,
  SectionHeader,
} from '@/components/bento';

export const dynamic = 'force-dynamic';

const gbp = (pence: number) =>
  new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' }).format(pence / 100);

type Promo = {
  id: string;
  code: string;
  discount_type: 'percent' | 'fixed';
  discount_value: number;
  max_redemptions: number | null;
  redemption_count: number;
  expires_at: string | null;
  name: string | null;
  is_active: boolean;
  starts_at: string | null;
  per_user_limit: number | null;
  first_booking_only: boolean;
  min_order_pence: number | null;
  max_discount_pence: number | null;
  category_id: string | null;
  show_on_home: boolean;
  is_public: boolean;
};

const PromoIdSchema = z.object({ id: z.string().uuid() });

const PROMO_SELECT =
  'id, code, discount_type, discount_value, max_redemptions, redemption_count, expires_at, name, is_active, starts_at, per_user_limit, first_booking_only, min_order_pence, max_discount_pence, category_id, show_on_home, is_public';

function fail(reason: string) {
  redirect(`/promotions?error=${encodeURIComponent(reason)}`);
}

async function createPromo(formData: FormData) {
  'use server';
  const { db, user } = await requireAdminPermission('can_manage_promo_codes');
  const parsed = PromoCreateInput.safeParse({
    code: formData.get('code'),
    name: formData.get('name') ?? '',
    discount_type: formData.get('discount_type'),
    discount_value: formData.get('discount_value'),
    max_redemptions: formData.get('max_redemptions'),
    per_user_limit: formData.get('per_user_limit'),
    starts_at: formData.get('starts_at'),
    expires_at: formData.get('expires_at'),
    min_order_pounds: formData.get('min_order_pounds'),
    max_discount_pounds: formData.get('max_discount_pounds'),
    category_id: formData.get('category_id'),
    first_booking_only: formData.get('first_booking_only'),
    show_on_home: formData.get('show_on_home'),
    is_public: formData.get('is_public'),
  });
  if (!parsed.success) fail(parsed.error.issues[0]?.message ?? 'Check the form');
  const row = promoRowFromInput(parsed.data!, user.id);

  const { data: inserted, error } = await (db as any).from('promo_codes').insert(row).select('id').single();
  if (error) fail(error.code === '23505' ? 'That code already exists' : error.message);

  await logAdminAction(db, user, {
    action: 'PROMO_CREATE',
    entityType: 'promo_code',
    entityId: inserted.id,
    context: row,
  });
  void revalidateCustomer(['homepage-data']);
  revalidatePath('/promotions');
  redirect('/promotions?saved=1');
}

// Lifecycle (PR11): archive/reactivate flip is_active; extend moves the expiry;
// the home flag picks the banner code. Expiry is no longer overloaded as "off".
async function setPromoActive(formData: FormData) {
  'use server';
  const { db, user } = await requireAdminPermission('can_manage_promo_codes');
  const parsed = PromoIdSchema.extend({ active: z.enum(['0', '1']) }).safeParse({
    id: formData.get('id'),
    active: formData.get('active'),
  });
  if (!parsed.success) return;
  const active = parsed.data.active === '1';
  await (db as any).from('promo_codes').update({ is_active: active }).eq('id', parsed.data.id);
  await logAdminAction(db, user, {
    action: active ? 'PROMO_REACTIVATE' : 'PROMO_ARCHIVE',
    entityType: 'promo_code',
    entityId: parsed.data.id,
  });
  void revalidateCustomer(['homepage-data']);
  revalidatePath('/promotions');
}

async function extendPromo(formData: FormData) {
  'use server';
  const { db, user } = await requireAdminPermission('can_manage_promo_codes');
  const parsed = PromoIdSchema.extend({
    expires_at: z.string().refine((s) => !Number.isNaN(Date.parse(s)), 'Invalid date'),
    max_redemptions: z.preprocess(
      (v) => (v == null || String(v).trim() === '' ? null : v),
      z.nullable(z.coerce.number().int().min(1).max(1_000_000)),
    ),
  }).safeParse({
    id: formData.get('id'),
    expires_at: formData.get('expires_at'),
    max_redemptions: formData.get('max_redemptions'),
  });
  if (!parsed.success) fail('Check the new expiry');
  const patch = {
    expires_at: new Date(parsed.data!.expires_at).toISOString(),
    max_redemptions: parsed.data!.max_redemptions,
  };
  await (db as any).from('promo_codes').update(patch).eq('id', parsed.data!.id);
  await logAdminAction(db, user, {
    action: 'PROMO_UPDATE',
    entityType: 'promo_code',
    entityId: parsed.data!.id,
    context: patch,
  });
  void revalidateCustomer(['homepage-data']);
  revalidatePath('/promotions');
}

async function setPromoHome(formData: FormData) {
  'use server';
  const { db, user } = await requireAdminPermission('can_manage_promo_codes');
  const parsed = PromoIdSchema.extend({ show: z.enum(['0', '1']) }).safeParse({
    id: formData.get('id'),
    show: formData.get('show'),
  });
  if (!parsed.success) return;
  const show_on_home = parsed.data.show === '1';
  await (db as any).from('promo_codes').update({ show_on_home }).eq('id', parsed.data.id);
  await logAdminAction(db, user, {
    action: 'PROMO_UPDATE',
    entityType: 'promo_code',
    entityId: parsed.data.id,
    context: { show_on_home },
  });
  void revalidateCustomer(['homepage-data']);
  revalidatePath('/promotions');
}

async function setPromoPublic(formData: FormData) {
  'use server';
  const { db, user } = await requireAdminPermission('can_manage_promo_codes');
  const parsed = PromoIdSchema.extend({ is_public: z.enum(['0', '1']) }).safeParse({
    id: formData.get('id'),
    is_public: formData.get('is_public'),
  });
  if (!parsed.success) return;
  const is_public = parsed.data.is_public === '1';
  const { error } = await (db as any).from('promo_codes').update({ is_public }).eq('id', parsed.data.id);
  if (error) {
    console.error('[promotions] setPromoPublic failed:', error);
    return;
  }
  await logAdminAction(db, user, {
    action: 'PROMO_UPDATE',
    entityType: 'promo_code',
    entityId: parsed.data.id,
    context: { is_public },
  });
  revalidatePath('/promotions');
}

function isActive(p: Promo) {
  return promoLifecycle(p) === 'active';
}

const LIFECYCLE_TONE = {
  active: 'success',
  scheduled: 'accent',
  expired: 'pending',
  exhausted: 'pending',
  archived: 'danger',
} as const;

export default async function PromotionsPage(props: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const searchParams = await props.searchParams;
  const { db } = await requireAdminPermission('can_manage_promo_codes');
  const adminDb = db as any;
  const first = (k: string) => {
    const v = searchParams[k];
    return Array.isArray(v) ? v[0] : v;
  };
  const pageError = first('error');
  const saved = first('saved');

  const [{ data }, { data: promoBookings }, { data: categoryRows }] = await Promise.all([
    adminDb.from('promo_codes').select(PROMO_SELECT).order('code'),
    adminDb
      .from('bookings')
      .select('promo_code_id, status, total_pence, price_pence, created_at')
      .not('promo_code_id', 'is', null)
      .order('created_at', { ascending: false })
      .limit(5000),
    adminDb.from('service_categories').select('id, name').order('sort_order'),
  ]);
  const categories = (categoryRows ?? []) as { id: string; name: string }[];
  const categoryName = new Map(categories.map((c) => [c.id, c.name]));

  const promos = (data ?? []) as Promo[];
  const campaignStats = buildPromoCampaignStats(promos, promoBookings ?? []);
  const statsById = new Map(campaignStats.map((s) => [s.promoId, s]));
  const activeIds = new Set(promos.filter(isActive).map((p) => p.id));
  const totals = summarizePromoCampaigns(campaignStats, activeIds);

  return (
    <div>
      <PageHeader
        title="Promotions"
        subtitle={`${promos.length} codes · campaign performance from promo bookings.`}
      />

      <BentoGrid className="mb-6">
        <StatTile
          label="Active codes"
          value={String(totals.activeCampaigns)}
          sub={`${promos.length} total`}
          icon={Tag}
        />
        <StatTile
          label="Promo bookings"
          value={String(totals.promoBookings)}
          sub={`${totals.last14dBookings} in last 14d`}
          icon={Ticket}
        />
        <StatTile
          label="Promo GMV"
          value={gbp(totals.gmvPence)}
          sub={`${totals.completed} completed · ${totals.cancelled} cancelled`}
          icon={PoundSterling}
        />
        <StatTile
          label="Est. discount given"
          value={gbp(totals.estimatedDiscountPence)}
          sub="From rule + booking subtotal"
          icon={Percent}
        />
      </BentoGrid>

      {pageError && (
        <p role="alert" className="mb-4 rounded-xl border border-danger/30 bg-danger/5 px-4 py-2 text-sm font-semibold text-danger">
          {pageError}
        </p>
      )}
      {saved && (
        <p role="status" className="mb-4 rounded-xl border border-hairline bg-white px-4 py-2 text-sm text-ink">
          Code created.
        </p>
      )}

      <BentoTile static className="mb-8 !justify-start">
        <SectionHeader title="Create promo code" />
        <form action={createPromo} className="grid grid-cols-2 gap-3 items-end sm:grid-cols-6">
          <label className="col-span-2 text-xs text-muted">
            Code
            <Input name="code" required placeholder="WELCOME10" className="mt-1 uppercase" maxLength={32} />
          </label>
          <label className="col-span-2 text-xs text-muted">
            Name (internal)
            <Input name="name" placeholder="Autumn launch" className="mt-1" maxLength={80} />
          </label>
          <label className="text-xs text-muted">
            Type
            <Select name="discount_type" className="mt-1">
              <option value="percent">% off</option>
              <option value="fixed">£ off</option>
            </Select>
          </label>
          <label className="text-xs text-muted">
            Value (£ or %)
            <Input name="discount_value" type="number" min="0.01" step="any" required placeholder="10" className="mt-1" />
          </label>
          <label className="text-xs text-muted">
            Starts
            <Input name="starts_at" type="date" className="mt-1" />
          </label>
          <label className="text-xs text-muted">
            Expires
            <Input name="expires_at" type="date" className="mt-1" />
          </label>
          <label className="text-xs text-muted">
            Max uses
            <Input name="max_redemptions" type="number" min="1" placeholder="∞" className="mt-1" />
          </label>
          <label className="text-xs text-muted">
            Per customer
            <Input name="per_user_limit" type="number" min="1" placeholder="∞" className="mt-1" />
          </label>
          <label className="text-xs text-muted">
            Min order (£)
            <Input name="min_order_pounds" type="number" min="0" step="any" placeholder="none" className="mt-1" />
          </label>
          <label className="text-xs text-muted">
            Max discount (£, % codes)
            <Input name="max_discount_pounds" type="number" min="0.01" step="any" placeholder="none" className="mt-1" />
          </label>
          <label className="col-span-2 text-xs text-muted">
            Category
            <Select name="category_id" className="mt-1">
              <option value="">Any category</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </Select>
          </label>
          <label className="col-span-2 flex items-center gap-2 text-xs font-semibold text-ink">
            <input type="checkbox" name="first_booking_only" className="h-4 w-4 rounded border-hairline accent-accent" />
            First booking only
          </label>
          <label className="col-span-2 flex items-center gap-2 text-xs font-semibold text-ink">
            <input type="checkbox" name="show_on_home" className="h-4 w-4 rounded border-hairline accent-accent" />
            Show on home banner
          </label>
          <label className="col-span-2 flex items-center gap-2 text-xs font-semibold text-ink">
            <input type="checkbox" name="is_public" className="h-4 w-4 rounded border-hairline accent-accent" />
            Public (list on account page)
          </label>
          <Button type="submit" className="col-span-2 font-semibold sm:col-span-6">
            Create code
          </Button>
        </form>
      </BentoTile>

      <SectionHeader title="Campaign ledger" className="mb-3" />
      {promos.length === 0 ? (
        <TableTile>
          <BentoEmpty icon={Tag} message="No promo codes yet." />
        </TableTile>
      ) : (
        <TableTile>
          <div className="hidden border-b border-hairline bg-bg/40 px-5 py-2 font-mono-utility text-[11px] font-bold uppercase tracking-wide text-muted sm:grid sm:grid-cols-12 sm:gap-2">
            <span className="sm:col-span-3">Code</span>
            <span className="sm:col-span-2 text-right">Redemptions</span>
            <span className="sm:col-span-2 text-right">Bookings</span>
            <span className="sm:col-span-2 text-right">GMV</span>
            <span className="sm:col-span-2 text-right">Est. discount</span>
            <span className="sm:col-span-1 text-right">Status</span>
          </div>
          {promos.map((p) => {
            const stats = statsById.get(p.id);
            const util = redemptionUtilization(p.redemption_count, p.max_redemptions);
            return (
              <div
                key={p.id}
                className="flex flex-col gap-3 border-b border-hairline px-5 py-3 last:border-b-0 sm:grid sm:grid-cols-12 sm:items-center sm:gap-2 hover:bg-bg/60 transition-colors"
              >
                <div className="min-w-0 sm:col-span-3">
                  <p className="font-mono text-sm font-semibold text-ink">
                    {p.code}{' '}
                    <span className="text-muted font-sans font-normal">
                      {p.discount_type === 'percent'
                        ? `${p.discount_value}% off`
                        : `£${(p.discount_value / 100).toFixed(2)} off`}
                    </span>
                  </p>
                  <p className="text-[11px] text-muted mt-0.5">
                    {stats ? `${stats.last14dBookings} bookings · last 14d` : 'No attributed bookings'}
                    {p.starts_at && ` · from ${new Date(p.starts_at).toLocaleDateString('en-GB')}`}
                    {p.expires_at &&
                      ` · expires ${new Date(p.expires_at).toLocaleDateString('en-GB')}`}
                  </p>
                  <p className="text-[11px] text-muted">
                    {[
                      p.name,
                      p.per_user_limit != null && `${p.per_user_limit}/customer`,
                      p.first_booking_only && 'first booking only',
                      p.min_order_pence != null && `min £${(p.min_order_pence / 100).toFixed(0)}`,
                      p.max_discount_pence != null && `cap £${(p.max_discount_pence / 100).toFixed(0)}`,
                      p.category_id && (categoryName.get(p.category_id) ?? 'one category'),
                      p.is_public ? 'public on account' : 'private code',
                      p.show_on_home && 'on home banner',
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'No rules'}
                  </p>
                </div>
                <div className="sm:col-span-2 sm:text-right">
                  <p className="font-mono text-sm font-semibold text-ink">
                    {p.redemption_count}
                    {p.max_redemptions != null ? `/${p.max_redemptions}` : ''}
                  </p>
                  {util != null && (
                    <p className="text-[11px] text-muted">{util}% of cap</p>
                  )}
                </div>
                <div className="sm:col-span-2 sm:text-right">
                  <p className="font-mono text-sm font-semibold text-ink">{stats?.bookings ?? 0}</p>
                  <p className="text-[11px] text-muted">
                    {stats?.completed ?? 0} done · {stats?.cancelled ?? 0} cancel
                  </p>
                </div>
                <div className="sm:col-span-2 sm:text-right font-mono text-sm font-semibold text-ink">
                  {gbp(stats?.gmvPence ?? 0)}
                </div>
                <div className="sm:col-span-2 sm:text-right font-mono text-sm text-ink">
                  {gbp(stats?.estimatedDiscountPence ?? 0)}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-1 sm:justify-end">
                  <StatusChip tone={LIFECYCLE_TONE[promoLifecycle(p)]}>{promoLifecycle(p)}</StatusChip>
                  <details className="relative">
                    <summary className="tap cursor-pointer list-none rounded-lg px-2 py-1 text-xs font-semibold text-ink hover:bg-bg">
                      Manage
                    </summary>
                    <div className="absolute right-0 z-10 mt-1 w-64 space-y-2 rounded-xl border border-hairline bg-white p-3 shadow-card">
                      <form action={extendPromo} className="space-y-2">
                        <input type="hidden" name="id" value={p.id} />
                        <label className="block text-[11px] text-muted">
                          New expiry
                          <Input name="expires_at" type="date" required className="mt-1" />
                        </label>
                        <label className="block text-[11px] text-muted">
                          Max uses
                          <Input name="max_redemptions" type="number" min="1" defaultValue={p.max_redemptions ?? ''} placeholder="∞" className="mt-1" />
                        </label>
                        <Button type="submit" variant="outline" size="sm" className="w-full">Extend</Button>
                      </form>
                      <form action={setPromoHome}>
                        <input type="hidden" name="id" value={p.id} />
                        <input type="hidden" name="show" value={p.show_on_home ? '0' : '1'} />
                        <Button type="submit" variant="ghost" size="sm" className="w-full">
                          {p.show_on_home ? 'Remove from home banner' : 'Show on home banner'}
                        </Button>
                      </form>
                      <form action={setPromoPublic}>
                        <input type="hidden" name="id" value={p.id} />
                        <input type="hidden" name="is_public" value={p.is_public ? '0' : '1'} />
                        <Button type="submit" variant="ghost" size="sm" className="w-full">
                          {p.is_public ? 'Hide from account page' : 'List on account page'}
                        </Button>
                      </form>
                      <form action={setPromoActive}>
                        <input type="hidden" name="id" value={p.id} />
                        <input type="hidden" name="active" value={p.is_active ? '0' : '1'} />
                        <Button type="submit" variant="ghost" size="sm" className={p.is_active ? 'w-full text-danger hover:bg-danger/10' : 'w-full'}>
                          {p.is_active ? 'Archive' : 'Reactivate'}
                        </Button>
                      </form>
                    </div>
                  </details>
                </div>
              </div>
            );
          })}
        </TableTile>
      )}
    </div>
  );
}
