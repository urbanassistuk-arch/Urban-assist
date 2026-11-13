# Handoff Report: Health Route & Reachability Probe Architecture (Milestone 2 / P1a)

**Agent**: `explorer_m2_2`  
**Milestone**: Milestone 2 (P1a Centralized Net Utility & Connectivity Banner)  
**Date**: 2026-11-02T08:55:00Z  
**Recipient**: `worker_m2` / Parent Orchestrator (`ff928ccc-9e91-43ee-bcee-67f1ca13416e`)  
**Artifacts Designed**:
- `apps/provider/app/api/health/route.ts` (Zero-overhead, 0-DB health probe endpoint)
- `apps/provider/lib/reachability.ts` (Client-side RTT probe, tri-state derivation, deduplicated single-flight, lifecycle polling)
- `apps/provider/app/api/health/route.test.ts` (Route unit tests)
- `apps/provider/lib/reachability.test.ts` (Reachability probe & state derivation unit tests)

---

## 1. Observation

### 1.1 Existing Route Surface & Middleware Inspection
1. **Directory Inspection of `/api/health`**:
   - `Test-Path "c:\workspace\urban-assist\apps\provider\app\api\health"` returned `False`.
   - Searching the entire repository for `*health*` confirmed that no health route currently exists in `apps/provider/app/api/`, `apps/customer/app/api/`, or `apps/admin/app/api/`.
2. **Next.js Middleware Exemption** (`apps/provider/proxy.ts` lines 19–21):
   ```ts
   export const config = {
     matcher: ['/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
   };
   ```
   All requests starting with `/api` are explicitly excluded from Next.js middleware execution. Incoming requests to `/api/health` bypass Supabase authentication, session validation (`updateSupabaseSession`), cookie parsing, and edge redirects.
3. **HTTP Cache Control & Security Headers Configuration**:
   - `apps/provider/next.config.js` (lines 20–22):
     ```js
     async headers() {
       return [
         { source: '/(.*)', headers: securityHeaders() },
         { source: '/api/(.*)', headers: noStoreHeaders() },
       ];
     }
     ```
   - `tooling/security-headers.js` (lines 119–124):
     ```js
     function noStoreHeaders() {
       return [
         { key: 'Cache-Control', value: 'private, no-store, max-age=0, must-revalidate' },
         { key: 'CDN-Cache-Control', value: 'private, no-store' },
       ];
     }
     ```
4. **Service Worker Interception Rules** (`apps/provider/public/sw.js` lines 45, 59):
   ```js
   if (req.method !== 'GET') return;
   ...
   if (!isStatic(url)) return; // straight to network
   ```
   `HEAD` requests are never intercepted by the Service Worker. Furthermore, `/api/` paths are not static assets (`STATIC_PREFIXES = ['/_next/static/', '/images/', '/icon-', '/urban-assist.svg']`), meaning both `HEAD` and `GET` requests to `/api/health` pass straight to the network without SW cache interference.

