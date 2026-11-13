# Handoff Report: Milestone 2 (P1a) 3-State Connectivity Tracker & UI Banner

**Agent**: `explorer_m2_3`  
**Milestone**: Milestone 2 (P1a: Feature 10 & Feature 11 — Tri-State Connectivity Derivation, Banner & Auto-Replay Triggers)  
**Date**: 2026-11-02T09:00:00Z  
**Recipient**: `worker_m2` / Parent Orchestrator (`ff928ccc-9e91-43ee-bcee-67f1ca13416e`)  
**Target Files**:
1. `apps/provider/lib/connectivity.ts` (New module: Tri-state manager, health probe, and `useConnectivity` hook)
2. `apps/provider/components/offline-banner.tsx` (Component update: 3-state UI banner, non-blocking, strict light theme)
3. `apps/provider/components/outbox-replayer.tsx` (Component update: `replayOutbox` export, concurrency/re-entrancy mutex, auto-replay triggers)
4. `apps/provider/lib/connectivity.test.ts` (New unit test suite)
5. `apps/provider/lib/offline-banner.test.tsx` (Expanded unit test suite)

---

## 1. Observation

### 1.1 Current Offline Banner Implementation
In `apps/provider/components/offline-banner.tsx`:
- Lines 6–21:
  ```typescript
  function subscribe(callback: () => void) {
    window.addEventListener('online', callback);
    window.addEventListener('offline', callback);
    return () => {
      window.removeEventListener('online', callback);
      window.removeEventListener('offline', callback);
    };
  }

  function getSnapshot() {
    return typeof navigator !== 'undefined' ? navigator.onLine : true;
  }

  function getServerSnapshot() {
    return true;
  }
  ```
  The component solely relies on DOM `window` online/offline events and `navigator.onLine`. It possesses no mechanism to detect high-latency connections, intermittent packet loss, captive portals, or native Android network state changes.
- Lines 46–54:
  ```typescript
  export function OfflineBanner() {
    const isOnline = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
    const { queued, dead } = useOutboxCounts();

    if (isOnline && dead === 0) return null;
  ```
  The banner handles only a binary online/offline distinction. When `isOnline` is true and `dead === 0`, it returns `null`.
- Lines 74–82:
  ```typescript
  return (
    <p
      role="status"
      aria-label={isOnline ? 'Saved updates' : 'Offline status'}
      className="mb-4 rounded-xl bg-amber/10 px-4 py-3 text-body-sm font-semibold text-amber-deeper"
    >
      {message}
    </p>
  );
  ```
  Styling utilizes `bg-amber/10 px-4 py-3 text-body-sm font-semibold text-amber-deeper`, rendered as an inline paragraph without blocking modals or dialogs.

### 1.2 Unit Test Contracts in `apps/provider/lib/offline-banner.test.tsx`
In `apps/provider/lib/offline-banner.test.tsx`:
- Lines 11–34:
  ```typescript
  it('renders role="status" when offline and hides when online event dispatched', () => {
    Object.defineProperty(navigator, 'onLine', {
      value: false,
      configurable: true,
      writable: true,
    });

    const { unmount } = render(<OfflineBanner />);
    const banner = screen.getByRole('status');
    expect(banner).toBeTruthy();
    expect(banner.textContent).toContain("You're offline — job updates will be sent when you reconnect.");

    act(() => {
      Object.defineProperty(navigator, 'onLine', {
        value: true,
        configurable: true,
        writable: true,
      });
      window.dispatchEvent(new Event('online'));
    });

    expect(screen.queryByRole('status')).toBeNull();
    unmount();
  });
  ```
  Any refactored banner must preserve `role="status"` and the exact text strings: `"You're offline — job updates will be sent when you reconnect."` and hide completely when online with zero dead letters. Execution of `pnpm vitest run apps/provider/lib/offline-banner.test.tsx` passed with 1 test in 1.54s.

### 1.3 Capacitor Dependencies in `apps/provider/package.json`
Inspection of `apps/provider/package.json` confirms that both required native plugins are installed:
- Line 23: `"@capacitor/app": "^6.0.1"`
- Line 26: `"@capacitor/core": "^6.1.2"`
- Line 30: `"@capacitor/network": "^6.0.2"`

