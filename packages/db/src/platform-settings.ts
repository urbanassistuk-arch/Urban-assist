import { unstable_cache } from 'next/cache';
import { createAnonServer } from './server';

// Admin-editable platform settings (PR3). Read through the anon client inside
// the Next data cache: unstable_cache forbids cookies(), the rows are public,
// and a 30 s TTL means a toggle in admin reaches every server within half a
// minute even if the cross-app revalidate call never arrives.

export const PLATFORM_SETTINGS_TAG = 'platform-settings';

export type AppName = 'customer' | 'provider';

export type MaintenanceSetting = { customer: boolean; provider: boolean; message: string };
export type MinBuildTimeSetting = { customer: number; provider: number };

export type PlatformSettings = {
  maintenance: MaintenanceSetting;
  min_build_time: MinBuildTimeSetting;
};

export const PLATFORM_SETTING_DEFAULTS: PlatformSettings = {
  maintenance: { customer: false, provider: false, message: '' },
  min_build_time: { customer: 0, provider: 0 },
};

type Row = { key: string; value: unknown };

const asObject = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const asBool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);
const asNumber = (v: unknown, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : fallback;
const asText = (v: unknown, fallback: string, max = 500) =>
  typeof v === 'string' ? v.slice(0, max) : fallback;

/**
 * Pure: rows → typed settings, every field falling back to its default. A
 * malformed row (someone hand-edits jsonb in Studio) degrades to "off", never
 * to a crashed layout.
 */
export function parsePlatformSettings(rows: Row[] | null | undefined): PlatformSettings {
  const byKey = new Map((rows ?? []).map((r) => [r.key, r.value]));
  const m = asObject(byKey.get('maintenance'));
  const b = asObject(byKey.get('min_build_time'));
  const d = PLATFORM_SETTING_DEFAULTS;
  return {
    maintenance: {
      customer: asBool(m.customer, d.maintenance.customer),
      provider: asBool(m.provider, d.maintenance.provider),
      message: asText(m.message, d.maintenance.message),
    },
    min_build_time: {
      customer: asNumber(b.customer, d.min_build_time.customer),
      provider: asNumber(b.provider, d.min_build_time.provider),
    },
  };
}

export const getPlatformSettings = unstable_cache(
  async (): Promise<PlatformSettings> => {
    try {
      const db = createAnonServer({ timeoutMs: 3000 });
      const { data, error } = await db
        .from('platform_settings')
        .select('key, value')
        .in('key', ['maintenance', 'min_build_time']);
      if (error) {
        console.error('platform-settings: read failed, serving defaults:', error.message);
        return PLATFORM_SETTING_DEFAULTS;
      }
      return parsePlatformSettings(data as Row[]);
    } catch (err) {
      console.error('platform-settings: read threw, serving defaults:', err);
      return PLATFORM_SETTING_DEFAULTS;
    }
  },
  [PLATFORM_SETTINGS_TAG],
  { revalidate: 30, tags: [PLATFORM_SETTINGS_TAG] },
);

/** What one app's status endpoint returns; the client banner reads exactly this. */
export type AppStatus = { maintenance: boolean; message: string; minBuildTime: number };

export function appStatusFor(settings: PlatformSettings, app: AppName): AppStatus {
  return {
    maintenance: settings.maintenance[app],
    message: settings.maintenance.message,
    minBuildTime: settings.min_build_time[app],
  };
}