### 1.2 Test Suite Contracts & Boundary Assertions
1. **Tri-State Connectivity Contract** (`tests/e2e-provider-apk/support/contracts.ts` lines 410–427):
   ```ts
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
2. **Tier 1 Feature 10 Assertions** (`tests/e2e-provider-apk/tier1-features.spec.ts` lines 746–755):
   ```ts
   describe('Feature 10: Tri-State Connectivity Derivation', () => {
     it('derives online, weak, and offline states based on hardware and health RTT', () => {
       expect(deriveConnectivityState(true, true, 120)).toBe('online');
       expect(deriveConnectivityState(true, true, 1500)).toBe('weak');
       expect(deriveConnectivityState(false, true, 120)).toBe('offline');
       expect(deriveConnectivityState(true, false, 120)).toBe('offline');
       expect(deriveConnectivityState(true, true, null)).toBe('offline');
     });
   });
   ```
   All 54 tests in `tier1-features.spec.ts` currently pass.
3. **Tier 2 Service Worker Boundary Assertion** (`tests/e2e-provider-apk/tier2-boundaries.spec.ts` lines 355–359):
   ```ts
   it('never serves cache for /api routes even if latency is 10,000ms', () => {
     const apiRes = simulateServiceWorkerNavigation('/api/health', 10000, true);
     expect(apiRes.source).toBe('network');
     expect(apiRes.headers['x-ua-cached']).toBeUndefined();
   });
   ```
   All 31 tests in `tier2-boundaries.spec.ts` currently pass.

### 1.3 Existing Connectivity Banner & Outbox Replayer
1. `apps/provider/components/offline-banner.tsx`:
   - Uses `useSyncExternalStore` listening strictly to `window.addEventListener('online')` and `window.addEventListener('offline')` reading `navigator.onLine`.
   - Has no concept of the `weak` state or RTT measurements.
2. `apps/provider/components/outbox-replayer.tsx`:
   - Triggers `replayOnce()` only on `online`, `visibilitychange` (visible), and `OUTBOX_RETRY`.
   - Does not listen to `@capacitor/app` resume or reachability recovery transitions (`offline -> online` or `weak -> online`).

---

## 2. Logic Chain

1. **Zero Overhead & Zero DB Guarantee on `/api/health`**:
   - Because health probes are invoked periodically and upon every network change/app resume, the endpoint must add zero load to backend resources.
   - Invoking database connections or Supabase client instantiation would introduce connection-pool contention, especially under flapping cellular signal where dozens of devices may probe simultaneously.
   - By returning an immediate in-memory `new Response(...)` with pre-allocated static headers and zero JSON serialization, the server execution time is strictly sub-millisecond (< 0.1ms).
2. **HTTP Method Support (`HEAD` and `GET`)**:
   - The primary probe uses `HEAD` to eliminate response body transmission over cellular radios (`Content-Length: 0`).
   - `GET` is supported for manual browser verification, uptime monitors (e.g. Pingdom/Datadog), and proxies that reject `HEAD`. Pre-allocating `const OK_BODY = '{"status":"ok"}';` guarantees 0 runtime serialization overhead.
   - `export const dynamic = 'force-dynamic'` ensures Next.js App Router treats the route as live and never statically pre-renders it at build time.
3. **Multi-Layer Cache-Busting Defense**:
   - Cellular carrier gateways (Vodafone, EE, O2) and intermediate transparent forward proxies frequently cache HTTP responses or suppress re-validation for static-looking paths.
   - Layer 1: Server response headers: `Cache-Control: no-store, no-cache, must-revalidate, max-age=0`, `Pragma: no-cache`.
   - Layer 2: Client fetch headers: `Cache-Control: no-cache, no-store, must-revalidate`, `Pragma: no-cache`.
   - Layer 3: Client fetch option: `cache: 'no-store'`.
   - Layer 4: Dynamic query parameter: `/api/health?_t=${Date.now()}` ensuring every wire request targets a distinct URI.
4. **Probe Timeout Selection (3,500ms)**:
   - The original requirement specifies Playwright testing under 2G throttling (250kbps / 1500ms RTT).
   - If the probe timeout were too aggressive (e.g. 1000ms), a legitimate 2G connection would time out and be misclassified as `offline`.
   - If the probe timeout were too loose (e.g. 10,000ms), the app would freeze in a stale state during black-hole packet drops.
   - A 3,500ms timeout accommodates the 1,500ms 2G RTT with over 100% safety margin while bounding black-hole latency to 3.5 seconds.
5. **Single-Flight Deduplication**:
   - During network flapping or app resume, multiple events (`networkStatusChange`, `online`, `visibilitychange`, `appStateChange`) often fire within milliseconds of each other.
   - Without deduplication, multiple concurrent probes would congest the cellular socket pool.
   - Re-using the active in-flight `Promise<ProbeResult>` ensures only one probe is on the wire at any instant.
6. **Mobile Radio Power Management & Lifecycle**:
   - Polling continuously at high frequency (e.g. every 1-5s) forces the cellular modem into the high-power RRC Connected state, causing rapid battery drain.
   - When foregrounded/active: 30s interval for `online`, 15s interval for `weak`, 15s interval for `offline` with connected hardware.
   - When hardware is disconnected (`!navigator.onLine`): zero periodic probing; the system suspends polling and waits for hardware event triggers.
   - When backgrounded/hidden (`document.visibilityState === 'hidden'` or `@capacitor/app` `isActive: false`): all timers are stopped (`clearInterval`). Probing resumes immediately upon returning to foreground.

---

## 3. Caveats

1. **Origin Resolution in Capacitor Hosted Shell vs Fallback**:
   - In production and development within the hosted shell, relative URLs (`/api/health`) resolve against `window.location.origin` (`https://pro.urbanassist.co.uk` or `http://10.0.2.2:3001`).
   - If the WebView is displaying the local native asset fallback (`http://localhost/offline.html`), relative fetch would target `http://localhost/api/health` which does not exist on Capacitor's internal HTTP server.
   - The probe mechanism must support an optional `baseUrl` resolver so that outside callers or test environments can explicitly specify the server origin if needed.