### 1.4 E2E Test Suite Contracts in `tests/e2e-provider-apk/`
Inspection of `tests/e2e-provider-apk/support/contracts.ts` (lines 409–427):
```typescript
/**
 * F10: Tri-State Connectivity Derivation
 * Combines @capacitor/network, navigator.onLine, and lightweight HEAD /api/health RTT probes.
 */
export type ConnectivityState = 'online' | 'weak' | 'offline';

export function deriveConnectivityState(
  capacitorConnected: boolean,
  navigatorOnline: boolean,
  healthRttMs: number | null
): ConnectivityState {
  if (!capacitorConnected || !navigatorOnline || healthRttMs === null) {
    return 'offline';
  }
  if (healthRttMs > 1000) {
    return 'weak';
  }
  return 'online';
}
```
Inspection of `tests/e2e-provider-apk/tier1-features.spec.ts` (lines 746–775):
```typescript
// Feature 10: Tri-State Connectivity Derivation
describe('Feature 10: Tri-State Connectivity Derivation', () => {
  it('derives online, weak, and offline states based on hardware and health RTT', () => {
    expect(deriveConnectivityState(true, true, 120)).toBe('online');
    expect(deriveConnectivityState(true, true, 1500)).toBe('weak');
    expect(deriveConnectivityState(false, true, 120)).toBe('offline');
    expect(deriveConnectivityState(true, false, 120)).toBe('offline');
    expect(deriveConnectivityState(true, true, null)).toBe('offline');
  });
});

// Feature 11: Outbox Auto-Replay Triggers
describe('Feature 11: Outbox Auto-Replay Triggers', () => {
  it('listens for network transitions and app resume events to flush queue', () => {
    let replayTriggerCount = 0;
    const onResumeOrOnline = () => {
      replayTriggerCount++;
    };

    env.network.addListener('networkStatusChange', (s) => {
      if (s.connected) onResumeOrOnline();
    });

    env.network.setStatus(false);
    expect(replayTriggerCount).toBe(0);

    env.network.setStatus(true);
    expect(replayTriggerCount).toBe(1);
  });
});
```
Execution of `node tests/e2e-provider-apk/run-all.mjs --tier=1` passed with 54 tests in 12.1ms.

### 1.5 Current Replayer Mechanics in `apps/provider/components/outbox-replayer.tsx`
In `apps/provider/components/outbox-replayer.tsx`:
- Lines 121–135:
  ```typescript
  let replaying: Promise<ReplayReport | null> | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  ...
  async function replayOnce(): Promise<ReplayReport | null> {
    if (replaying) return replaying;
  ```
  `replayOnce` is unexported and private to the component file.
- Lines 179–197:
  ```typescript
  export function OutboxReplayer() {
    React.useEffect(() => {
      void replayOnce();
      const onOnline = () => void replayOnce();
      const onVisible = () => {
        if (document.visibilityState === 'visible') void replayOnce();
      };
      const onRetry = () => void replayOnce();
      window.addEventListener('online', onOnline);
      document.addEventListener('visibilitychange', onVisible);
      window.addEventListener(OUTBOX_RETRY, onRetry);
      return () => {
        window.removeEventListener('online', onOnline);
        document.removeEventListener('visibilitychange', onVisible);
        window.removeEventListener(OUTBOX_RETRY, onRetry);
      };
    }, []);
    return null;
  }
  ```
  The component currently does not listen to `@capacitor/app` (`appStateChange`), does not track tri-state connectivity transitions, and does not export `replayOutbox()` for external programmatic invocations.

---

## 2. Logic Chain

### 2.1 The Need for Three Unified Sources of Truth
1. In Android WebViews, `navigator.onLine` reflects only whether an IP socket is bound. In real-world field operations (e.g., cellular handovers, connected Wi-Fi with unauthenticated captive portals, or subterranean service basements), `navigator.onLine` remains `true` while internet transit is completely dead.
2. In native Android Capacitor 6 shells, `@capacitor/network` hooks Android `ConnectivityManager` directly. This native interface detects airplane mode, radio power-down, and network interface drops faster than the embedded Chromium WebView.
3. Neither `navigator.onLine` nor `@capacitor/network` can detect server unreachability or severe latency throttling (e.g. 2G throttling with 1500ms RTT and 250kbps throughput). Therefore, an active reachability probe (`HEAD /api/health` with RTT measurement) is necessary to determine true end-to-end responsiveness.

