import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Redis } from '@upstash/redis';
import * as clientMod from './client';
import {
  MAX_MEMORY_BUCKETS,
  _clearMemoryRateLimitsForTests,
  _memoryBucketCountForTests,
  adminMfaRateLimit,
  adminActionRateLimit,
  cspReportRateLimit,
  otpPhoneDailyRateLimit,
  rateLimited,
  writeRateLimit,
} from './rate-limit';

describe('memory rate-limit fallback (no Upstash)', () => {
  beforeEach(() => {
    _clearMemoryRateLimitsForTests();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.useRealTimers();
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

  it('caps memoryBuckets at 10,000 keys under 15,000 distinct keys', async () => {
    const rl = writeRateLimit('cap-test');
    for (let i = 0; i < 15_000; i++) {
      await rl.limit(`key-${i}`);
    }
    expect(_memoryBucketCountForTests()).toBeLessThanOrEqual(MAX_MEMORY_BUCKETS);
  });

  it('formats 429 responses with Retry-After in whole seconds', async () => {
    const res = rateLimited({ success: false, reset: Date.now() + 25_000 }, 'too_many_attempts');
    expect(res.status).toBe(429);
    await expect(res.json()).resolves.toEqual({ error: 'too_many_attempts' });
    const retryAfter = Number(res.headers.get('Retry-After'));
    expect(retryAfter).toBeGreaterThanOrEqual(1);
    expect(retryAfter).toBeLessThanOrEqual(30);

    const fallback = rateLimited({ success: false }, 'too_many_requests', 90);
    expect(fallback.status).toBe(429);
    expect(fallback.headers.get('Retry-After')).toBe('90');
  });

  it('bounds cspReportRateLimit and adminActionRateLimit per key', async () => {
    const csp = cspReportRateLimit();
    for (let i = 0; i < 30; i++) {
      expect((await csp.limit('ip:1.2.3.4')).success).toBe(true);
    }
    expect((await csp.limit('ip:1.2.3.4')).success).toBe(false);

    const adminRl = adminActionRateLimit('refund', 5, '15 m');
    for (let i = 0; i < 5; i++) {
      expect((await adminRl.limit('admin-1')).success).toBe(true);
    }
    expect((await adminRl.limit('admin-1')).success).toBe(false);
    expect((await adminRl.limit('admin-2')).success).toBe(true);
  });
});

describe('shared Upstash limiter caching, ephemeralCache, timeout, and fallback', () => {
  let fakeRedis: Redis;

  beforeEach(() => {
    _clearMemoryRateLimitsForTests();
    fakeRedis = new Redis({
      url: 'https://fake.upstash.io',
      token: 'fake-token',
      retry: { retries: 0 },
    });
    vi.spyOn(clientMod, 'redis').mockReturnValue(fakeRedis);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('reuses one Ratelimit per policy and skips Redis on cached blocked keys', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify([{ result: [-1, 12] }]), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const a = otpPhoneDailyRateLimit();
    const b = otpPhoneDailyRateLimit();
    expect(a).toBe(b);

    const first = await a.limit('phone:+447700900001');
    const second = await a.limit('phone:+447700900001');

    expect(first.success).toBe(false);
    expect(second.success).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('falls back to memory limiter when Redis rejects', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('quota exceeded', { status: 429 })));
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => { });

    const rl = writeRateLimit('reject-fallback');
    for (let i = 0; i < 30; i++) {
      expect((await rl.limit('w-err')).success).toBe(true);
    }
    expect((await rl.limit('w-err')).success).toBe(false);
    expect(warnSpy).toHaveBeenCalled();
  });

  it('fails closed for admin MFA when Redis rejects (Aikido 16)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('quota exceeded', { status: 429 })));
    vi.spyOn(console, 'warn').mockImplementation(() => { });
    expect((await adminMfaRateLimit().limit('admin-err')).success).toBe(false);
  });

  it('falls back to memory limiter when Redis exceeds the 400ms timeout', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => undefined)));
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => { });

    const rl = writeRateLimit('timeout-fallback');
    const pending = rl.limit('user-slow');
    await vi.advanceTimersByTimeAsync(450);
    const res = await pending;

    expect(res.success).toBe(true);
    expect(warnSpy).toHaveBeenCalledWith(
      '[rate-limit] redis unavailable, using local fallback:',
      'rl:write:timeout-fallback',
      'rate_limit_timeout',
    );
  });
});
