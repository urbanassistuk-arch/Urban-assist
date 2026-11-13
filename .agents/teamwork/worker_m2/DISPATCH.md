# Dispatch: worker_m2 (Milestone 2 Implementation Worker)

## Context
Milestone 2 (P1a): Centralized Network Utility `lib/net.ts`, Health Probe Route, and 3-State Connectivity Banner.
Project specifications: `c:\workspace\urban-assist\.agents\teamwork\PROJECT.md`
Original user request: `c:\workspace\urban-assist\.agents\teamwork\ORIGINAL_REQUEST.md`

## Architecture & Inputs
Read the complete architectural handoff reports prepared by the 3 Explorers:
1. `c:\workspace\urban-assist\.agents\teamwork\explorer_m2_1\handoff.md` (`lib/net.ts` & `net.test.ts`)
2. `c:\workspace\urban-assist\.agents\teamwork\explorer_m2_2\handoff.md` (`app/api/health/route.ts` & `lib/reachability.ts`)
3. `c:\workspace\urban-assist\.agents\teamwork\explorer_m2_3\handoff.md` (`lib/connectivity.ts`, `components/offline-banner.tsx`, `components/outbox-replayer.tsx`)

## Exclusively Owned Files
You exclusively own and may create or modify:
- `apps/provider/lib/net.ts`
- `apps/provider/lib/net.test.ts`
- `apps/provider/app/api/health/route.ts`
- `apps/provider/app/api/health/route.test.ts`
- `apps/provider/lib/reachability.ts`
- `apps/provider/lib/reachability.test.ts`
- `apps/provider/lib/connectivity.ts`
- `apps/provider/lib/connectivity.test.ts`
- `apps/provider/components/offline-banner.tsx`
- `apps/provider/lib/offline-banner.test.tsx`
- `apps/provider/components/outbox-replayer.tsx`

## Mandatory Integrity Warning
DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A teamwork_auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.

## Deliverables & Tasks
1. **Implement `apps/provider/lib/net.ts`**:
   - `netFetch<T>` with discriminated union `NetResult<T>` (`ok | offline | timeout | auth | conflict | server`).
   - Explicit timeouts: 10s default read, 15s default write, size-scaled upload (`Math.max(30000, Math.floor(sizeBytes / 1024) * 100)`).
   - Robust `AbortController` + timeout fallback for WebView portability.
   - Jittered exponential backoff for idempotent requests (`GET`, `HEAD`, `PUT`, `DELETE` or `idempotent: true`) retrying on 408, 429, 5xx, or network drops, honoring `Retry-After`. Non-idempotent requests fail fast.
   - Helpers: `calculateUploadTimeoutMs`, `calculateBackoffDelay`, `parseRetryAfter`, `isRetryableStatus`.
2. **Implement `apps/provider/app/api/health/route.ts`**:
   - Handle `HEAD` (empty body, `Content-Length: '0'`) and `GET` (JSON `{"status":"ok"}`).
   - Strict no-store headers: `Cache-Control: no-store, no-cache, must-revalidate, max-age=0` and `Pragma: no-cache`.
   - Zero DB queries, zero session validation (excluded from Next.js middleware).
3. **Implement `apps/provider/lib/reachability.ts`**:
   - `probeHealth()`: HEAD `/api/health?_t=${Date.now()}` measuring RTT with single-flight deduplication.
   - `deriveConnectivityState(capacitorConnected, navigatorOnline, healthRttMs)`.
   - `ReachabilityMonitor`: pause probing when backgrounded to prevent battery/data drain.
4. **Implement `apps/provider/lib/connectivity.ts`**:
   - Integrate `@capacitor/network`, `navigator.onLine`, and `probeHealth()`.
   - Provide `useConnectivity()` React hook backed by `useSyncExternalStore`.
5. **Update `apps/provider/components/offline-banner.tsx`**:
   - Render 3-state UI banner (`online`, `weak`, `offline`), non-blocking, strict light theme compliance (`bg-amber/10`, `text-amber-deeper`).
   - Preserve 100% verbatim copy compatibility for existing tests: `"You're offline — job updates will be sent when you reconnect."` and hide completely when online with 0 dead letters.
6. **Update `apps/provider/components/outbox-replayer.tsx`**:
   - Export `replayOutbox()` with concurrency mutex and queued rerun coalescing.
   - Wire auto-replay triggers for network transitions (`offline`->`online`, `weak`->`online`), native app resume (`@capacitor/app` `appStateChange: isActive: true`), web app resume (`visibilitychange`, `focus`), and `OUTBOX_RETRY` event.
   - Use `netFetch` for replayer HTTP requests (`PATCH /api/jobs/[id]/status` and `POST /api/jobs/[id]/complete`).
7. **Write Unit Tests & Run Verification**:
   - Create and run `apps/provider/lib/net.test.ts`.
   - Create and run `apps/provider/app/api/health/route.test.ts`.
   - Create and run `apps/provider/lib/reachability.test.ts`.
   - Create and run `apps/provider/lib/connectivity.test.ts`.
   - Update and run `apps/provider/lib/offline-banner.test.tsx`.
   - Run full provider test suite: `pnpm --filter @urban-assist/provider test`.
   - Run E2E test suite: `node tests/e2e-provider-apk/run-all.mjs`.

## Output
Write your completed report to `c:\workspace\urban-assist\.agents\teamwork\worker_m2\handoff.md` and notify me via `send_message`.


## 2026-11-02T08:59:53Z
You are worker_m2, a teamwork_worker subagent implementing Milestone 2 (P1a Centralized Network Utility lib/net.ts, Health Probe Route, and 3-State Connectivity Banner).
Working directory: c:\workspace\urban-assist\.agents\teamwork\worker_m2\
Read your dispatch instructions in: c:\workspace\urban-assist\.agents\teamwork\worker_m2\DISPATCH.md
Read the immutable original user request in: c:\workspace\urban-assist\.agents\teamwork\ORIGINAL_REQUEST.md
Read the project specifications in: c:\workspace\urban-assist\.agents\teamwork\PROJECT.md

Read the 3 Explorer handoff reports before implementing:
1. c:\workspace\urban-assist\.agents\teamwork\explorer_m2_1\handoff.md
2. c:\workspace\urban-assist\.agents\teamwork\explorer_m2_2\handoff.md
3. c:\workspace\urban-assist\.agents\teamwork\explorer_m2_3\handoff.md

MANDATORY INTEGRITY WARNING:
DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A teamwork_auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.

Implement all components, write comprehensive unit tests, execute build and test suites, and write your completed report to c:\workspace\urban-assist\.agents\teamwork\worker_m2\handoff.md. Notify me via send_message when finished.