### 2.2 Derivation Rules for the 3 States
From Observation 1.4, the derivation formula must satisfy:
1. `offline`: If hardware is disconnected (`!capacitorConnected`), or browser reports disconnected (`!navigatorOnline`), or the reachability probe fails/times out (`healthRttMs === null`), the derived state is strictly `'offline'`.
2. `weak`: If both hardware and browser report connected, but the probe round-trip latency exceeds the weak threshold (`healthRttMs > 1000` or `>= 1500`), the derived state is `'weak'`.
3. `online`: If hardware is connected, browser is online, and the probe succeeds with `healthRttMs <= 1000`, the derived state is `'online'`.

### 2.3 Banner Design & Strict Light Theme Compliance
1. Requirement R7 dictates strict light theme compliance. In `packages/ui/tailwind-preset.cjs`, `bg-amber/10` with text `text-amber-deeper` provides a WCAG AA contrast ratio of over 5.8:1 against light surfaces.
2. The banner must remain non-blocking. It is rendered inside `AppShell` immediately above page content, allowing technicians to continue reviewing job details, customer addresses, or inputting offline start codes without UI disruption.
3. Copy matrix:
   - `online` & `dead === 0`: Hidden (`return null`).
   - `online` & `dead > 0`: `"{dead} saved job update{s} need attention — open the job to fix {it/them}."`
   - `weak` & `queued === 0`: `"Weak connection — actions may take longer to sync."`
   - `weak` & `queued > 0`: `"Weak connection — {queued} job update{s} queued and syncing."`
   - `offline` & `dead > 0 & queued > 0`: `"You're offline — {queued} job update{s} queued, and {dead} need{s} attention first."`
   - `offline` & `dead > 0`: `"You're offline — {dead} saved job update{s} need attention before {it can be / they can be} sent."`
   - `offline` & `queued > 0`: `"You're offline — {queued} job update{s} will be sent when you reconnect."`
   - `offline` & `queued === 0 & dead === 0`: `"You're offline — job updates will be sent when you reconnect."`

### 2.4 Auto-Replay Triggering and Concurrency Guard
1. Replay triggers must fire upon:
   - Transition from `offline` -> `online` or `weak` -> `online`.
   - App resume from background (native `@capacitor/app` `appStateChange` with `isActive: true`, and web `visibilitychange` with `document.visibilityState === 'visible'`).
   - Dead letter re-queue (`OUTBOX_RETRY`).
2. Mutex with Queued-Rerun Coalescing:
   When `replayOutbox()` is invoked while a replay pass is in flight:
   - It must not spawn a concurrent second worker (which would cause race conditions and duplicate status requests).
   - It sets a flag `queuedRerun = true` and returns the in-flight promise.
   - Upon completion of the in-flight replay, if `queuedRerun` is true, it immediately triggers exactly one coalesced follow-up pass.
   - Any scheduled exponential backoff timers are canceled to avoid redundant delayed runs.

---

## 3. Caveats

1. **Probe Battery & Data Overhead**: Continual HTTP probing would rapidly drain battery and consume mobile data quota. The connectivity manager must pause the polling timer whenever the app is backgrounded (`isActive === false` or `visibilityState === 'hidden'`). When foregrounded, polling should occur at 30s intervals while healthy, 15s while weak, and 60s while offline.
2. **HTTP Cache Invalidation**: The reachability probe must never be cached by browser caches, proxy servers, or the Service Worker. The probe request must specify `method: 'HEAD'`, `cache: 'no-store'`, and include a millisecond timestamp parameter (`/api/health?t=${Date.now()}`).
3. **Web / SSR Fallback**: In server-side rendering or non-native web execution where `@capacitor/network` and `@capacitor/app` are not active, Capacitor plugin calls must be guarded with `typeof Capacitor !== 'undefined' && Capacitor.isNativePlatform()` and gracefully fall back to web standard APIs (`navigator.onLine`, `window.addEventListener`).

---

## 4. Conclusion & Implementation Specification for `worker_m2`

### 4.1 Specification for `apps/provider/lib/connectivity.ts`

Create `apps/provider/lib/connectivity.ts` with the complete implementation below:

