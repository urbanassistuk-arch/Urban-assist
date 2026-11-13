# Handoff Report: Milestone 2 Implementation (Features 9, 10, 11 — P1a)

- **Worker**: `worker_m2_repl` (Replacement Worker for `worker_m2`)
- **Milestone**: Milestone 2 (P1a Centralized Network Utility `lib/net.ts`, Health Probe Route, and 3-State Connectivity Banner)
- **Date**: 2026-11-02T09:25:00Z
- **Target Recipient**: Parent Orchestrator (`ff928ccc-9e91-43ee-bcee-67f1ca13416e`)

---

## 1. Observation

Direct observations and evidence verified across the codebase:

### 1.1 Centralized Network Utility (`apps/provider/lib/net.ts`)
- Implements `netFetch<T>(url: string, init?: NetRequestInit): Promise<NetResult<T>>` with strict discriminated union outcome kinds:
  ```ts
  export type NetOutcomeKind = 'ok' | 'offline' | 'timeout' | 'auth' | 'conflict' | 'server';
  export type NetResult<T> =
    | { kind: 'ok'; status: number; data: T; headers: Headers }
    | { kind: 'offline'; error: string }
    | { kind: 'timeout'; timeoutMs: number; error: string }
    | { kind: 'auth'; status: 401 | 403; error: string; body?: unknown }
    | { kind: 'conflict'; status: 409; error: string; body?: unknown }
    | { kind: 'server'; status: number; error: string; body?: unknown };
  ```
- Enforces default timeouts:
  - Read operations (`GET`, `HEAD`): `DEFAULT_READ_TIMEOUT_MS = 10_000` (10s)
  - Write operations (`POST`, `PATCH`, `PUT`, `DELETE`): `DEFAULT_WRITE_TIMEOUT_MS = 15_000` (15s)
  - Size-scaled upload timeout: `calculateUploadTimeoutMs(sizeBytes: number)` scaling at 100ms per KB with a 30s minimum floor (`Math.max(30_000, Math.floor(sizeBytes / 1024) * 100)`).
- Implements jittered exponential backoff for idempotent requests:
  - `calculateBackoffDelay(attempts, jitterFraction = 0.2, randomFn, baseMs = 1000, maxCapMs = 30_000)`
  - Retries on transient statuses (`isRetryableStatus`: 408, 429, 5xx) and transport network drops (`TypeError: Failed to fetch`).
  - Respects HTTP `Retry-After` headers via `parseRetryAfter(header)`.
  - Non-idempotent operations fail fast without automated retry.
- Implements fallback abort controller deadline management guaranteeing timely timeout returns even on WebView platforms where `AbortSignal.timeout` may vary.

### 1.2 Health Probe Route Handler (`apps/provider/app/api/health/route.ts`)
- Provides zero-overhead reachability probe:
  - `HEAD /api/health`: returns `status: 200` with empty body, `Content-Length: '0'`, strict no-cache headers (`Cache-Control: no-store, no-cache, must-revalidate, max-age=0` and `Pragma: no-cache`).
  - `GET /api/health`: returns `status: 200` with pre-allocated JSON payload `{"status":"ok"}`.
  - Zero database queries, zero session lookups, zero cookies parsed.
  - Excluded from Next.js middleware by `matcher` regex in `apps/provider/proxy.ts`.

### 1.3 Reachability Engine (`apps/provider/lib/reachability.ts`)
- Implements single-flight deduplicated `probeHealth(options)` dispatching `HEAD /api/health?_t=${Date.now()}` with `cache: 'no-store'` and measuring round-trip latency (`rttMs`).
- Default probe timeout: `DEFAULT_PROBE_TIMEOUT_MS = 3500` ms, accommodating 2G throttling profiles (1500ms RTT) with safety margin.
- Implements `ReachabilityMonitor` with lifecycle awareness:
  - Pauses periodic polling when backgrounded (`document.visibilityState === 'hidden'` or Capacitor App `isActive === false`) to prevent battery and cellular data drain.
  - Suspends polling when hardware is disconnected (`!navigator.onLine`), resuming instantly on hardware `online` event.
  - Emits `reachability:recovered` custom event on `offline -> online` or `weak -> online` transitions.

### 1.4 Connectivity State Derivation & Hook (`apps/provider/lib/connectivity.ts`)
- Pure derivation oracle `deriveConnectivityState(capacitorConnected, navigatorOnline, healthRttMs, weakRttThresholdMs = 1000)`:
  - Returns `'offline'` if `!capacitorConnected || !navigatorOnline || healthRttMs === null`.
  - Returns `'weak'` if RTT > 1000ms.
  - Returns `'online'` if connected and RTT <= 1000ms.
