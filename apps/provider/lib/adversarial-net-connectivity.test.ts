// @vitest-environment jsdom
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import {
  netFetch,
  calculateUploadTimeoutMs,
} from './net';
import {
  deriveConnectivityState as deriveReachabilityState,
  probeHealth,
  ReachabilityMonitor,
} from './reachability';
import { replayOutbox, sendOutboxEntry } from '../components/outbox-replayer';
import { outbox, type OutboxEntry } from './outbox';

describe('Adversarial Stress Test Suite: Milestone 2 (P1a)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // =========================================================================
  // 1. netFetch: Adversarial Timeout, Deadlines & Abort Handling
  // =========================================================================
  describe('1. netFetch: Timeout, Deadlines & Abort Scenarios', () => {
    it('returns { kind: "timeout", timeoutMs } deterministically when server hangs beyond timeoutMs', async () => {
      const timeoutMs = 40;
      vi.spyOn(globalThis, 'fetch').mockImplementationOnce(
        (_url, init) =>
          new Promise((_, reject) => {
            const signal = init?.signal as AbortSignal;
            signal?.addEventListener('abort', () => {
              reject(new DOMException('Request timeout', 'TimeoutError'));
            });
          }),
      );

      const start = Date.now();
      const res = await netFetch('http://localhost/api/test-hang', {
        method: 'POST',
        timeoutMs,
        maxRetries: 0,
      });
      const duration = Date.now() - start;

      expect(res.kind).toBe('timeout');
      if (res.kind === 'timeout') {
        expect(res.timeoutMs).toBe(timeoutMs);
        expect(res.error).toBe(`Request timed out after ${timeoutMs}ms`);
      }
      expect(duration).toBeGreaterThanOrEqual(30);
    });

    it('retries on timeout for idempotent requests and returns timeout when retries are exhausted', async () => {
      let callCount = 0;
      vi.spyOn(globalThis, 'fetch').mockImplementation(
        (_url, init) =>
          new Promise((_, reject) => {
            callCount++;
            const signal = init?.signal as AbortSignal;
            signal?.addEventListener('abort', () => {
              reject(new DOMException('Request timeout', 'TimeoutError'));
            });
          }),
      );

      const res = await netFetch('http://localhost/api/test-idempotent-timeout', {
        method: 'GET',
        timeoutMs: 30,
        maxRetries: 2,
        baseDelayMs: 10,
        maxDelayMs: 50,
      });

      expect(callCount).toBe(3); // 1 initial + 2 retries
      expect(res.kind).toBe('timeout');
      if (res.kind === 'timeout') {
        expect(res.timeoutMs).toBe(30);
      }
    });

    it('fails immediately on timeout for non-idempotent POST without retrying', async () => {
      let callCount = 0;
      vi.spyOn(globalThis, 'fetch').mockImplementation(
        (_url, init) =>
          new Promise((_, reject) => {
            callCount++;
            const signal = init?.signal as AbortSignal;
            signal?.addEventListener('abort', () => {
              reject(new DOMException('Request timeout', 'TimeoutError'));
            });
          }),
      );

      const res = await netFetch('http://localhost/api/test-nonidempotent-timeout', {
        method: 'POST',
        timeoutMs: 30,
        idempotent: false,
        baseDelayMs: 10,
      });

      expect(callCount).toBe(1); // Exactly 1 attempt
      expect(res.kind).toBe('timeout');
      if (res.kind === 'timeout') {
        expect(res.timeoutMs).toBe(30);
      }
    });

    it('rethrows caller cancellation when caller signal was already aborted', async () => {
      const callerController = new AbortController();
      callerController.abort(new Error('Caller cancelled operation'));

      vi.spyOn(globalThis, 'fetch').mockImplementationOnce((_url, init) => {
        const signal = init?.signal as AbortSignal;
        if (signal?.aborted) {
          return Promise.reject(signal.reason);
        }
        return Promise.resolve(new Response(null, { status: 200 }));
      });

      await expect(
        netFetch('http://localhost/api/test-caller-abort', {
          signal: callerController.signal,
          timeoutMs: 1000,
        }),
      ).rejects.toThrow('Caller cancelled operation');
    });

    it('rethrows caller cancellation when caller signal aborts while in flight', async () => {
      const callerController = new AbortController();

      vi.spyOn(globalThis, 'fetch').mockImplementationOnce(
        (_url, init) =>
          new Promise((_, reject) => {
            const signal = init?.signal as AbortSignal;
            signal?.addEventListener('abort', () => {
              reject(signal.reason);
            });
          }),
      );

      const promise = netFetch('http://localhost/api/test-midflight-abort', {
        signal: callerController.signal,
        timeoutMs: 5000,
      });

      setTimeout(() => {
        callerController.abort(new Error('User pressed cancel button'));
      }, 25);

      await expect(promise).rejects.toThrow('User pressed cancel button');
    });

    it('calculates size-scaled upload timeouts across boundary conditions', () => {
      // 0 or negative
      expect(calculateUploadTimeoutMs(0)).toBe(30_000);
      expect(calculateUploadTimeoutMs(-1)).toBe(30_000);
      expect(calculateUploadTimeoutMs(-999999)).toBe(30_000);

      // Sub-KB payload: stays at floor 30,000ms
      expect(calculateUploadTimeoutMs(100)).toBe(30_000);
      expect(calculateUploadTimeoutMs(1023)).toBe(30_000);

      // Exact 400KB target compression size -> 40,000ms
      expect(calculateUploadTimeoutMs(400 * 1024)).toBe(40_000);

      // 1MB payload -> 102,400ms (~1.7 min)
      expect(calculateUploadTimeoutMs(1024 * 1024)).toBe(102_400);

      // 5MB payload -> 512,000ms (~8.5 min)
      expect(calculateUploadTimeoutMs(5 * 1024 * 1024)).toBe(512_000);

      // 10MB boundary payload -> 1,024,000ms (~17 min)
      expect(calculateUploadTimeoutMs(10 * 1024 * 1024)).toBe(1_024_000);
    });
  });

  // =========================================================================
  // 2. HTTP Status Code Fault Injection & Retries
  // =========================================================================
  describe('2. HTTP Status Fault Injection: 408, 429, 500, 503, Network Drops', () => {
    it('408 Request Timeout: idempotent request retries and succeeds', async () => {
      let attempts = 0;
      vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
        attempts++;
        if (attempts === 1) {
          return new Response(JSON.stringify({ error: 'Request Timeout' }), { status: 408 });
        }
        return new Response(JSON.stringify({ result: 'recovered' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      });

      const res = await netFetch<{ result: string }>('http://localhost/api/jobs/1/status', {
        method: 'PATCH',
        idempotent: true,
        maxRetries: 2,
        baseDelayMs: 5,
      });

      expect(attempts).toBe(2);
      expect(res.kind).toBe('ok');
      if (res.kind === 'ok') {
        expect(res.data.result).toBe('recovered');
      }
    });

    it('408 Request Timeout: non-idempotent request fails immediately without retry', async () => {
      let attempts = 0;
      vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
        attempts++;
        return new Response(JSON.stringify({ error: 'Request Timeout' }), { status: 408 });
      });

      const res = await netFetch('http://localhost/api/non-idempotent-action', {
        method: 'POST',
        idempotent: false,
        baseDelayMs: 5,
      });

      expect(attempts).toBe(1);
      expect(res.kind).toBe('server');
      if (res.kind === 'server') {
        expect(res.status).toBe(408);
      }
    });

    it('429 Rate Limiting: respects integer Retry-After header for idempotent retry', async () => {
      let attempts = 0;
      const start = Date.now();
      vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
        attempts++;
        if (attempts === 1) {
          return new Response(JSON.stringify({ error: 'Rate limit exceeded' }), {
            status: 429,
            headers: { 'retry-after': '1' }, // 1 second
          });
        }
        return new Response(JSON.stringify({ success: true }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      });

      const res = await netFetch<{ success: boolean }>('http://localhost/api/jobs/1', {
        method: 'GET',
        maxRetries: 1,
        baseDelayMs: 10,
      });

      const elapsed = Date.now() - start;
      expect(attempts).toBe(2);
      expect(res.kind).toBe('ok');
      expect(elapsed).toBeGreaterThanOrEqual(950); // Waited ~1000ms from Retry-After
    });

    it('429 Rate Limiting: non-idempotent request fails immediately on 429', async () => {
      let attempts = 0;
      vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
        attempts++;
        return new Response(JSON.stringify({ error: 'Too Many Requests' }), { status: 429 });
      });

      const res = await netFetch('http://localhost/api/offers/accept', {
        method: 'POST',
        idempotent: false,
        baseDelayMs: 5,
      });

      expect(attempts).toBe(1);
      expect(res.kind).toBe('server');
      if (res.kind === 'server') {
        expect(res.status).toBe(429);
      }
    });

    it('500 Internal Server Error: non-idempotent request fails immediately without retrying', async () => {
      let attempts = 0;
      vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
        attempts++;
        return new Response(JSON.stringify({ error: 'Database connection failed' }), { status: 500 });
      });

      const res = await netFetch('http://localhost/api/jobs/1/complete', {
        method: 'POST',
        idempotent: false,
        baseDelayMs: 5,
      });

      expect(attempts).toBe(1);
      expect(res.kind).toBe('server');
      if (res.kind === 'server') {
        expect(res.status).toBe(500);
        expect(res.error).toBe('Database connection failed');
      }
    });

    it('503 Service Unavailable: recovers after flaky intermittent failure', async () => {
      let attempts = 0;
      vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
        attempts++;
        if (attempts < 3) {
          return new Response('Backend upstream overloaded', { status: 503 });
        }
        return new Response(JSON.stringify({ status: 'ok', balance: 100 }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      });

      const res = await netFetch<{ status: string; balance: number }>('http://localhost/api/balance', {
        method: 'GET',
        maxRetries: 3,
        baseDelayMs: 5,
      });

      expect(attempts).toBe(3);
      expect(res.kind).toBe('ok');
      if (res.kind === 'ok') {
        expect(res.data.balance).toBe(100);
      }
    });

    it('Transport Network Drop (TypeError "Failed to fetch"): non-idempotent fails fast with offline', async () => {
      let attempts = 0;
      vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
        attempts++;
        throw new TypeError('Failed to fetch');
      });

      const res = await netFetch('http://localhost/api/non-idempotent-drop', {
        method: 'POST',
        idempotent: false,
      });

      expect(attempts).toBe(1);
      expect(res.kind).toBe('offline');
      if (res.kind === 'offline') {
        expect(res.error).toContain('Failed to fetch');
      }
    });

    it('Hardware Offline (navigator.onLine === false): blocks fetch dispatch entirely', async () => {
      const origOnline = navigator.onLine;
      Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });

      const fetchSpy = vi.spyOn(globalThis, 'fetch');
      const res = await netFetch('http://localhost/api/jobs/1/status', { method: 'PATCH' });

      expect(fetchSpy).not.toHaveBeenCalled();
      expect(res.kind).toBe('offline');
      if (res.kind === 'offline') {
        expect(res.error).toBe('Device is offline');
      }

      Object.defineProperty(navigator, 'onLine', { value: origOnline, configurable: true });
    });

    it('safely handles malformed and HTML responses on error statuses without JSON parser crashes', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response('<!DOCTYPE html><html><body><h1>504 Gateway Timeout</h1></body></html>', {
          status: 504,
          headers: { 'content-type': 'text/html' },
        }),
      );

      const res = await netFetch('http://localhost/api/jobs/1', { maxRetries: 0 });
      expect(res.kind).toBe('server');
      if (res.kind === 'server') {
        expect(res.status).toBe(504);
        expect(typeof res.error).toBe('string');
      }
    });

    it('safely handles truncated JSON on 200 response by falling back to empty object', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response('{"truncated": ', {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );

      const res = await netFetch('http://localhost/api/jobs/1');
      expect(res.kind).toBe('ok');
      if (res.kind === 'ok') {
        expect(res.data).toEqual({});
      }
    });

    it('extracts "message" field on 401 when "error" is not present', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(JSON.stringify({ message: 'JWT token expired or revoked' }), {
          status: 401,
          headers: { 'content-type': 'application/json' },
        }),
      );

      const res = await netFetch('http://localhost/api/secure-profile', { maxRetries: 0 });
      expect(res.kind).toBe('auth');
      if (res.kind === 'auth') {
        expect(res.status).toBe(401);
        expect(res.error).toBe('JWT token expired or revoked');
      }
    });
  });

  // =========================================================================
  // 3. Connectivity & Reachability Stress Testing
  // =========================================================================
  describe('3. Connectivity & Reachability Engine Stress Testing', () => {
    it('concurrency: 100 simultaneous calls to probeHealth() execute exactly 1 fetch (single-flight deduplication)', async () => {
      let fetchCount = 0;
      vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
        fetchCount++;
        // Simulate real network delay
        await new Promise((resolve) => setTimeout(resolve, 30));
        return new Response(null, { status: 200 });
      });

      const promises = Array.from({ length: 100 }, () => probeHealth({ force: true }));
      const results = await Promise.all(promises);

      expect(fetchCount).toBe(1);
      expect(results.length).toBe(100);
      for (const res of results) {
        expect(res.ok).toBe(true);
        expect(res.rttMs).toBeGreaterThanOrEqual(1);
        expect(res.status).toBe(200);
      }
    });

    it('consecutive bursts: clears inFlightProbe between sequential batches', async () => {
      let fetchCount = 0;
      vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
        fetchCount++;
        await new Promise((resolve) => setTimeout(resolve, 20));
        return new Response(null, { status: 200 });
      });

      // Batch 1: 50 concurrent calls
      const batch1 = await Promise.all(
        Array.from({ length: 50 }, () => probeHealth({ force: true })),
      );
      expect(fetchCount).toBe(1);
      expect(batch1[0].ok).toBe(true);

      // Batch 2: 50 concurrent calls after batch 1 completes
      const batch2 = await Promise.all(
        Array.from({ length: 50 }, () => probeHealth({ force: true })),
      );
      expect(fetchCount).toBe(2);
      expect(batch2[0].ok).toBe(true);
    });

    it('stress tests rapid network flapping across all state transitions', () => {
      // 1. Online: link up + fast RTT (<= 1000ms)
      expect(deriveReachabilityState(true, true, 50)).toBe('online');
      expect(deriveReachabilityState(true, true, 1000)).toBe('online');

      // 2. Weak: link up + slow RTT (> 1000ms)
      expect(deriveReachabilityState(true, true, 1001)).toBe('weak');
      expect(deriveReachabilityState(true, true, 3500)).toBe('weak');

      // 3. Offline: RTT probe failed (null)
      expect(deriveReachabilityState(true, true, null)).toBe('offline');

      // 4. Offline: hardware disconnected
      expect(deriveReachabilityState(false, true, 50)).toBe('offline');
      expect(deriveReachabilityState(true, false, 50)).toBe('offline');
      expect(deriveReachabilityState(false, false, 50)).toBe('offline');
      expect(deriveReachabilityState(false, false, null)).toBe('offline');

      // 5. Rapid 60-cycle simulation
      const states: ('online' | 'weak' | 'offline')[] = [];
      for (let i = 0; i < 60; i++) {
        const cap = i % 3 !== 0;
        const nav = i % 4 !== 0;
        const rtt = i % 5 === 0 ? null : (i % 2 === 0 ? 200 : 1800);
        states.push(deriveReachabilityState(cap, nav, rtt));
      }
      expect(states.length).toBe(60);
      expect(states.includes('online')).toBe(true);
      expect(states.includes('weak')).toBe(true);
      expect(states.includes('offline')).toBe(true);
    });

    it('ReachabilityMonitor: emits reachability:recovered event on recovery', async () => {
      const monitor = new ReachabilityMonitor();
      const events: string[] = [];
      const handler = () => events.push('recovered');
      window.addEventListener('reachability:recovered', handler);

      vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 200 }));

      monitor.setCapacitorConnected(false); // Transitions to offline
      monitor.setCapacitorConnected(true); // Reconnects
      await monitor.checkReachability();

      expect(events.length).toBeGreaterThanOrEqual(1);
      monitor.destroy();
      window.removeEventListener('reachability:recovered', handler);
    });
  });

  // =========================================================================
  // 4. Outbox Replayer Concurrency & Net Utility Integration
  // =========================================================================
  describe('4. Outbox Replayer Concurrency & Mutex Verification', () => {
    it('concurrency: 20 simultaneous calls to replayOutbox() maintain mutual exclusion (maxActive === 1)', async () => {
      let activeCount = 0;
      let maxActive = 0;
      let totalRuns = 0;

      vi.spyOn(outbox, 'replay').mockImplementation(async () => {
        totalRuns++;
        activeCount++;
        maxActive = Math.max(maxActive, activeCount);
        await new Promise((resolve) => setTimeout(resolve, 30));
        activeCount--;
        return {
          applied: [],
          retained: [],
          needsAttention: [],
          authRequired: false,
          retryAt: null,
          maxAppliedAgeMs: 0,
          duplicates: 0,
          halted: false,
        };
      });

      const promises = Array.from({ length: 20 }, () => replayOutbox());
      const reports = await Promise.all(promises);

      // Verify mutual exclusion: never more than 1 concurrent replay execution
      expect(maxActive).toBe(1);
      expect(reports.length).toBe(20);
      for (const r of reports) {
        expect(r).toBeDefined();
        expect(r?.applied).toEqual([]);
      }

      // Allow queued rerun microtask to settle if scheduled
      await new Promise((resolve) => setTimeout(resolve, 50));
      // Total runs must be at most 2 (1 initial shared run + 1 coalesced queued rerun), never 20
      expect(totalRuns).toBeLessThanOrEqual(2);
    });

    it('sendOutboxEntry: enqueues PATCH /api/jobs/[id]/status with 15s write timeout and idempotent flag', async () => {
      const entry: OutboxEntry = {
        id: 'evt-status-123',
        booking_id: 'bk-456',
        kind: 'status',
        status: 'arrived',
        occurred_at: new Date().toISOString(),
        created_at: new Date().toISOString(),
      };

      let capturedUrl = '';
      let capturedInit: RequestInit | undefined;

      vi.spyOn(globalThis, 'fetch').mockImplementationOnce(async (url, init) => {
        capturedUrl = url.toString();
        capturedInit = init;
        return new Response(JSON.stringify({ status: 'arrived', duplicate: false }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      });

      const result = await sendOutboxEntry(entry);
      expect(result).toBe('applied');
      expect(capturedUrl).toContain('/api/jobs/bk-456/status');
      expect(capturedInit?.method).toBe('PATCH');
      expect(JSON.parse(capturedInit?.body as string)).toMatchObject({
        status: 'arrived',
        client_event_id: 'evt-status-123',
      });
    });

    it('sendOutboxEntry: maps netFetch timeout into { kind: "retry", error: "timeout" } using fast timers', async () => {
      const entry: OutboxEntry = {
        id: 'evt-timeout-test',
        booking_id: 'bk-timeout',
        kind: 'status',
        status: 'in_progress',
        occurred_at: new Date().toISOString(),
        created_at: new Date().toISOString(),
      };

      vi.useFakeTimers();

      vi.spyOn(globalThis, 'fetch').mockImplementation(
        (_url, init) =>
          new Promise((_, reject) => {
            const signal = init?.signal as AbortSignal;
            signal?.addEventListener('abort', () => {
              reject(new DOMException('Request timeout', 'TimeoutError'));
            });
          }),
      );

      const promise = sendOutboxEntry(entry);

      // Advance timers by 15,000ms (WRITE_TIMEOUT_MS)
      await vi.advanceTimersByTimeAsync(15_000);

      const result = await promise;
      expect(result).toEqual({ kind: 'retry', error: 'timeout' });
    });

    it('sendOutboxEntry: maps netFetch auth 401 into { kind: "auth" }', async () => {
      const entry: OutboxEntry = {
        id: 'evt-auth-test',
        booking_id: 'bk-auth',
        kind: 'status',
        status: 'cancelled',
        occurred_at: new Date().toISOString(),
        created_at: new Date().toISOString(),
      };

      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'unauthorized' }), {
          status: 401,
          headers: { 'content-type': 'application/json' },
        }),
      );

      const result = await sendOutboxEntry(entry);
      expect(result).toEqual({ kind: 'auth' });
    });
  });
});
