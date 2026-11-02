// @vitest-environment jsdom
import { describe, expect, it, beforeEach, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import {
  deriveConnectivityState,
  probeHealth,
  connectivityManager,
  useConnectivity,
  CONNECTIVITY_CHANGED_EVENT,
} from './connectivity';

describe('connectivity.ts - Tri-state Connectivity Tracker', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('deriveConnectivityState', () => {
    it('returns online when hardware and web are connected and RTT is under threshold', () => {
      expect(deriveConnectivityState(true, true, 120)).toBe('online');
      expect(deriveConnectivityState(true, true, 1000)).toBe('online');
    });

    it('returns weak when hardware and web are connected but RTT exceeds threshold', () => {
      expect(deriveConnectivityState(true, true, 1001)).toBe('weak');
      expect(deriveConnectivityState(true, true, 1500)).toBe('weak');
    });

    it('returns offline when capacitor network is disconnected', () => {
      expect(deriveConnectivityState(false, true, 120)).toBe('offline');
    });

    it('returns offline when navigator online is false', () => {
      expect(deriveConnectivityState(true, false, 120)).toBe('offline');
    });

    it('returns offline when health probe fails (null RTT)', () => {
      expect(deriveConnectivityState(true, true, null)).toBe('offline');
    });

    it('respects custom weak threshold', () => {
      expect(deriveConnectivityState(true, true, 600, 500)).toBe('weak');
      expect(deriveConnectivityState(true, true, 400, 500)).toBe('online');
    });
  });

  describe('probeHealth', () => {
    it('returns measured RTT when endpoint responds with 200 OK', async () => {
      vi.spyOn(globalThis, 'fetch').mockImplementationOnce(async () => {
        return new Response(null, { status: 200 });
      });

      const rtt = await probeHealth('/api/health');
      expect(rtt).not.toBeNull();
      expect(rtt).toBeGreaterThanOrEqual(1);
    });

    it('returns null when endpoint returns 500 server error', async () => {
      vi.spyOn(globalThis, 'fetch').mockImplementationOnce(async () => {
        return new Response(null, { status: 500 });
      });

      const rtt = await probeHealth('/api/health');
      expect(rtt).toBeNull();
    });

    it('returns null when fetch throws network error', async () => {
      vi.spyOn(globalThis, 'fetch').mockImplementationOnce(async () => {
        throw new Error('Network failure');
      });

      const rtt = await probeHealth('/api/health');
      expect(rtt).toBeNull();
    });
  });

  describe('ConnectivityManager and useConnectivity hook', () => {
    it('emits connectivity:changed custom event on state change', async () => {
      let eventDetail: unknown = null;
      const listener = (e: Event) => {
        eventDetail = (e as CustomEvent).detail;
      };
      window.addEventListener(CONNECTIVITY_CHANGED_EVENT, listener);

      vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
        return new Response(null, { status: 200 });
      });

      await connectivityManager.probeNow();
      window.removeEventListener(CONNECTIVITY_CHANGED_EVENT, listener);
      expect(eventDetail).toBeDefined();
    });

    it('provides reactive connectivity state via useConnectivity hook', () => {
      const { result } = renderHook(() => useConnectivity());
      expect(result.current).toHaveProperty('state');
      expect(result.current).toHaveProperty('isOnline');
      expect(result.current).toHaveProperty('isWeak');
      expect(result.current).toHaveProperty('isOffline');
      expect(typeof result.current.probe).toBe('function');
    });
  });
});
