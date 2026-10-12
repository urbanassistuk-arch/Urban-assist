import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { Settings2 } from 'lucide-react';
import { Button, Input } from '@urban-assist/ui';
import { z } from 'zod';
import {
  PLATFORM_SETTINGS_TAG,
  parsePlatformSettings,
  type PlatformSettings,
} from '@urban-assist/db/platform-settings';

import { requireAdminRole } from '@/lib/admin-auth';
import { logAdminAction } from '@/lib/admin-audit';
import { revalidateCustomer } from '@/lib/customer-revalidate';
import { PageHeader, BentoGrid, BentoTile, SectionHeader, StatusChip } from '@/components/bento';

export const dynamic = 'force-dynamic';

// Platform configuration + force-update (PR3, modules 11 and 16). Super admin
// only: a maintenance toggle takes the product offline. Settings are read
// here straight from the table (not the 30 s cache) so the page shows what
// was just saved.

type AppName = 'customer' | 'provider';
const APPS: AppName[] = ['customer', 'provider'];

async function loadSettings(db: any): Promise<PlatformSettings & { updated_at: string | null }> {
  const { data } = await db
    .from('platform_settings')
    .select('key, value, updated_at')
    .in('key', ['maintenance', 'min_build_time']);
  const updated = (data ?? [])
    .map((r: { updated_at: string }) => r.updated_at)
    .sort()
    .at(-1) ?? null;
  return { ...parsePlatformSettings(data), updated_at: updated };
}

async function saveSetting(db: any, user: { id: string }, key: string, value: object, action: string) {
  const { error } = await db
    .from('platform_settings')
    .upsert(
      { key, value, is_public: true, updated_at: new Date().toISOString(), updated_by: user.id },
      { onConflict: 'key' },
    );
  if (error) redirect(`/settings/platform?error=${encodeURIComponent(error.message)}`);
  const revalidated = await revalidateCustomer([PLATFORM_SETTINGS_TAG]);
  await logAdminAction(db, user, {
    action,
    entityType: 'platform_setting',
    context: { key, value, customer_revalidated: revalidated.ok ? true : revalidated.reason },
  });
  revalidatePath('/settings/platform');
}

const MaintenanceSchema = z.object({
  customer: z.enum(['on']).nullable(),
  provider: z.enum(['on']).nullable(),
  message: z.string().trim().max(500),
});

async function saveMaintenance(formData: FormData) {
  'use server';
  const { db, user } = await requireAdminRole(['super_admin']);
  const parsed = MaintenanceSchema.safeParse({
    customer: formData.get('customer'),
    provider: formData.get('provider'),
    message: String(formData.get('message') ?? ''),
  });
  if (!parsed.success) redirect('/settings/platform?error=invalid');
  const value = {
    customer: parsed.data.customer === 'on',
    provider: parsed.data.provider === 'on',
    message: parsed.data.message,
  };
  await saveSetting(db, user, 'maintenance', value, 'MAINTENANCE_SET');
  redirect('/settings/platform?saved=maintenance');
}

const ForceReloadSchema = z.object({ app: z.enum(['customer', 'provider']) });

async function forceReload(formData: FormData) {
  'use server';
  const { db, user } = await requireAdminRole(['super_admin']);
  const parsed = ForceReloadSchema.safeParse({ app: formData.get('app') });
  if (!parsed.success) redirect('/settings/platform?error=invalid');
  const current = await loadSettings(db);
  const value = { ...current.min_build_time, [parsed.data.app]: Date.now() };
  await saveSetting(db, user, 'min_build_time', value, 'FORCE_RELOAD_SET');
  redirect(`/settings/platform?saved=reload-${parsed.data.app}`);
}

const fmt = (ms: number) => (ms > 0 ? new Date(ms).toLocaleString('en-GB') : 'never');

export default async function PlatformSettingsPage(props: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const searchParams = await props.searchParams;
  const { db } = await requireAdminRole(['super_admin']);
  const settings = await loadSettings(db);
  const first = (k: string) => {
    const v = searchParams[k];
    return Array.isArray(v) ? v[0] : v;
  };
  const saved = first('saved');
  const error = first('error');

  return (
    <div>
      <PageHeader
        title="Platform"
        subtitle="Maintenance mode and forced reloads. Changes reach the apps within a minute."
        action={<Settings2 className="h-5 w-5 text-muted" aria-hidden />}
      />

      {saved && (
        <p role="status" className="mb-4 rounded-xl border border-hairline bg-white px-4 py-2 text-sm text-ink">
          Saved.
        </p>
      )}
      {error && (
        <p role="alert" className="mb-4 rounded-xl border border-danger/30 bg-danger/5 px-4 py-2 text-sm font-semibold text-danger">
          Could not save: {error}
        </p>
      )}

      <BentoGrid>
        <BentoTile static className="col-span-2 md:col-span-3 lg:col-span-6 !justify-start">
          <SectionHeader title="Maintenance mode" />
          <p className="-mt-2 text-xs text-muted">
            Replaces every page of the chosen app with a notice. Signed-in users keep their session.
          </p>
          <form action={saveMaintenance} className="mt-4 space-y-4">
            <div className="flex flex-wrap gap-6">
              {APPS.map((app) => (
                <label key={app} className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <input
                    type="checkbox"
                    name={app}
                    defaultChecked={settings.maintenance[app]}
                    className="h-4 w-4 rounded border-hairline accent-accent"
                  />
                  {app === 'customer' ? 'Customer app' : 'Provider app'}
                  <StatusChip tone={settings.maintenance[app] ? 'danger' : 'pending'}>
                    {settings.maintenance[app] ? 'OFFLINE' : 'live'}
                  </StatusChip>
                </label>
              ))}
            </div>
            <label className="block text-xs font-bold text-ink" htmlFor="maintenance-message">
              Message shown to users
            </label>
            <Input
              id="maintenance-message"
              name="message"
              maxLength={500}
              defaultValue={settings.maintenance.message}
              placeholder="Scheduled maintenance is in progress. Please check back shortly."
            />
            <Button type="submit" className="font-semibold">
              Save maintenance settings
            </Button>
          </form>
        </BentoTile>

        <BentoTile static className="col-span-2 md:col-span-3 lg:col-span-6 !justify-start">
          <SectionHeader title="Require reload" />
          <p className="-mt-2 text-xs text-muted">
            Marks every bundle built before now as stale. Open tabs show a reload bar within a minute; nothing is forced mid-task.
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {APPS.map((app) => (
              <form key={app} action={forceReload} className="flex items-center justify-between gap-3 rounded-xl border border-hairline bg-white p-3">
                <input type="hidden" name="app" value={app} />
                <div>
                  <p className="text-sm font-semibold text-ink">{app === 'customer' ? 'Customer app' : 'Provider app'}</p>
                  <p className="text-[11px] text-muted">Last required: {fmt(settings.min_build_time[app])}</p>
                </div>
                <Button type="submit" variant="outline" size="sm">
                  Require reload now
                </Button>
              </form>
            ))}
          </div>
          <p className="mt-3 text-[11px] text-muted">
            Last change: {settings.updated_at ? new Date(settings.updated_at).toLocaleString('en-GB') : '—'}
          </p>
        </BentoTile>
      </BentoGrid>
    </div>
  );
}
