/**
 * apps/provider/lib/reachability.ts
 *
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
  healthRttMs: number | null,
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
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    try {
      return { signal: AbortSignal.timeout(timeoutMs), cleanup: () => {} };
    } catch {
      // Fallback if AbortSignal.timeout throws in mock environments
    }
  }
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(new DOMException('Request timeout', 'TimeoutError'));
  }, timeoutMs);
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
          Pragma: 'no-cache',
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
        (err instanceof Error && (err.name === 'AbortError' || err.name === 'TimeoutError'));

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
    this.scheduleNextPoll(100);
  }

  public setCapacitorConnected(connected: boolean) {
    this.capacitorConnected = connected;
    void this.checkReachability();
  }

  private setupListeners() {
    const handleOnline = () => void this.checkReachability();
    const handleOffline = () => {
      this.updateState('offline', null);
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void this.checkReachability();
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
