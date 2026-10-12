import { describe, expect, it } from 'vitest';
import { decideAppStatus } from './app-status';

describe('decideAppStatus', () => {
  it('shows nothing before the first response', () => {
    expect(decideAppStatus(null, 100)).toEqual({ maintenance: false, message: '', reloadRequired: false });
  });

  it('flags maintenance with its message', () => {
    expect(decideAppStatus({ maintenance: true, message: 'Back at 9', minBuildTime: 0 }, 100)).toEqual({
      maintenance: true,
      message: 'Back at 9',
      reloadRequired: false,
    });
  });

  it('requires a reload only when the server minimum is newer than this bundle', () => {
    const base = { maintenance: false, message: '' };
    expect(decideAppStatus({ ...base, minBuildTime: 200 }, 100).reloadRequired).toBe(true);
    expect(decideAppStatus({ ...base, minBuildTime: 100 }, 100).reloadRequired).toBe(false);
    expect(decideAppStatus({ ...base, minBuildTime: 50 }, 100).reloadRequired).toBe(false);
  });

  it('never nags a bundle without a build time (dev, tests)', () => {
    expect(decideAppStatus({ maintenance: false, message: '', minBuildTime: 999 }, 0).reloadRequired).toBe(false);
    expect(decideAppStatus({ maintenance: false, message: '', minBuildTime: 999 }, NaN).reloadRequired).toBe(false);
  });
});