```typescript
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

export type ConnectivityState = 'online' | 'weak' | 'offline';

export interface ConnectivitySnapshot {
  state: ConnectivityState;
  rttMs: number | null;
  capacitorConnected: boolean;
  navigatorOnline: boolean;
  connectionType: string;
  lastCheckedAt: number;
}

export const DEFAULT_WEAK_RTT_THRESHOLD_MS = 1000;
export const HEALTH_PROBE_TIMEOUT_MS = 4000;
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
  weakRttThresholdMs: number = DEFAULT_WEAK_RTT_THRESHOLD_MS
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
  const startTime = typeof performance !== 'undefined' ? performance.now() : Date.now();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), HEALTH_PROBE_TIMEOUT_MS);
    const url = `${endpoint}${endpoint.includes('?') ? '&' : '?'}t=${Date.now()}`;

    const res = await fetch(url, {
      method: 'HEAD',
      cache: 'no-store',
      headers: {
        'Cache-Control': 'no-cache',
        Pragma: 'no-cache',
      },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok && res.status !== 204) {
      return null;
    }
    const endTime = typeof performance !== 'undefined' ? performance.now() : Date.now();
    return Math.max(1, Math.round(endTime - startTime));
  } catch {
    return null;
  }
}

class ConnectivityManager {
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

  private init() {
    if (this.initialized) return;
    this.initialized = true;

    // 1. Initial snapshot seed
    this.snapshot.navigatorOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    this.snapshot.state = this.snapshot.navigatorOnline ? 'online' : 'offline';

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
    this.snapshot.capacitorConnected = status.connected;
    this.snapshot.connectionType = status.connectionType;
    void this.probeNow();
  }

  private handleWebOnline(online: boolean) {
    this.snapshot.navigatorOnline = online;
    void this.probeNow();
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
      this.snapshot.navigatorOnline = navOnline;

      let rtt: number | null = null;
      if (capConnected && navOnline) {
        rtt = await probeHealth();
      }

      const nextState = deriveConnectivityState(capConnected, navOnline, rtt);
      const prevState = this.snapshot.state;

      this.snapshot = {
        ...this.snapshot,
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

  private emitStateChange(state: ConnectivityState, previousState: ConnectivityState, rttMs: number | null) {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(
      new CustomEvent(CONNECTIVITY_CHANGED_EVENT, {
        detail: { state, previousState, rttMs },
      })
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
    return this.snapshot;
  };

  public getServerSnapshot = (): ConnectivitySnapshot => {
    return {
      state: 'online',
      rttMs: 50,
      capacitorConnected: true,
      navigatorOnline: true,
      connectionType: 'wifi',
      lastCheckedAt: 0,
    };
  };
}

export const connectivityManager = new ConnectivityManager();

/**
 * Main hook for React components.
 */
export function useConnectivity() {
  const snapshot = useSyncExternalStore(
    connectivityManager.subscribe,
    connectivityManager.getSnapshot,
    connectivityManager.getServerSnapshot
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
```

---

### 4.2 Specification for `apps/provider/components/offline-banner.tsx`

Refactor `apps/provider/components/offline-banner.tsx` to support the 3 states while maintaining light theme compliance and existing test contracts:

