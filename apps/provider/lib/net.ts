/**
 * apps/provider/lib/net.ts
 *
 * Centralized Network Utility for Urban Assist Provider APK (Requirement R2 / Feature 9, 10, 11).
 *
 * Enforces explicit timeouts (10s read, 15s write, size-scaled upload),
 * jittered exponential backoff for idempotent requests, and strict typed outcomes:
 *   ok | offline | timeout | auth | conflict | server
 */

export type NetOutcomeKind = 'ok' | 'offline' | 'timeout' | 'auth' | 'conflict' | 'server';

export type NetResult<T> =
  | { kind: 'ok'; status: number; data: T; headers: Headers }
  | { kind: 'offline'; error: string }
  | { kind: 'timeout'; timeoutMs: number; error: string }
  | { kind: 'auth'; status: 401 | 403; error: string; body?: unknown }
  | { kind: 'conflict'; status: 409; error: string; body?: unknown }
  | { kind: 'server'; status: number; error: string; body?: unknown };

export interface NetRequestInit extends RequestInit {
  /** Explicit timeout in milliseconds. If omitted, defaults by HTTP method. */
  timeoutMs?: number;
  /** Explicitly flag request as idempotent to enable automatic retries. */
  idempotent?: boolean;
  /** Maximum number of retry attempts for idempotent operations (default: 2 for idempotent, 0 for non-idempotent). */
  maxRetries?: number;
  /** Base delay in ms for exponential backoff (default: 1000ms). */
  baseDelayMs?: number;
  /** Maximum delay cap in ms for backoff (default: 30000ms). */
  maxDelayMs?: number;
  /** Payload byte size to dynamically compute upload timeout. */
  sizeBytes?: number;
  /** Random generator injection for deterministic testing. */
  randomFn?: () => number;
}

export const DEFAULT_READ_TIMEOUT_MS = 10_000;
export const DEFAULT_WRITE_TIMEOUT_MS = 15_000;

/**
 * Dynamic upload timeout formula:
 * Min 30 seconds floor, scaling by 100ms per KB.
 * e.g., 400KB -> 40,000ms (40s); 1MB -> 102,400ms (~102s).
 */
export function calculateUploadTimeoutMs(sizeBytes: number): number {
  if (sizeBytes <= 0) return 30_000;
  return Math.max(30_000, Math.floor(sizeBytes / 1024) * 100);
}

/**
 * Jittered exponential backoff calculation (+/- 20% jitter).
 * Base delay doubles with each attempt, clamped to min 1000ms and max maxDelayMs.
 */
export function calculateBackoffDelay(
  attempts: number,
  jitterFraction: number = 0.2,
  randomFn: () => number = Math.random,
  baseMs: number = 1000,
  maxCapMs: number = 30_000,
): number {
  if (attempts <= 0) return Math.max(1000, baseMs);
  const calculatedBase = Math.min(maxCapMs, baseMs * Math.pow(2, attempts - 1));
  const jitterRange = calculatedBase * jitterFraction;
  const jitter = (randomFn() * 2 - 1) * jitterRange;
  const finalDelay = Math.round(calculatedBase + jitter);
  return Math.max(1000, Math.min(maxCapMs * 1.2, finalDelay));
}

/**
 * Parses HTTP Retry-After header (either integer seconds or HTTP-date).
 */
export function parseRetryAfter(value: string | null): number | undefined {
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return seconds * 1000;
  }
  const dateMs = Date.parse(value);
  if (Number.isFinite(dateMs)) {
    return Math.max(0, dateMs - Date.now());
  }
  return undefined;
}

/**
 * HTTP status codes that represent transient, retryable server or gateway failures.
 */
export function isRetryableStatus(status: number): boolean {
  return status === 408 || status === 429 || status >= 500;
}

/**
 * Sleep helper for backoff delays.
 */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Centralized fetch client executing with strict timeouts, typed results, and idempotent retries.
 */
