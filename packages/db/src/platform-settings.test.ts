import { describe, expect, it } from 'vitest';
import { PLATFORM_SETTING_DEFAULTS, appStatusFor, parsePlatformSettings } from './platform-settings';

describe('parsePlatformSettings', () => {
  it('returns defaults for no rows', () => {
    expect(parsePlatformSettings(null)).toEqual(PLATFORM_SETTING_DEFAULTS);
    expect(parsePlatformSettings([])).toEqual(PLATFORM_SETTING_DEFAULTS);
  });

  it('reads well-formed rows', () => {
    const s = parsePlatformSettings([
      { key: 'maintenance', value: { customer: true, provider: false, message: 'Back at 9' } },
      { key: 'min_build_time', value: { customer: 1700000000000, provider: 0 } },
    ]);
    expect(s.maintenance).toEqual({ customer: true, provider: false, message: 'Back at 9' });
    expect(s.min_build_time).toEqual({ customer: 1700000000000, provider: 0 });
  });

  it('degrades malformed fields to their defaults, never throws', () => {
    const s = parsePlatformSettings([
      { key: 'maintenance', value: { customer: 'yes', message: 42 } },
      { key: 'min_build_time', value: { customer: -5, provider: 'soon' } },
      { key: 'unknown', value: [1, 2, 3] },
    ]);
    expect(s).toEqual(PLATFORM_SETTING_DEFAULTS);
    expect(parsePlatformSettings([{ key: 'maintenance', value: null }])).toEqual(
      PLATFORM_SETTING_DEFAULTS,
    );
  });

  it('caps the maintenance message length', () => {
    const s = parsePlatformSettings([{ key: 'maintenance', value: { message: 'x'.repeat(2000) } }]);
    expect(s.maintenance.message).toHaveLength(500);
  });
});

describe('appStatusFor', () => {
  it('projects one app out of the settings', () => {
    const s = parsePlatformSettings([
      { key: 'maintenance', value: { customer: false, provider: true, message: 'm' } },
      { key: 'min_build_time', value: { customer: 1, provider: 2 } },
    ]);
    expect(appStatusFor(s, 'customer')).toEqual({ maintenance: false, message: 'm', minBuildTime: 1 });
    expect(appStatusFor(s, 'provider')).toEqual({ maintenance: true, message: 'm', minBuildTime: 2 });
  });
});
