import { afterEach, describe, expect, it, vi } from 'vitest';

describe('redis client startup warning', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it('logs a single warning outside Vitest when Upstash env vars are missing', async () => {
    vi.resetModules();
    vi.stubEnv('VITEST', '');
    vi.stubEnv('UPSTASH_REDIS_REST_URL', '');
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', '');

    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { adminActionRateLimit } = await import('./index');

    await adminActionRateLimit('test_warn', 5, '1 m').limit('user-1');
    await adminActionRateLimit('test_warn', 5, '1 m').limit('user-2');

    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(
      '[homeease] Upstash Redis env missing — using in-memory shim',
    );
  });
});