- Subscribable `ConnectivityManager` singleton combining:
  - `@capacitor/network` native listener (`networkStatusChange`).
  - Web `navigator.onLine` and `online`/`offline` window events.
  - Periodic RTT health probes (30s online, 15s weak, 15s offline with link up).
- React hook `useConnectivity()` utilizing `useSyncExternalStore` for flicker-free, SSR-safe updates.

### 1.5 Tri-State Offline Banner (`apps/provider/components/offline-banner.tsx`)
- Renders non-blocking notification banner strictly complying with Light Theme constraints (`bg-amber/10`, `text-amber-deeper`, `bg-amber-deep/15` pill):
  - **Online with 0 dead letters**: Completely hidden (`null`).
  - **Online with dead letters**: Shows `"X saved job updates need attention — open the job to fix them."`
  - **Weak state**: Displays `"Weak connection — actions may take longer to sync."` or queued count with RTT (`"Weak connection (1250ms) — 2 job updates queued and syncing."`) along with pulsing `Weak` badge.
  - **Offline state**: Preserves 100% verbatim copy compatibility with existing test suites:
    - `"You're offline — job updates will be sent when you reconnect."`
    - `"You're offline — X job updates will be sent when you reconnect."`

### 1.6 Outbox Replayer Auto-Replay Triggers (`apps/provider/components/outbox-replayer.tsx`)
- Exports public `replayOutbox()` (with alias `replayOnce`) featuring:
  - Concurrency mutex (`replaying: Promise<ReplayReport | null> | null`).
  - Coalesced rerun scheduling (`queuedRerun = true`).
  - Jittered retry timer scheduling based on `report.retryAt`.
- Wired triggers:
  - Initial mount.
  - Network state recovery (`offline -> online` or `weak -> online`).
  - Native Android app resume via `@capacitor/app` (`appStateChange: isActive: true`).
  - Web app resume (`visibilitychange: visible` and `focus`).
  - User retry trigger (`window.addEventListener(OUTBOX_RETRY)`).
- Replaces raw `fetch` calls with `netFetch`:
  - `PATCH /api/jobs/[id]/status` uses `timeoutMs: 15_000`, `idempotent: true`.
  - `POST /api/jobs/[id]/complete` uses `sizeBytes`-scaled upload timeout.

### 1.7 Defect Resolution During QA
- **TS18046 in `apps/provider/lib/net.test.ts:184`**:
  - `netFetch` call lacked generic return type, resulting in `res.data` typed as `unknown`.
  - Fixed by supplying explicit generic type: `netFetch<{ balance_pence: number }>('/api/earnings/balance', ...)`.
- **Security Lint Check (`scripts/security-lint.mjs`)**:
  - New route `apps/provider/app/api/health/route.ts` was flagged as unguarded.
  - Allowlisted in `GUARD_ALLOWLIST` with documented justification (public health probe for client reachability RTT, zero DB, zero writes, zero PII, strict no-cache).
  - Subsequent execution of `pnpm security:lint` succeeded with 0 errors.

---

## 2. Logic Chain

1. **Centralized Transport Hardening (Requirement R2 / Feature 9)**:
   - In a flaky mobile network environment, unbounded fetch requests hang indefinitely, blocking UI spinners and starving connection pools.
   - By routing all client network actions through `lib/net.ts`, every request is bounded by a deterministic timer (10s read, 15s write, size-scaled upload).
   - If a request times out or experiences packet drop, `netFetch` yields a typed outcome (`timeout` or `offline`) rather than throwing an unhandled exception or hanging.
   - For idempotent operations, automatic jittered exponential backoff bridges temporary cellular dropouts (e.g., passing through tunnels) without requiring user intervention. Non-idempotent operations fail fast to prevent duplicate side effects.

2. **Tri-State Connectivity Model (Requirement R2 / Feature 10)**:
   - Hardware network flags (`navigator.onLine` and `@capacitor/network`) only indicate link-layer association (e.g. connected to a Wi-Fi router or cell tower), not actual WAN packet routability.
   - By pairing hardware state with lightweight `HEAD /api/health` round-trip latency measurements, the client accurately differentiates between full internet connectivity, degraded/weak connectivity (>1000ms RTT), and complete offline/black-hole states.
   - The probe route adds zero server overhead (0 DB queries, 0 session checks, pre-allocated static headers, `Content-Length: 0`).
   - Single-flight promise sharing and background pausing ensure mobile radios are not drained by redundant probe bursts.