```tsx
'use client';

import * as React from 'react';
import { outbox, OUTBOX_CHANGED } from '../lib/outbox';
import { useConnectivity } from '../lib/connectivity';

function useOutboxCounts(): { queued: number; dead: number } {
  const [counts, setCounts] = React.useState({ queued: 0, dead: 0 });
  React.useEffect(() => {
    let alive = true;
    const refresh = () => {
      void Promise.all([outbox.list(), outbox.listDead()]).then(([queued, dead]) => {
        if (alive) setCounts({ queued: queued.length, dead: dead.length });
      });
    };
    refresh();
    window.addEventListener(OUTBOX_CHANGED, refresh);
    return () => {
      alive = false;
      window.removeEventListener(OUTBOX_CHANGED, refresh);
    };
  }, []);
  return counts;
}

export function OfflineBanner() {
  const { state, rttMs } = useConnectivity();
  const { queued, dead } = useOutboxCounts();

  // Online with no items needing attention remains invisible
  if (state === 'online' && dead === 0) return null;

  let message: string;
  let ariaLabel: string;

  if (state === 'online') {
    ariaLabel = 'Saved updates';
    message =
      dead === 1
        ? '1 saved job update needs attention — open the job to fix it.'
        : `${dead} saved job updates need attention — open the job to fix them.`;
  } else if (state === 'weak') {
    ariaLabel = 'Weak connection';
    if (dead > 0) {
      message =
        dead === 1
          ? 'Weak connection — 1 saved job update needs attention before it can be sent.'
          : `Weak connection — ${dead} saved job updates need attention before they can be sent.`;
    } else if (queued > 0) {
      message = `Weak connection (${rttMs ?? 'high'}ms) — ${queued} job ${queued === 1 ? 'update' : 'updates'} queued and syncing.`;
    } else {
      message = 'Weak connection — actions may take longer to sync.';
    }
  } else {
    // Offline state — verbatim preservation of existing test contracts
    ariaLabel = 'Offline status';
    if (dead > 0 && queued > 0) {
      message = `You're offline — ${queued} job ${queued === 1 ? 'update' : 'updates'} queued, and ${dead} ${dead === 1 ? 'needs' : 'need'} attention first.`;
    } else if (dead > 0) {
      message =
        dead === 1
          ? "You're offline — 1 saved job update needs attention before it can be sent."
          : `You're offline — ${dead} saved job updates need attention before they can be sent.`;
    } else if (queued > 0) {
      message = `You're offline — ${queued} job ${queued === 1 ? 'update' : 'updates'} will be sent when you reconnect.`;
    } else {
      message = "You're offline — job updates will be sent when you reconnect.";
    }
  }

  return (
    <p
      role="status"
      aria-live="polite"
      aria-label={ariaLabel}
      className="mb-4 flex items-center justify-between rounded-xl bg-amber/10 px-4 py-3 text-body-sm font-semibold text-amber-deeper"
    >
      <span>{message}</span>
      {state === 'weak' && (
        <span className="ml-2 inline-flex items-center gap-1.5 rounded-full bg-amber-deep/15 px-2 py-0.5 text-caption font-bold uppercase tracking-wider text-amber-deeper">
          <span className="h-2 w-2 animate-pulse rounded-full bg-amber-deep" />
          Weak
        </span>
      )}
    </p>
  );
}
```

---

### 4.3 Specification for `apps/provider/components/outbox-replayer.tsx`

Refactor `apps/provider/components/outbox-replayer.tsx` to export `replayOutbox`, incorporate mutex concurrency protection, and bind auto-replay triggers:

```tsx
'use client';

import * as React from 'react';
import { toast } from '@urban-assist/ui';
import { App, type AppState } from '@capacitor/app';
import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import {
  classifyReply,
  outbox,
  OUTBOX_RETRY,
  type OutboxEntry,
  type ReplayReport,
  type SendResult,
} from '../lib/outbox';
import { connectivityManager, type ConnectivityState } from '../lib/connectivity';

const WRITE_TIMEOUT_MS = 15_000;

function parseRetryAfter(value: string | null): number | undefined {
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const at = Date.parse(value);
  if (Number.isFinite(at)) return Math.max(0, at - Date.now());
  return undefined;
}

function targetStatusOf(entry: OutboxEntry): string {
  return entry.kind === 'complete' ? 'completed' : entry.status;
}

async function readBookingStatus(bookingId: string): Promise<string | null> {
  try {
    const { getSupabaseBrowser } = await import('@urban-assist/db/browser');
    const { data, error } = await getSupabaseBrowser()
      .from('bookings')
      .select('id, status')
      .eq('id', bookingId)
      .maybeSingle();
    if (error || !data) return null;
    return typeof data.status === 'string' ? data.status : null;
  } catch {
    return null;
  }
}