2. **Environment Capabilities (`performance.now()` and `AbortSignal.timeout`)**:
   - `performance.now()` is universally supported in modern browsers and Node 16+.
   - `AbortSignal.timeout(ms)` is supported in Chromium 103+ (Capacitor 6 Android WebView is Chromium 120+) and Node 18+. To ensure test robustness across all mock environments, a fallback to `AbortController` + `setTimeout` is provided.
3. **No Direct Source Modification**:
   - As an explorer subagent, no project source code files have been directly modified. All architectural code is presented below as drop-in implementations for `worker_m2`.

---

## 4. Conclusion & Implementation Blueprint for `worker_m2`

### 4.1 Server Route: `apps/provider/app/api/health/route.ts`

```ts
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_CACHE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
  'Pragma': 'no-cache',
} as const;

const HEAD_HEADERS = {
  ...NO_CACHE_HEADERS,
  'Content-Length': '0',
} as const;

const GET_HEADERS = {
  ...NO_CACHE_HEADERS,
  'Content-Type': 'application/json',
} as const;

const OK_BODY = '{"status":"ok"}';

/**
 * HEAD /api/health
 * Ultra-fast reachability probe endpoint.
 * Zero database queries, zero session lookup, zero serialization overhead.
 */
export async function HEAD() {
  return new Response(null, {
    status: 200,
    headers: HEAD_HEADERS,
  });
}

/**
 * GET /api/health
 * Lightweight uptime and browser check endpoint.
 */
export async function GET() {
  return new Response(OK_BODY, {
    status: 200,
    headers: GET_HEADERS,
  });
}
```

### 4.2 Client Reachability Module: `apps/provider/lib/reachability.ts`

