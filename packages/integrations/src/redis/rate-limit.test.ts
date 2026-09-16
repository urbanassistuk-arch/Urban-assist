import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { _clearMemoryRateLimitsForTests, adminMfaRateLimit, writeRateLimit } from './rate-limit';

describe('memory rate-limit fallback (no Upstash)', () => {
  beforeEach(() => {
    _clearMemoryRateLimitsForTests();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('blocks the N+1th call within the window', async () => {
    const rl = writeRateLimit('test-reviews');
    for (let i = 0; i < 30; i++) {
      const r = await rl.limit('user-1');
      expect(r.success).toBe(true);
    }
    const blocked = await rl.limit('user-1');
    expect(blocked.success).toBe(false);
  });

  it('isolates buckets per key', async () => {
    const rl = adminMfaRateLimit();
    for (let i = 0; i < 5; i++) {
      expect((await rl.limit('user-a')).success).toBe(true);
    }
    expect((await rl.limit('user-a')).success).toBe(false);
    expect((await rl.limit('user-b')).success).toBe(true);
  });

  it('resets after clearing (window expiry path)', async () => {
    const rl = writeRateLimit('test-reset');
    for (let i = 0; i < 30; i++) await rl.limit('user-1');
    expect((await rl.limit('user-1')).success).toBe(false);
    _clearMemoryRateLimitsForTests();
    expect((await rl.limit('user-1')).success).toBe(true);
  });

  it('fails closed on Vercel when Upstash is absent', () => {
    // limiter() throws synchronously (construction-time), so the route handler
    // 500s before any budget is granted — tested as a sync throw, not a rejection.
    vi.stubEnv('VERCEL_ENV', 'preview');
    expect(() => writeRateLimit('x')).toThrow(/shared_rate_limiter_unavailable/);
    vi.unstubAllEnvs();
  });
});
