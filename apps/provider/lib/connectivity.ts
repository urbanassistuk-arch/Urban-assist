/**
 * apps/provider/lib/connectivity.ts
 *
 * Tri-state connectivity manager, reachability health probe, and React hook.
 * Merges @capacitor/network, navigator.onLine, and lightweight HEAD /api/health probes.
 */

import { useSyncExternalStore } from 'react';
import { Network, type ConnectionStatus } from '@capacitor/network';
import { App, type AppState } from '@capacitor/app';
import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { probeHealth as probeReachability, type ConnectivityState } from './reachability';

// One definition (reachability.ts); re-exported so existing importers keep working.
export type { ConnectivityState };

export interface ConnectivitySnapshot {
  state: ConnectivityState;
  rttMs: number | null;
  capacitorConnected: boolean;
  navigatorOnline: boolean;
  connectionType: string;
  lastCheckedAt: number;
}

export const DEFAULT_WEAK_RTT_THRESHOLD_MS = 1000;
export const HEALTH_PROBE_TIMEOUT_MS = 3500;
export const ONLINE_PROBE_INTERVAL_MS = 30_000;
export const WEAK_PROBE_INTERVAL_MS = 15_000;
export const OFFLINE_PROBE_INTERVAL_MS = 60_000;
export const CONNECTIVITY_CHANGED_EVENT = 'connectivity:changed';

/**
 * Pure derivation function matching E2E contracts in tests/e2e-provider-apk/support/contracts.ts
 */
export function deriveConnectivityState(
  capacitorConnected: boolean,
  navigatorOnline: boolean,
  healthRttMs: number | null,
  weakRttThresholdMs: number = DEFAULT_WEAK_RTT_THRESHOLD_MS,
): ConnectivityState {
  if (!capacitorConnected || !navigatorOnline || healthRttMs === null) {
    return 'offline';
  }
  if (healthRttMs > weakRttThresholdMs) {
    return 'weak';
  }
  return 'online';
}

/**
 * Lightweight HEAD probe to measure real round-trip latency to the server.
 */
export async function probeHealth(endpoint: string = '/api/health'): Promise<number | null> {
  const result = await probeReachability({
    baseUrl: endpoint.startsWith('http') ? new URL(endpoint).origin : '',
    timeoutMs: HEALTH_PROBE_TIMEOUT_MS,
  });
  return result.rttMs;
}

export class ConnectivityManager {
  private snapshot: ConnectivitySnapshot = {
    state: 'online',
    rttMs: 100,
    capacitorConnected: true,
    navigatorOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    connectionType: 'wifi',
    lastCheckedAt: Date.now(),
  };

  private listeners = new Set<(snapshot: ConnectivitySnapshot) => void>();
  private probeTimer: ReturnType<typeof setTimeout> | null = null;
  private isForeground = true;
  private isProbing = false;
  private initialized = false;
  private pluginHandles: Promise<PluginListenerHandle>[] = [];

  constructor() {
    if (typeof window !== 'undefined') {
      this.init();
    }
  }

  public setCapacitorConnected(connected: boolean) {
    this.snapshot = {
      ...this.snapshot,
      capacitorConnected: connected,
      state: !connected ? 'offline' : this.snapshot.state,
      lastCheckedAt: Date.now(),
    };
    this.notifyListeners();
    void this.probeNow();
  }

  public setSnapshot(partial: Partial<ConnectivitySnapshot>) {
    this.snapshot = {
      ...this.snapshot,
      ...partial,
      lastCheckedAt: Date.now(),
    };
    this.notifyListeners();
  }

  private init() {
    if (this.initialized) return;
    this.initialized = true;

    // 1. Initial snapshot seed
    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    this.snapshot = {
      ...this.snapshot,
      navigatorOnline: isOnline,
      state: isOnline ? 'online' : 'offline',
      lastCheckedAt: Date.now(),
    };

    // 2. Setup Capacitor Network listener
    if (typeof Capacitor !== 'undefined' && Capacitor.isNativePlatform()) {
      Network.getStatus()
        .then((status) => {
          this.handleNetworkStatusChange(status);
        })
        .catch(() => {});

      const netHandle = Network.addListener('networkStatusChange', (status) => {
        this.handleNetworkStatusChange(status);
      });
      this.pluginHandles.push(netHandle);

      // Setup Capacitor App lifecycle listener
      const appHandle = App.addListener('appStateChange', (state: AppState) => {
        this.handleAppStateChange(state.isActive);
      });
      this.pluginHandles.push(appHandle);
    }

    // 3. Setup standard Web listeners
    window.addEventListener('online', () => this.handleWebOnline(true));
    window.addEventListener('offline', () => this.handleWebOnline(false));

    document.addEventListener('visibilitychange', () => {
      this.handleAppStateChange(document.visibilityState === 'visible');
    });

    window.addEventListener('focus', () => {
      this.handleAppStateChange(true);
    });

    // 4. Initial probe execution
    void this.probeNow();
  }