```ts
/**
 * Reachability Probe & Tri-State Connectivity Engine (Milestone 2 / P1a)
 * Combines @capacitor/network, navigator.onLine, and lightweight HEAD /api/health RTT probes.
 */

export type ConnectivityState = 'online' | 'weak' | 'offline';

export interface ProbeOptions {
  timeoutMs?: number;
  baseUrl?: string;
  force?: boolean;
}

export interface ProbeResult {
  ok: boolean;
  rttMs: number | null;
  timestamp: number;
  error?: 'timeout' | 'network_error' | 'http_error' | 'hardware_offline';
  status?: number;
}

export const DEFAULT_PROBE_TIMEOUT_MS = 3500;
export const WEAK_RTT_THRESHOLD_MS = 1000; // Matches contracts.ts boundary

/**
 * F10: Tri-State Connectivity Derivation
 * Strictly adheres to tests/e2e-provider-apk/support/contracts.ts
 */
export function deriveConnectivityState(
  capacitorConnected: boolean,
  navigatorOnline: boolean,
  healthRttMs: number | null
): ConnectivityState {
  if (!capacitorConnected || !navigatorOnline || healthRttMs === null) {
    return 'offline';
  }
  if (healthRttMs > WEAK_RTT_THRESHOLD_MS) {
    return 'weak';
  }
  return 'online';
}

let inFlightProbe: Promise<ProbeResult> | null = null;
let lastProbeResult: ProbeResult | null = null;

function createTimeoutController(timeoutMs: number): { signal: AbortSignal; cleanup: () => void } {
  if (typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal) {
    return { signal: AbortSignal.timeout(timeoutMs), cleanup: () => {} };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return { signal: controller.signal, cleanup: () => clearTimeout(timer) };
}

/**
 * Execute a fast HEAD request to /api/health with RTT measurement and caching prevention.
 * Deduplicates concurrent calls via single-flight promise sharing.
 */
export function probeHealth(options: ProbeOptions = {}): Promise<ProbeResult> {
  if (inFlightProbe) {
    return inFlightProbe;
  }

  inFlightProbe = (async (): Promise<ProbeResult> => {
    const isNavigatorOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    if (!isNavigatorOnline && !options.force) {
      const res: ProbeResult = {
        ok: false,
        rttMs: null,
        timestamp: Date.now(),
        error: 'hardware_offline',
      };
      lastProbeResult = res;
      return res;
    }

    const timeoutMs = options.timeoutMs ?? DEFAULT_PROBE_TIMEOUT_MS;
    const base = options.baseUrl ?? '';
    const url = `${base}/api/health?_t=${Date.now()}`;
    const { signal, cleanup } = createTimeoutController(timeoutMs);

    const start = typeof performance !== 'undefined' ? performance.now() : Date.now();

    try {
      const response = await fetch(url, {
        method: 'HEAD',
        cache: 'no-store',
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          'Pragma': 'no-cache',
        },
        signal,
      });

      cleanup();
      const elapsed = typeof performance !== 'undefined' ? performance.now() - start : Date.now() - start;
      const rttMs = Math.max(1, Math.round(elapsed));

      if (response.ok) {
        const res: ProbeResult = {
          ok: true,
          rttMs,
          timestamp: Date.now(),
          status: response.status,
        };
        lastProbeResult = res;
        return res;
      }

      const res: ProbeResult = {
        ok: false,
        rttMs: null,
        timestamp: Date.now(),
        status: response.status,
        error: 'http_error',
      };
      lastProbeResult = res;
      return res;
    } catch (err: unknown) {
      cleanup();
      const isTimeout =
        (err instanceof DOMException && err.name === 'TimeoutError') ||
        (err instanceof Error && err.name === 'AbortError');

      const res: ProbeResult = {
        ok: false,
        rttMs: null,
        timestamp: Date.now(),
        error: isTimeout ? 'timeout' : 'network_error',
      };
      lastProbeResult = res;
      return res;
    }
  })().finally(() => {
    inFlightProbe = null;
  });

  return inFlightProbe;
}

export function getLastProbeResult(): ProbeResult | null {
  return lastProbeResult;
}

export type ReachabilityListener = (state: ConnectivityState, rttMs: number | null) => void;

/**
 * ReachabilityMonitor manages lifecycle triggers and periodic polling with power-saving backoff.
 */
export class ReachabilityMonitor {
  private listeners: Set<ReachabilityListener> = new Set();
  private currentState: ConnectivityState = 'online';
  private currentRtt: number | null = 100;
  private pollTimer: ReturnType<typeof setTimeout> | null = null;
  private isDestroyed = false;
  private capacitorConnected = true;

  constructor() {
    if (typeof window !== 'undefined') {
      this.init();
    }
  }

  private init() {
    this.currentState = typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'online';
    this.setupListeners();
    this.scheduleNextPoll(100); // Initial check shortly after initialization
  }

  public setCapacitorConnected(connected: boolean) {
    this.capacitorConnected = connected;
    this.checkReachability();
  }

  private setupListeners() {
    const handleOnline = () => this.checkReachability();
    const handleOffline = () => {
      this.updateState('offline', null);
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        this.checkReachability();
      } else {
        this.clearTimer();
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibility);

    // Dynamic import of Capacitor Network / App to avoid SSR issues
    void this.setupCapacitor();
  }

  private async setupCapacitor() {
    try {
      const { Network } = await import('@capacitor/network');
      const status = await Network.getStatus();
      this.capacitorConnected = status.connected;

      await Network.addListener('networkStatusChange', (s) => {
        this.capacitorConnected = s.connected;
        if (s.connected) {
          void this.checkReachability();
        } else {
          this.updateState('offline', null);
        }
      });
    } catch {
      // Fallback in web/tests
    }

    try {
      const { App } = await import('@capacitor/app');
      await App.addListener('appStateChange', ({ isActive }) => {
        if (isActive) {
          void this.checkReachability();
        } else {
          this.clearTimer();
        }
      });
    } catch {
      // Fallback in web/tests
    }
  }

  public async checkReachability(): Promise<ConnectivityState> {
    const navOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    if (!this.capacitorConnected || !navOnline) {
      this.updateState('offline', null);
      this.reschedule();
      return 'offline';
    }

    const probe = await probeHealth();
    const nextState = deriveConnectivityState(this.capacitorConnected, navOnline, probe.rttMs);
    this.updateState(nextState, probe.rttMs);
    this.reschedule();
    return nextState;
  }

  private updateState(nextState: ConnectivityState, rttMs: number | null) {
    const previous = this.currentState;
    this.currentState = nextState;
    this.currentRtt = rttMs;

    if (previous !== nextState) {
      if ((previous === 'offline' || previous === 'weak') && nextState === 'online') {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('reachability:recovered'));
        }
      }
      this.notify();
    }
  }

  private notify() {
    for (const listener of this.listeners) {
      listener(this.currentState, this.currentRtt);
    }
  }

  private reschedule() {
    this.clearTimer();
    if (this.isDestroyed) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;

    let delay = 30_000; // 30s when healthy
    if (this.currentState === 'weak') {
      delay = 15_000;
    } else if (this.currentState === 'offline') {
      const navOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
      if (!this.capacitorConnected || !navOnline) {
        return; // Hardware down: wait for network event, do not poll
      }
      delay = 15_000;
    }

    this.scheduleNextPoll(delay);
  }

  private scheduleNextPoll(delayMs: number) {
    this.clearTimer();
    this.pollTimer = setTimeout(() => {
      void this.checkReachability();
    }, delayMs);
  }

  private clearTimer() {
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
  }

  public subscribe(listener: ReachabilityListener): () => void {
    this.listeners.add(listener);
    listener(this.currentState, this.currentRtt);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getState(): { state: ConnectivityState; rttMs: number | null } {
    return { state: this.currentState, rttMs: this.currentRtt };
  }

  public destroy() {
    this.isDestroyed = true;
    this.clearTimer();
    this.listeners.clear();
  }
}

let monitorInstance: ReachabilityMonitor | null = null;

export function getReachabilityMonitor(): ReachabilityMonitor {
  if (!monitorInstance) {
    monitorInstance = new ReachabilityMonitor();
  }
  return monitorInstance;
}
```

