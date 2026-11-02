// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  netFetch,
  DEFAULT_READ_TIMEOUT_MS,
  DEFAULT_WRITE_TIMEOUT_MS,
  calculateUploadTimeoutMs,
  calculateBackoffDelay,
  parseRetryAfter,
  deriveConnectivityState,
  isRetryableStatus,
  checkHealthRtt,
} from './net';

describe('net.ts - Centralized Network Client', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  // 1. Contract Constants
  it('Feature 9: enforces default timeouts (10s read, 15s write, size-scaled uploads)', () => {
    expect(DEFAULT_READ_TIMEOUT_MS).toBe(10_000);
    expect(DEFAULT_WRITE_TIMEOUT_MS).toBe(15_000);
    expect(calculateUploadTimeoutMs(0)).toBe(30_000);
    expect(calculateUploadTimeoutMs(-100)).toBe(30_000);
    expect(calculateUploadTimeoutMs(400 * 1024)).toBe(40_000);
    expect(calculateUploadTimeoutMs(1024 * 1024)).toBe(102_400);
  });

  // 2. Successful Typed Outcomes
  it('returns ok outcome with typed data and headers on 200 response', async () => {
    const mockHeaders = new Headers({ 'content-type': 'application/json' });
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ status: 'on_the_way', duplicate: false }), {
        status: 200,
        headers: mockHeaders,
      }),
    );

    const res = await netFetch<{ status: string; duplicate: boolean }>('/api/jobs/1/status', {
      method: 'PATCH',
    });

    expect(res.kind).toBe('ok');
    if (res.kind === 'ok') {
      expect(res.status).toBe(200);
      expect(res.data.status).toBe('on_the_way');
      expect(res.data.duplicate).toBe(false);
    }
  });

  it('handles 204 No Content response gracefully', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(null, {
        status: 204,
      }),
    );

    const res = await netFetch('/api/session', { method: 'DELETE' });
    expect(res.kind).toBe('ok');
    if (res.kind === 'ok') {
      expect(res.status).toBe(204);
      expect(res.data).toBeNull();
    }
  });

  // 3. Timeout Outcome
  it('returns timeout outcome when server response exceeds deadline', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementationOnce(
      (_url, init) =>
        new Promise((_, reject) => {
          const signal = init?.signal as AbortSignal;
          signal?.addEventListener('abort', () => {
            reject(new DOMException('Request timeout', 'TimeoutError'));
          });
        }),
    );

    const res = await netFetch('/api/jobs/1/status', {
      method: 'POST',
      timeoutMs: 50,
      maxRetries: 0,
    });

    expect(res.kind).toBe('timeout');
    if (res.kind === 'timeout') {
      expect(res.timeoutMs).toBe(50);
      expect(res.error).toContain('timed out');
    }
  });

  // 4. Offline Hardware / Transport Outcome
  it('returns offline outcome immediately when navigator.onLine is false', async () => {
    const origOnline = navigator.onLine;
    Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const res = await netFetch('/api/jobs/1');

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(res.kind).toBe('offline');
    if (res.kind === 'offline') {
      expect(res.error).toBe('Device is offline');
    }

    Object.defineProperty(navigator, 'onLine', { value: origOnline, configurable: true });
  });

  it('returns offline outcome when fetch rejects with TypeError network error', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new TypeError('Failed to fetch'));

    const res = await netFetch('/api/jobs/1', { maxRetries: 0 });
    expect(res.kind).toBe('offline');
    if (res.kind === 'offline') {
      expect(res.error).toBe('Failed to fetch');
    }
  });

  // 5. Auth Outcomes
  it('returns auth outcome on 401 and 403 HTTP status', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: 'forbidden' }), { status: 403 }));

    const r401 = await netFetch('/api/jobs/1', { maxRetries: 0 });
    const r403 = await netFetch('/api/jobs/1', { maxRetries: 0 });

    expect(r401.kind).toBe('auth');
    if (r401.kind === 'auth') {
      expect(r401.status).toBe(401);
      expect(r401.error).toBe('unauthorized');
    }

    expect(r403.kind).toBe('auth');
    if (r403.kind === 'auth') {
      expect(r403.status).toBe(403);
      expect(r403.error).toBe('forbidden');
    }
  });

  // 6. Conflict Outcome
  it('returns conflict outcome on 409 status', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ error: 'offer_already_accepted' }), { status: 409 }),
    );

    const res = await netFetch('/api/offers/off-1', { method: 'PATCH', maxRetries: 0 });
    expect(res.kind).toBe('conflict');
    if (res.kind === 'conflict') {
      expect(res.status).toBe(409);
      expect(res.error).toBe('offer_already_accepted');
    }
  });

  // 7. Safe Non-JSON Error Handling
  it('handles HTML 502/504 error responses without throwing JSON parse error', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('<html><body>502 Bad Gateway</body></html>', {
        status: 502,
        headers: { 'content-type': 'text/html' },
      }),
    );

    const res = await netFetch('/api/jobs/1', { maxRetries: 0 });
    expect(res.kind).toBe('server');
    if (res.kind === 'server') {
      expect(res.status).toBe(502);
      expect(res.error).toContain('502 Bad Gateway');
    }
  });

  // 8. Idempotent Retry Logic
  it('retries idempotent GET requests on 503 error up to maxRetries', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('Service Unavailable', { status: 503 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ balance_pence: 4500 }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );

    const res = await netFetch<{ balance_pence: number }>('/api/earnings/balance', {
      method: 'GET',
      maxRetries: 1,
      baseDelayMs: 10,
    });

    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(res.kind).toBe('ok');
    if (res.kind === 'ok') expect(res.data.balance_pence).toBe(4500);
  });

  // 9. Non-Idempotent Fails Fast
  it('fails fast without retry on non-idempotent POST requests', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ error: 'gateway_timeout' }), { status: 504 }),
    );

    const res = await netFetch('/api/stripe/payout', {
      method: 'POST',
      body: JSON.stringify({ amountPence: 2000 }),
    });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(res.kind).toBe('server');
    if (res.kind === 'server') expect(res.status).toBe(504);
  });

  // 10. Retry-After Header
  it('parses Retry-After header correctly', () => {
    expect(parseRetryAfter('30')).toBe(30_000);
    expect(parseRetryAfter(null)).toBeUndefined();
    expect(parseRetryAfter('invalid')).toBeUndefined();
  });

  // 11. Helper: isRetryableStatus
  it('identifies retryable HTTP statuses', () => {
    expect(isRetryableStatus(408)).toBe(true);
    expect(isRetryableStatus(429)).toBe(true);
    expect(isRetryableStatus(500)).toBe(true);
    expect(isRetryableStatus(502)).toBe(true);
    expect(isRetryableStatus(503)).toBe(true);
    expect(isRetryableStatus(504)).toBe(true);
    expect(isRetryableStatus(200)).toBe(false);
    expect(isRetryableStatus(400)).toBe(false);
    expect(isRetryableStatus(401)).toBe(false);
    expect(isRetryableStatus(404)).toBe(false);
    expect(isRetryableStatus(409)).toBe(false);
  });

  // 12. Helper: calculateBackoffDelay
  it('calculates jittered exponential backoff correctly', () => {
    // attempts = 1: base = 1000, randomFn = 0.5 (jitter = 0)
    expect(calculateBackoffDelay(1, 0.2, () => 0.5, 1000, 30_000)).toBe(1000);
    // attempts = 2: base = 2000, randomFn = 0.5 (jitter = 0)
    expect(calculateBackoffDelay(2, 0.2, () => 0.5, 1000, 30_000)).toBe(2000);
    // attempts = 3: base = 4000, randomFn = 1.0 (jitter = +20%) -> 4800
    expect(calculateBackoffDelay(3, 0.2, () => 1.0, 1000, 30_000)).toBe(4800);
  });

  // 13. Feature 10: Connectivity State Derivation
  it('Feature 10: derives online, weak, and offline states per contract specification', () => {
    expect(deriveConnectivityState(true, true, 120)).toBe('online');
    expect(deriveConnectivityState(true, true, 1500)).toBe('weak');
    expect(deriveConnectivityState(false, true, 120)).toBe('offline');
    expect(deriveConnectivityState(true, false, 120)).toBe('offline');
    expect(deriveConnectivityState(true, true, null)).toBe('offline');
  });

  // 14. checkHealthRtt
  it('measures RTT with checkHealthRtt when HEAD succeeds', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(null, { status: 200 }),
    );

    const rtt = await checkHealthRtt('/api/health');
    expect(rtt).not.toBeNull();
    expect(typeof rtt).toBe('number');
  });
});