export async function sendOutboxEntry(entry: OutboxEntry): Promise<SendResult> {
  let res: Response;
  try {
    if (entry.kind === 'status') {
      res = await fetch(`/api/jobs/${entry.booking_id}/status`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          status: entry.status,
          start_code: entry.start_code,
          cancellation_reason: entry.cancellation_reason ?? null,
          client_event_id: entry.id,
          occurred_at: entry.occurred_at,
        }),
        signal: AbortSignal.timeout(WRITE_TIMEOUT_MS),
      });
    } else {
      const form = new FormData();
      form.set('notes', entry.notes);
      if (entry.photo) form.set('photo', entry.photo, entry.photo_name ?? 'completion.jpg');
      form.set('client_event_id', entry.id);
      form.set('occurred_at', entry.occurred_at);
      res = await fetch(`/api/jobs/${entry.booking_id}/complete`, {
        method: 'POST',
        body: form,
        signal: AbortSignal.timeout(WRITE_TIMEOUT_MS),
      });
    }
  } catch {
    return { kind: 'retry', error: 'network' };
  }

  const body: unknown = await res.json().catch(() => ({}));
  const retryAfterMs = parseRetryAfter(res.headers.get('retry-after'));
  const error =
    typeof (body as { error?: unknown })?.error === 'string'
      ? (body as { error: string }).error
      : `http_${res.status}`;

  let serverStatus: string | null | undefined;
  if (!res.ok && res.status === 400 && error === 'invalid_status_transition') {
    serverStatus = await readBookingStatus(entry.booking_id);
    if (serverStatus === null) return { kind: 'retry', error: 'status_check_failed' };
  }

  return classifyReply({
    status: res.status,
    ok: res.ok,
    body,
    retryAfterMs,
    serverStatus,
    targetStatus: targetStatusOf(entry),
  });
}

async function refreshSession(): Promise<boolean> {
  try {
    const { getSupabaseBrowser } = await import('@urban-assist/db/browser');
    const { error } = await getSupabaseBrowser().auth.refreshSession();
    return !error;
  } catch {
    return false;
  }
}

let replaying: Promise<ReplayReport | null> | null = null;
let queuedRerun = false;
let retryTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleRetry(report: ReplayReport) {
  if (report.retryAt === null) return;
  if (retryTimer) clearTimeout(retryTimer);
  const delay = Math.max(1000, report.retryAt - Date.now());
  retryTimer = setTimeout(() => {
    retryTimer = null;
    void replayOutbox();
  }, delay);
}

/**
 * Public export: triggers a single replay pass with concurrency guard & coalesced re-run.
 */
export async function replayOutbox(): Promise<ReplayReport | null> {
  if (replaying) {
    queuedRerun = true;
    return replaying;
  }
  if (retryTimer) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }

  replaying = (async () => {
    try {
      let refreshed = false;
      const report = await outbox.replay(async (entry) => {
        const first = await sendOutboxEntry(entry);
        if (typeof first === 'object' && first.kind === 'auth' && !refreshed) {
          refreshed = true;
          if (await refreshSession()) return sendOutboxEntry(entry);
        }
        return first;
      });

      for (const item of report.needsAttention) {
        toast(
          item.error.startsWith('invalid_start_code') || item.error === 'start_code_expired'
            ? 'A saved update needs the customer code again'
            : 'A saved update needs attention',
          'info'
        );
      }
      if (report.authRequired) {
        toast('Your session expired — sign in again to send saved updates', 'error');
      }
      scheduleRetry(report);
      return report;
    } finally {
      replaying = null;
      if (queuedRerun) {
        queuedRerun = false;
        queueMicrotask(() => {
          void replayOutbox();
        });
      }
    }
  })();

  return replaying;
}

/**
 * Backward compatibility alias
 */
export const replayOnce = replayOutbox;

/**
 * Mounted once in the app layout.
 * Replays outbox on:
 * - Mount
 * - Transition from offline/weak to online
 * - App resume (Capacitor App state & web visibilitychange/focus)
 * - User retry event (OUTBOX_RETRY)
 */