### 4.3 Test Suite Plan

#### Suite 1: `apps/provider/app/api/health/route.test.ts`
```ts
import { describe, expect, it } from 'vitest';
import { GET, HEAD } from './route';

describe('/api/health route handler', () => {
  it('HEAD /api/health returns 200 with no content and strict no-cache headers', async () => {
    const res = await HEAD();
    expect(res.status).toBe(200);
    expect(res.headers.get('content-length')).toBe('0');
    expect(res.headers.get('cache-control')).toBe('no-store, no-cache, must-revalidate, max-age=0');
    expect(res.headers.get('pragma')).toBe('no-cache');
    const body = await res.text();
    expect(body).toBe('');
  });

  it('GET /api/health returns 200 with JSON payload {"status":"ok"}', async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/json');
    expect(res.headers.get('cache-control')).toBe('no-store, no-cache, must-revalidate, max-age=0');
    const data = await res.json();
    expect(data).toEqual({ status: 'ok' });
  });
});
```

#### Suite 2: `apps/provider/lib/reachability.test.ts`
```ts
// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  deriveConnectivityState,
  probeHealth,
  ReachabilityMonitor,
  DEFAULT_PROBE_TIMEOUT_MS,
  WEAK_RTT_THRESHOLD_MS,
} from './reachability';

describe('deriveConnectivityState contract', () => {
  it('strictly satisfies Tier 1 Feature 10 assertions', () => {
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
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('measures RTT and returns ok when HEAD request succeeds', async () => {
    global.fetch = vi.fn().mockImplementation(async (url: string, init: RequestInit) => {
      expect(init.method).toBe('HEAD');
      expect(init.cache).toBe('no-store');
      expect(init.headers).toHaveProperty('Cache-Control');
      expect(url).toContain('/api/health?_t=');
      return new Response(null, { status: 200 });
    });

    const result = await probeHealth();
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

    const [r1, r2, r3] = await Promise.all([probeHealth(), probeHealth(), probeHealth()]);
    expect(callCount).toBe(1);
    expect(r1.ok).toBe(true);
    expect(r2.ok).toBe(true);
    expect(r3.ok).toBe(true);
  });

  it('handles network failure gracefully without throwing', async () => {
    global.fetch = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));

    const result = await probeHealth();
    expect(result.ok).toBe(false);
    expect(result.rttMs).toBeNull();
    expect(result.error).toBe('network_error');
  });

  it('handles server 500 error gracefully', async () => {
    global.fetch = vi.fn().mockResolvedValue(new Response('Internal Error', { status: 500 }));

    const result = await probeHealth();
    expect(result.ok).toBe(false);
    expect(result.rttMs).toBeNull();
    expect(result.error).toBe('http_error');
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
  });
});
```