export async function netFetch<T = unknown>(
  url: string,
  init?: NetRequestInit,
): Promise<NetResult<T>> {
  const method = (init?.method || 'GET').toUpperCase();
  const isRead = method === 'GET' || method === 'HEAD';
  const isIdempotent =
    init?.idempotent ??
    (isRead || method === 'PUT' || method === 'DELETE' || method === 'OPTIONS');

  // Determine effective timeout
  let effectiveTimeoutMs = init?.timeoutMs;
  if (!effectiveTimeoutMs) {
    if (init?.sizeBytes && init.sizeBytes > 0) {
      effectiveTimeoutMs = calculateUploadTimeoutMs(init.sizeBytes);
    } else {
      effectiveTimeoutMs = isRead ? DEFAULT_READ_TIMEOUT_MS : DEFAULT_WRITE_TIMEOUT_MS;
    }
  }

  const maxRetries = init?.maxRetries ?? (isIdempotent ? 2 : 0);
  const randomFn = init?.randomFn ?? Math.random;
  const baseDelayMs = init?.baseDelayMs ?? 1000;
  const maxDelayMs = init?.maxDelayMs ?? 30_000;

  for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {

    // Hardware offline check prior to dispatch
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { kind: 'offline', error: 'Device is offline' };
    }

    // Set up deadline abort controller with fallback
    const controller = new AbortController();
    let timedOut = false;
    const timerId = setTimeout(() => {
      timedOut = true;
      controller.abort(new DOMException(`Request timeout: ${effectiveTimeoutMs}ms exceeded`, 'TimeoutError'));
    }, effectiveTimeoutMs);

    // Chain caller's abort signal if provided
    let cleanupCallerSignal: (() => void) | undefined;
    if (init?.signal) {
      if (init.signal.aborted) {
        clearTimeout(timerId);
        controller.abort(init.signal.reason);
      } else {
        const onAbort = () => {
          clearTimeout(timerId);
          controller.abort(init.signal!.reason);
        };
        init.signal.addEventListener('abort', onAbort, { once: true });
        cleanupCallerSignal = () => init.signal!.removeEventListener('abort', onAbort);
      }
    }

    try {
      const response = await fetch(url, {
        ...init,
        signal: controller.signal,
      });

      clearTimeout(timerId);
      cleanupCallerSignal?.();

      const statusCode = response.status;

      // 1. Success (2xx)
      if (response.ok) {
        let data: T;
        const contentType = response.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          data = (await response.json().catch(() => ({}))) as T;
        } else if (response.status === 204) {
          data = null as unknown as T;
        } else {
          data = (await response.text().catch(() => '')) as unknown as T;
        }
        return {
          kind: 'ok',
          status: statusCode,
          data,
          headers: response.headers,
        };
      }

      // Read error body safely (never crash on HTML/text error pages)
      let parsedBody: unknown;
      let errorString = `HTTP_${statusCode}`;
      try {
        const text = await response.text();
        try {
          parsedBody = JSON.parse(text);
          const asRecord = parsedBody as Record<string, unknown> | null;
          if (typeof asRecord?.error === 'string') {
            errorString = asRecord.error;
          } else if (typeof asRecord?.message === 'string') {
            errorString = asRecord.message;
          }
        } catch {
          parsedBody = text;
          if (text.length > 0 && text.length < 200) {
            errorString = text;
          }
        }
      } catch {
        parsedBody = null;
      }

      // 2. Authentication Failures (401 / 403)
      if (statusCode === 401 || statusCode === 403) {
        return {
          kind: 'auth',
          status: statusCode as 401 | 403,
          error: errorString,
          body: parsedBody,
        };
      }

      // 3. Resource Conflict (409)
      if (statusCode === 409) {
        return {
          kind: 'conflict',
          status: 409,
          error: errorString,
          body: parsedBody,
        };
      }

      // 4. Retryable Server / Gateway Failures (408, 429, 5xx)
      if (isRetryableStatus(statusCode) && isIdempotent && attempt <= maxRetries) {
        const retryAfterMs = parseRetryAfter(response.headers.get('retry-after'));
        const delay = Math.max(
          retryAfterMs ?? 0,
          calculateBackoffDelay(attempt, 0.2, randomFn, baseDelayMs, maxDelayMs),
        );
        await sleep(delay);
        continue; // Retry loop
      }

      // 5. General Server / Client Error (4xx, 5xx non-retried)
      return {
        kind: 'server',
        status: statusCode,
        error: errorString,
        body: parsedBody,
      };
    } catch (err: unknown) {
      clearTimeout(timerId);
      cleanupCallerSignal?.();

      // Check for caller-induced cancellation
      if (init?.signal?.aborted && !timedOut) {
        throw err;
      }

      // Timeout detection
      if (
        timedOut ||
        (err instanceof DOMException && err.name === 'TimeoutError') ||
        (typeof err === 'object' && err !== null && (err as { name?: string }).name === 'TimeoutError')
      ) {
        if (isIdempotent && attempt <= maxRetries) {
          const delay = calculateBackoffDelay(attempt, 0.2, randomFn, baseDelayMs, maxDelayMs);
          await sleep(delay);
          continue;
        }
        return {
          kind: 'timeout',
          timeoutMs: effectiveTimeoutMs,
          error: `Request timed out after ${effectiveTimeoutMs}ms`,
        };
      }

      // Transport / Network drop
      if (
        (typeof navigator !== 'undefined' && !navigator.onLine) ||
        err instanceof TypeError ||
        (err instanceof Error &&
          (err.message.includes('fetch failed') ||
            err.message.includes('Failed to fetch') ||
            err.message.includes('NetworkError')))
      ) {
        if (isIdempotent && attempt <= maxRetries) {
          const delay = calculateBackoffDelay(attempt, 0.2, randomFn, baseDelayMs, maxDelayMs);
          await sleep(delay);
          continue;
        }
        return {
          kind: 'offline',
          error: err instanceof Error ? err.message : 'Network connection failure',
        };
      }

      // Non-network, non-timeout unhandled exception
      return {
        kind: 'server',
        status: 0,
        error: err instanceof Error ? err.message : 'Unknown network client error',
      };
    }
  }

  return {
    kind: 'server',
    status: 0,
    error: 'Maximum network request retries exceeded',
  };
}

/**
 * Feature 10: Reachability health probe measuring round-trip latency in ms.
 * Executes lightweight HEAD /api/health with 3.5s timeout.
 * Returns latency in ms, or null if unreachable.
 */
export async function checkHealthRtt(
  endpoint: string = '/api/health',
  timeoutMs: number = 3500,
): Promise<number | null> {
  const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
  try {
    const res = await netFetch(endpoint, {
      method: 'HEAD',
      timeoutMs,
      idempotent: true,
      maxRetries: 0,
    });
    if (res.kind === 'ok') {
      const end = typeof performance !== 'undefined' ? performance.now() : Date.now();
      return Math.max(1, Math.round(end - start));
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Feature 10: Tri-State Connectivity Derivation Oracle.
 * Combines hardware indicators (@capacitor/network, navigator.onLine) with health RTT.
 */
export function deriveConnectivityState(
  capacitorConnected: boolean,
  navigatorOnline: boolean,
  healthRttMs: number | null,
): 'online' | 'weak' | 'offline' {
  if (!capacitorConnected || !navigatorOnline || healthRttMs === null) {
    return 'offline';
  }
  if (healthRttMs > 1000) {
    return 'weak';
  }
  return 'online';
}
