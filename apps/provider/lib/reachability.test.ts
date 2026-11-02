// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  deriveConnectivityState,
  probeHealth,
  ReachabilityMonitor,
  DEFAULT_PROBE_TIMEOUT_MS,
  WEAK_RTT_THRESHOLD_MS,
} from './reachability';

describe('reachability.ts', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('deriveConnectivityState contract', () => {
    it('strictly satisfies Tier 1 Feature 10 assertions', () => {
      expect(DEFAULT_PROBE_TIMEOUT_MS).toBe(3500);
      expect(WEAK_RTT_THRESHOLD_MS).toBe(1000);

      expect(deriveConnectivityState(true, true, 120)).toBe('online');
      expect(deriveConnectivityState(true, true, 1000)).toBe('online');
      expect(deriveConnectivityState(true, true, 1001)).toBe('weak');
      expect(deriveConnectivityState(true, true, 1500)).toBe('weak');
      expect(deriveConnectivityState(false, true, 120)).toBe('offline');
      expect(deriveConnectivityState(true, false, 120)).toBe('offline');
      expect(deriveConnectivityState(true, true, null)).toBe('offline');
      expect(deriveConnectivityState(false, false, null)).toBe('offline');
    });
  });

  describe('probeHealth', () => {
    it('measures RTT and returns ok when HEAD request succeeds', async () => {
      global.fetch = vi.fn().mockImplementation(async (url: string, init: RequestInit) => {
        expect(init.method).toBe('HEAD');
        expect(init.cache).toBe('no-store');
        expect(init.headers).toHaveProperty('Cache-Control');
        expect(url).toContain('/api/health?_t=');
        return new Response(null, { status: 200 });
      });

      const result = await probeHealth({ force: true });
      expect(result.ok).toBe(true);
      expect(typeof result.rttMs).toBe('number');
      expect(result.rttMs).toBeGreaterThanOrEqual(1);
    });

    it('deduplicates concurrent probes via single-flight sharing', async () => {
      let callCount = 0;
      global.fetch = vi.fn().mockImplementation(async () => {
        callCount++;
        await new Promise((r) => setTimeout(r, 20));
        return new Response(null, { status: 200 });
      });

      const [r1, r2, r3] = await Promise.all([
        probeHealth({ force: true }),
        probeHealth({ force: true }),
        probeHealth({ force: true }),
      ]);
      expect(callCount).toBe(1);
      expect(r1.ok).toBe(true);
      expect(r2.ok).toBe(true);
      expect(r3.ok).toBe(true);
    });

    it('handles network failure gracefully without throwing', async () => {
      global.fetch = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));

      const result = await probeHealth({ force: true });
      expect(result.ok).toBe(false);
      expect(result.rttMs).toBeNull();
      expect(result.error).toBe('network_error');
    });

    it('handles server 500 error gracefully', async () => {
      global.fetch = vi.fn().mockResolvedValue(new Response('Internal Error', { status: 500 }));

      const result = await probeHealth({ force: true });
      expect(result.ok).toBe(false);
      expect(result.rttMs).toBeNull();
      expect(result.error).toBe('http_error');
    });

    it('handles hardware offline without calling fetch', async () => {
      const origOnline = navigator.onLine;
      Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });

      const fetchSpy = vi.fn();
      global.fetch = fetchSpy;

      const result = await probeHealth({ force: false });
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(result.ok).toBe(false);
      expect(result.error).toBe('hardware_offline');

      Object.defineProperty(navigator, 'onLine', { value: origOnline, configurable: true });
    });
  });

  describe('ReachabilityMonitor', () => {
    it('emits reachability:recovered event when transitioning to online', async () => {
      const monitor = new ReachabilityMonitor();
      const eventSpy = vi.fn();
      window.addEventListener('reachability:recovered', eventSpy);

      // Simulate recovery
      global.fetch = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
      monitor.setCapacitorConnected(false); // sets offline
      monitor.setCapacitorConnected(true); // restores
      await monitor.checkReachability();

      expect(eventSpy).toHaveBeenCalled();
      monitor.destroy();
      window.removeEventListener('reachability:recovered', eventSpy);
    });
  });
});