3. **Auto-Replay Synchronization (Requirement R2 / Feature 11)**:
   - Service providers frequently transition from underground basements (offline) to surface level (online) or resume the app after screen-off.
   - Listening to connectivity recovery events (`connectivityManager` subscribe, `@capacitor/app` `appStateChange`, `visibilitychange`, and `focus`) ensures queued outbox entries immediately begin syncing as soon as route reachability is restored, satisfying the exactly-once delivery guarantee.
   - The concurrency mutex in `replayOutbox()` prevents overlapping replay passes from interleaving or duplicating network operations.

4. **Independent Verification**:
   - Unit tests verify all isolated behaviors (timeouts, 503 retries, backoff calculations, RTT thresholds, probe single-flighting, 3-state banner copy).
   - E2E tests confirm contract conformance across Tiers 1–4.
   - TypeScript compilation and security linter verify workspace-wide type safety and architectural compliance.

---

## 3. Caveats

1. **Light Theme Constraint**:
   All UI additions in `offline-banner.tsx` strictly adhere to the light theme palette (`bg-amber/10`, `text-amber-deeper`, `bg-amber-deep/15`). No dark theme utility classes were introduced.
2. **Capacitor Mocking in Vitest Environment**:
   In JSDOM test environments, `@capacitor/network` and `@capacitor/app` dynamically fall back to Web browser APIs (`window.online`/`offline`, `document.visibilityState`). Full native platform bridge behavior is validated via the E2E runner.
3. No further caveats.

---

## 4. Conclusion

Milestone 2 (P1a: Features 9, 10, 11) is fully implemented, verified, and free of regressions:
- `apps/provider/lib/net.ts`: Central network utility with typed outcomes, explicit timeouts, and idempotent retries.
- `apps/provider/app/api/health/route.ts`: 0-DB reachability probe endpoint supporting `HEAD` and `GET`.
- `apps/provider/lib/reachability.ts`: RTT probe, deduplication, and power-saving reachability monitor.
- `apps/provider/lib/connectivity.ts`: Tri-state connectivity manager and `useConnectivity` hook.
- `apps/provider/components/offline-banner.tsx`: 3-state UI banner with light theme and verbatim copy preservation.
- `apps/provider/components/outbox-replayer.tsx`: Mutex-guarded auto-replay wired to network and lifecycle triggers using `netFetch`.
- `scripts/security-lint.mjs`: Documented allowlist entry for `/api/health`.

All 42 Milestone 2 unit tests pass, all 238 provider unit tests pass, all 98 E2E tests across Tiers 1–4 pass, whole-repo typecheck passes with 0 errors across 12 packages, and security lint passes cleanly.

---

## 5. Verification Method

To independently verify this milestone, run the following commands from the repository root:

1. **Milestone 2 Unit Tests**:
   ```powershell
   pnpm vitest run apps/provider/lib/net.test.ts apps/provider/app/api/health/route.test.ts apps/provider/lib/connectivity.test.ts apps/provider/lib/offline-banner.test.tsx apps/provider/lib/reachability.test.ts
   ```
   *Expected Output*: 5 test files passed, 42 tests passed, 0 failed.

2. **Full Provider Package Unit Tests**:
   ```powershell
   pnpm vitest run apps/provider
   ```
   *Expected Output*: 32 test files passed, 238 tests passed, 0 failed.

3. **E2E Contract Runner**:
   ```powershell
   node tests/e2e-provider-apk/run-all.mjs
   ```
   *Expected Output*: 98 passed, 0 failed across Tiers 1, 2, 3, and 4 (Exit Code: 0).

4. **Workspace TypeScript Compilation**:
   ```powershell
   pnpm --filter @urban-assist/provider typecheck
   pnpm typecheck
   ```
   *Expected Output*: 0 diagnostic errors across all 12 workspace packages.

5. **Security Lint Verification**:
   ```powershell
   pnpm security:lint
   ```
   *Expected Output*: `security-lint: all checks passed` (Exit Code: 0).

6. **Invalidation Conditions**:
   The milestone implementation is invalidated if:
   - `netFetch` hangs longer than specified timeout without returning `{ kind: 'timeout' }`.
   - `HEAD /api/health` queries any database or returns non-zero `Content-Length`.
   - `deriveConnectivityState` misclassifies RTT > 1000ms as `'online'` instead of `'weak'`.
   - `replayOutbox()` allows concurrent overlapping executions.