---

## 5. Verification Method

To independently verify this specification once implemented by `worker_m2`:

1. **Unit Test Execution**:
   Run the newly created tests in `apps/provider`:
   ```powershell
   pnpm vitest run apps/provider/app/api/health/route.test.ts
   pnpm vitest run apps/provider/lib/reachability.test.ts
   ```
2. **E2E Contract Verification**:
   Verify against existing Tier 1 and Tier 2 contracts:
   ```powershell
   pnpm vitest run tests/e2e-provider-apk/tier1-features.spec.ts --config tests/e2e-provider-apk/vitest.config.mts
   pnpm vitest run tests/e2e-provider-apk/tier2-boundaries.spec.ts --config tests/e2e-provider-apk/vitest.config.mts
   ```
3. **Workspace Typecheck**:
   Ensure zero TypeScript diagnostic regressions across the provider app:
   ```powershell
   pnpm --filter @urban-assist/provider typecheck
   ```
4. **Invalidation Conditions**:
   The design is invalidated if:
   - `/api/health` queries Supabase or any database.
   - `/api/health` returns any body or non-zero `Content-Length` for `HEAD` requests.
   - `deriveConnectivityState(true, true, 1500)` returns anything other than `'weak'`.
   - `deriveConnectivityState(true, true, 120)` returns anything other than `'online'`.
   - `sw.js` caches responses from `/api/health`.