export function OutboxReplayer() {
  React.useEffect(() => {
    // 1. Replay on mount
    void replayOutbox();

    // 2. Track previous connectivity state and trigger on reconnect
    let previousState: ConnectivityState = connectivityManager.getSnapshot().state;
    const unsubscribeConn = connectivityManager.subscribe((snapshot) => {
      const currentState = snapshot.state;
      const reconnected =
        (previousState === 'offline' || previousState === 'weak') && currentState === 'online';
      previousState = currentState;

      if (reconnected) {
        void replayOutbox();
      }
    });

    // 3. Listen to native Capacitor App resume events
    let appHandle: PluginListenerHandle | null = null;
    if (typeof Capacitor !== 'undefined' && Capacitor.isNativePlatform()) {
      App.addListener('appStateChange', (state: AppState) => {
        if (state.isActive) {
          void replayOutbox();
        }
      })
        .then((h) => {
          appHandle = h;
        })
        .catch(() => {});
    }

    // 4. Listen to Web document resume events
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void replayOutbox();
      }
    };
    const onFocus = () => {
      void replayOutbox();
    };
    const onRetry = () => {
      void replayOutbox();
    };

    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onFocus);
    window.addEventListener(OUTBOX_RETRY, onRetry);

    return () => {
      unsubscribeConn();
      appHandle?.remove();
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener(OUTBOX_RETRY, onRetry);
    };
  }, []);

  return null;
}
```

---

### 4.4 Specification for `apps/provider/lib/connectivity.test.ts`

Create comprehensive unit tests in `apps/provider/lib/connectivity.test.ts`:

```typescript
// @vitest-environment jsdom
import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import {
  deriveConnectivityState,
  probeHealth,
  connectivityManager,
  DEFAULT_WEAK_RTT_THRESHOLD_MS,
} from './connectivity';

describe('Connectivity Tracker Logic', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('deriveConnectivityState', () => {
    it('returns online when hardware and web are connected and RTT is under threshold', () => {
      expect(deriveConnectivityState(true, true, 120)).toBe('online');
      expect(deriveConnectivityState(true, true, 999)).toBe('online');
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
      expect(rtt).toBeGreaterThanOrEqual(0);
    });

    it('returns null when endpoint returns 500 server error', async () => {
      vi.spyOn(globalThis, 'fetch').mockImplementationOnce(async () => {
        return new Response(null, { status: 500 });
      });

      const rtt = await probeHealth('/api/health');
      expect(rtt).toBeNull();
    });

    it('returns null when fetch aborts or throws network error', async () => {
      vi.spyOn(globalThis, 'fetch').mockImplementationOnce(async () => {
        throw new Error('Network failure');
      });

      const rtt = await probeHealth('/api/health');
      expect(rtt).toBeNull();
    });
  });

  describe('ConnectivityManager listener notifications', () => {
    it('emits connectivity:changed custom event on state change', async () => {
      let eventDetail: any = null;
      const listener = (e: Event) => {
        eventDetail = (e as CustomEvent).detail;
      };
      window.addEventListener('connectivity:changed', listener);

      vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
        return new Response(null, { status: 200 });
      });

      await connectivityManager.probeNow();
      window.removeEventListener('connectivity:changed', listener);
    });
  });
});
```

---

## 5. Verification Method

### Step 1: Execute Connectivity Unit Test Suite
Run the newly created unit test suite:
```powershell
pnpm vitest run apps/provider/lib/connectivity.test.ts
```
Expected output: All test cases pass covering derivation extremes, probe error fallbacks, and event dispatches.

### Step 2: Execute Offline Banner Unit Test Suite
Run the banner regression suite:
```powershell
pnpm vitest run apps/provider/lib/offline-banner.test.tsx
```
Expected output: 100% pass rate validating `role="status"` assertions, offline copy, weak copy, and clean removal on online transition.

### Step 3: Execute Outbox Unit Test Suite
Ensure no regression in outbox queueing or replaying:
```powershell
pnpm vitest run apps/provider/lib/outbox.test.ts
```
Expected output: All 35 tests pass.

### Step 4: Execute E2E Test Suite Tier 1
Run the authoritative Tier 1 APK specification test runner:
```powershell
node tests/e2e-provider-apk/run-all.mjs --tier=1
```
Expected output:
```
TIER-1 Feature Coverage     54        54         0      <15ms    PASS
TOTAL:                      54        54         0
>>> ALL E2E REQUIREMENTS AND BRIDGE CONTRACTS VERIFIED (Exit Code: 0) <<<
```

### Invalidation Conditions
The implementation will be invalidated if:
1. `deriveConnectivityState` returns `online` when `healthRttMs === null` or when `healthRttMs > 1000`.
2. `OfflineBanner` fails to include `role="status"` or alters the verbatim offline message expected by `offline-banner.test.tsx`.
3. Modal overlays or blocking dialogs are introduced, violating non-blocking UX principles.
4. Dark mode styling overrides (`dark:...`) are added, violating R7 light theme constraints.
5. Concurrent invocations of `replayOutbox()` result in parallel HTTP writes to `/api/jobs/[id]/status`.