  private handleNetworkStatusChange(status: ConnectionStatus) {
    this.snapshot = {
      ...this.snapshot,
      capacitorConnected: status.connected,
      connectionType: status.connectionType,
      state: !status.connected ? 'offline' : this.snapshot.state,
      lastCheckedAt: Date.now(),
    };
    this.notifyListeners();
    void this.probeNow();
  }

  private handleWebOnline(online: boolean) {
    const prevState = this.snapshot.state;
    const nextState = !online
      ? 'offline'
      : this.snapshot.capacitorConnected
        ? this.snapshot.rttMs && this.snapshot.rttMs > 1000
          ? 'weak'
          : 'online'
        : 'offline';

    this.snapshot = {
      ...this.snapshot,
      navigatorOnline: online,
      state: nextState,
      rttMs: !online ? null : (this.snapshot.rttMs ?? 50),
      lastCheckedAt: Date.now(),
    };

    if (prevState !== nextState) {
      this.emitStateChange(nextState, prevState, this.snapshot.rttMs);
    }

    this.notifyListeners();

    if (online) {
      void this.probeNow();
    }
  }

  private handleAppStateChange(isActive: boolean) {
    this.isForeground = isActive;
    if (isActive) {
      void this.probeNow();
    } else {
      this.clearProbeTimer();
    }
  }

  public async probeNow(): Promise<void> {
    if (this.isProbing) return;
    this.isProbing = true;

    try {
      const capConnected = this.snapshot.capacitorConnected;
      const navOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;

      let rtt: number | null = null;
      if (capConnected && navOnline) {
        rtt = await probeHealth();
      }

      const nextState = deriveConnectivityState(capConnected, navOnline, rtt);
      const prevState = this.snapshot.state;

      this.snapshot = {
        ...this.snapshot,
        navigatorOnline: navOnline,
        state: nextState,
        rttMs: rtt,
        lastCheckedAt: Date.now(),
      };

      if (prevState !== nextState) {
        this.emitStateChange(nextState, prevState, rtt);
      }
      this.notifyListeners();
    } finally {
      this.isProbing = false;
      this.scheduleNextProbe();
    }
  }

  private scheduleNextProbe() {
    this.clearProbeTimer();
    if (!this.isForeground) return;

    let delay = ONLINE_PROBE_INTERVAL_MS;
    if (this.snapshot.state === 'weak') {
      delay = WEAK_PROBE_INTERVAL_MS;
    } else if (this.snapshot.state === 'offline') {
      delay = OFFLINE_PROBE_INTERVAL_MS;
    }

    this.probeTimer = setTimeout(() => {
      void this.probeNow();
    }, delay);
  }

  private clearProbeTimer() {
    if (this.probeTimer) {
      clearTimeout(this.probeTimer);
      this.probeTimer = null;
    }
  }

  private emitStateChange(
    state: ConnectivityState,
    previousState: ConnectivityState,
    rttMs: number | null,
  ) {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(
      new CustomEvent(CONNECTIVITY_CHANGED_EVENT, {
        detail: { state, previousState, rttMs },
      }),
    );
  }

  private notifyListeners() {
    for (const listener of this.listeners) {
      try {
        listener(this.snapshot);
      } catch {
        // Prevent listener error from disrupting loop
      }
    }
  }

  public subscribe = (listener: (snapshot: ConnectivitySnapshot) => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  public getSnapshot = (): ConnectivitySnapshot => {
    if (typeof navigator !== 'undefined') {
      if (!navigator.onLine && this.snapshot.state !== 'offline') {
        this.snapshot = {
          ...this.snapshot,
          navigatorOnline: false,
          state: 'offline',
          rttMs: null,
          lastCheckedAt: Date.now(),
        };
      }
    }
    return this.snapshot;
  };

  // useSyncExternalStore compares snapshots by reference: a fresh object per
  // call reads as "changed" every render and React warns of an infinite loop.
  public getServerSnapshot = (): ConnectivitySnapshot => SERVER_SNAPSHOT;
}

const SERVER_SNAPSHOT: ConnectivitySnapshot = Object.freeze({
  state: 'online',
  rttMs: 50,
  capacitorConnected: true,
  navigatorOnline: true,
  connectionType: 'wifi',
  lastCheckedAt: 0,
});

export const connectivityManager = new ConnectivityManager();

/**
 * Main hook for React components.
 */
export function useConnectivity() {
  const snapshot = useSyncExternalStore(
    connectivityManager.subscribe,
    connectivityManager.getSnapshot,
    connectivityManager.getServerSnapshot,
  );

  return {
    state: snapshot.state,
    rttMs: snapshot.rttMs,
    isOnline: snapshot.state === 'online',
    isWeak: snapshot.state === 'weak',
    isOffline: snapshot.state === 'offline',
    connectionType: snapshot.connectionType,
    probe: () => connectivityManager.probeNow(),
  };
}
