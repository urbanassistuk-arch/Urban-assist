# Handoff Report: Milestone 2 Adversarial & Quality Review

- **Reviewer**: `reviewer_m2_2`
- **Milestone**: Milestone 2 (P1a Centralized Network Utility `lib/net.ts`, Health Probe Route, and 3-State Connectivity Banner)
- **Target Recipient**: Parent Orchestrator (`dcb6c22c-0a16-4de2-bebf-94eebe6e2110`)
- **Date**: 2026-11-02T09:39:00Z
- **Verdict**: **APPROVE**

---

## 1. Observation

Direct code inspections, runtime executions, and verified findings across the target Milestone 2 codebase:

### 1.1 Concurrency and Race Condition Resistance
- **Outbox Auto-Replay Mutex (`apps/provider/components/outbox-replayer.tsx:151-215`)**:
  - `replaying: Promise<ReplayReport | null> | null` acts as a strict execution mutex.
  - If `replayOutbox()` is invoked while a replay is in progress (e.g. from network flapping or rapid app focus events), it sets `queuedRerun = true` and returns the existing in-flight promise.
  - In `finally`, `replaying` is reset to `null` before checking `queuedRerun`. If set, it clears `queuedRerun` and schedules a single follow-up pass via `queueMicrotask(() => { void replayOutbox(); })`.
  - Overlapping concurrent replay loops are eliminated. Verified under 20 concurrent invocations in `apps/provider/lib/adversarial-milestone2.test.tsx:559-601` where `maxConcurrency === 1` and `totalExecutions === 2`.
- **Reachability Probe Deduplication (`apps/provider/lib/reachability.ts:67-146`)**:
  - `inFlightProbe: Promise<ProbeResult> | null` caches the active probe promise.
  - Simultaneous callers receive the identical in-flight promise.
  - In `finally`, `inFlightProbe` is reset to `null`.
  - Verified under 100 simultaneous calls in `apps/provider/lib/adversarial-net-connectivity.test.ts:425-444` executing exactly 1 `fetch` request.

### 1.2 Protocol & Timeout Compliance
- **Timeout Defaults (`apps/provider/lib/net.ts:38-49, 113-121`)**:
  - Read timeout (`GET`, `HEAD`): `DEFAULT_READ_TIMEOUT_MS = 10_000` (10s).
  - Write timeout (`POST`, `PATCH`, `PUT`, `DELETE`): `DEFAULT_WRITE_TIMEOUT_MS = 15_000` (15s).
  - Dynamic upload timeout: `calculateUploadTimeoutMs(sizeBytes)` enforces 30s floor, scaling at 100ms per KB (e.g. 400KB = 40,000ms; 1MB = 102,400ms).
- **Resource Cleanup & Leak Prevention (`apps/provider/lib/net.ts:136-167, 250-257`)**:
  - `clearTimeout(timerId)` is called immediately upon successful response reception, error catch, or early abort.
  - External caller `AbortSignal` listeners are detached via `cleanupCallerSignal?.()` on all exit paths.
  - Caller abort cancellation is preserved and rethrown if not timed out (`apps/provider/lib/net.ts:254-257`).
- **Backoff Calculation & Non-Zero Delays (`apps/provider/lib/net.ts:55-68`)**:
  - `calculateBackoffDelay(attempts, jitterFraction, randomFn, baseMs, maxCapMs)` clamps delay using `Math.max(1000, ...)` and a maximum ceiling of `maxCapMs * 1.2` (36s).
  - Delays can never drop below 1000ms regardless of random jitter or negative attempt indices, preventing tight spinning loops.
  - Non-idempotent `POST` requests without explicit `idempotent: true` fail fast without retrying (`apps/provider/lib/net.ts:123, 196-209`).

### 1.3 Android Shell & Light Theme Compliance
- **Design System & Styling (`apps/provider/components/offline-banner.tsx:76-85`)**:
  - Exclusively uses light theme tokens: `bg-amber/10`, `text-amber-deeper`, `bg-amber-deep/15`, and `bg-amber-deep`.
  - Zero `dark:` utility classes or dark mode tokens exist in the component.
- **Capacitor Bridge Cleanups (`apps/provider/components/outbox-replayer.tsx:248-283`)**:
  - `App.addListener('appStateChange', ...)` listener handle is retained and cleanly unregistered on unmount via `appHandle?.remove()`.
  - Connectivity subscription and Web window event listeners (`online`, `visibilitychange`, `focus`, `OUTBOX_RETRY`) are properly detached on component teardown.

### 1.4 Integrity Violation Inspection
- Source code in `apps/provider/lib/net.ts`, `apps/provider/app/api/health/route.ts`, `apps/provider/lib/reachability.ts`, `apps/provider/lib/connectivity.ts`, `apps/provider/components/offline-banner.tsx`, and `apps/provider/components/outbox-replayer.tsx` was audited for integrity violations:
  - Zero hardcoded test outcomes or artificial shortcuts embedded in production code.
  - Zero facade or dummy mock logic; genuine `fetch`, `AbortController`, `useSyncExternalStore`, and Capacitor listeners implemented.
  - Zero bypassed requirements or self-certifying mock shortcuts.

### 1.5 Independent Execution Results
1. **TypeScript Typecheck**:
   - Command: `pnpm --filter @urban-assist/provider typecheck`
   - Output: `tsc --noEmit` exited 0 with 0 errors.
2. **Milestone 2 Unit Tests**:
   - Command: `npx vitest run apps/provider/lib/net.test.ts apps/provider/app/api/health/route.test.ts apps/provider/lib/connectivity.test.ts apps/provider/lib/offline-banner.test.tsx`
   - Output: 4 test files passed, 35 tests passed, 0 failed (duration 2.73s).
3. **Reachability & Adversarial Suites**:
   - Command: `npx vitest run apps/provider/lib/reachability.test.ts apps/provider/lib/adversarial-milestone2.test.tsx apps/provider/lib/adversarial-net-connectivity.test.ts`
   - Output: 3 test files passed, 42 tests passed, 0 failed (duration 14.12s).
4. **Full Provider Vitest Suite**:
   - Command: `npx vitest run apps/provider`
   - Output: 34 test files passed, 273 tests passed, 0 failed (duration 31.93s).
5. **Full E2E APK Test Runner**:
   - Command: `node tests/e2e-provider-apk/run-all.mjs`
   - Output: 98 tests passed across Tiers 1–4, 0 failed (exit code 0).
6. **Security Ratchet Lint**:
   - Command: `node scripts/security-lint.mjs`
   - Output: All checks passed (0 errors, `/api/health` documented in allowlist).
7. **ESLint on Milestone 2 Files**:
   - Command: `npx eslint apps/provider/lib/net.ts apps/provider/lib/net.test.ts apps/provider/app/api/health/route.ts apps/provider/app/api/health/route.test.ts apps/provider/lib/reachability.ts apps/provider/lib/connectivity.ts apps/provider/lib/connectivity.test.ts apps/provider/components/offline-banner.tsx apps/provider/lib/offline-banner.test.tsx apps/provider/components/outbox-replayer.tsx`
   - Output: 0 errors, 0 warnings (exit code 0).

---

## 2. Logic Chain

1. **Systemic Resilience Under Hostile Mobile Conditions**:
   - The primary risk in field service mobile applications is unpredictable cellular latency and sudden signal loss.
   - Routing all network traffic through `netFetch` guarantees that every request terminates deterministically within bounds (10s read, 15s write, dynamic upload) with typed error outcomes (`ok`, `offline`, `timeout`, `auth`, `conflict`, `server`), preventing stuck spinners and UI freezes.
   - For idempotent requests, jittered exponential backoff with a 1s minimum delay bridges temporary packet loss without hammering the backend. Non-idempotent writes fail fast without retry.
2. **Tri-State Ground Truth**:
   - Hardware network indicators (`navigator.onLine` and `@capacitor/network`) cannot detect captive portals, dead gateways, or congested cell towers.
   - By pairing hardware state with lightweight `HEAD /api/health` RTT probes (zero DB, zero cookies, static headers, `Content-Length: 0`), the client reliably segments connectivity into `online` (RTT <= 1000ms), `weak` (RTT > 1000ms), and `offline` (unreachable or hardware down).
   - Single-flight promise sharing prevents bursts of probe requests, while background pausing stops radio wakeups when the app is inactive.
3. **Flapping Protection & Outbox Serialization**:
   - Network flapping could trigger cascading outbox replays. The replayer mutex and coalesced rerun pattern guarantee that in-flight replays complete atomically while queuing at most one subsequent pass to catch state changes.
4. **Zero Integrity Violations**:
   - Code was scrutinized for hardcoded responses, facade mocks, or shortcuts. All components contain complete, production-ready logic with full error handling and clean resource lifecycles.

---

## 3. Caveats

1. **OS-Level Doze Mode**:
   While `ReachabilityMonitor` and `ConnectivityManager` pause timers on visibility change and Capacitor app backgrounding, native OS-level deep sleep / doze mode will suspend JS timers entirely until the app is resumed, which is the expected and desired behavior for a hosted Capacitor shell.
2. **No Caveats**:
   No unresolved defects, failing tests, or unverified claims remain.

---

## 4. Conclusion

**Verdict: APPROVE**

Milestone 2 (P1a: Features 9, 10, 11) satisfies all architectural constraints, contract requirements, and adversarial stress criteria:
- `lib/net.ts` enforces 10s read, 15s write, dynamic upload timeouts, jittered backoff, and strict typed outcomes.
- `/api/health` provides zero-overhead reachability probing with strict no-cache headers.
- `reachability.ts` and `connectivity.ts` correctly deduplicate probes and derive `online`, `weak`, and `offline` states.
- `offline-banner.tsx` adheres strictly to light theme constraints and preserves 100% verbatim copy compatibility.
- `outbox-replayer.tsx` prevents concurrency race conditions under rapid flapping and cleans up native listeners on unmount.
- Zero integrity violations detected.

---

## 5. Verification Method

To independently reproduce and verify this review, execute the following commands from the repository root:

1. **Provider Workspace Typecheck**:
   ```powershell
   pnpm --filter @urban-assist/provider typecheck
   ```
   *Expected: Exit code 0, 0 errors.*

2. **Milestone 2 Focused Unit Tests**:
   ```powershell
   npx vitest run apps/provider/lib/net.test.ts apps/provider/app/api/health/route.test.ts apps/provider/lib/connectivity.test.ts apps/provider/lib/offline-banner.test.tsx
   ```
   *Expected: 4 passed test files, 35 passed tests.*

3. **Reachability and Adversarial Stress Tests**:
   ```powershell
   npx vitest run apps/provider/lib/reachability.test.ts apps/provider/lib/adversarial-milestone2.test.tsx apps/provider/lib/adversarial-net-connectivity.test.ts
   ```
   *Expected: 3 passed test files, 42 passed tests.*

4. **Full Provider Vitest Suite**:
   ```powershell
   npx vitest run apps/provider
   ```
   *Expected: 34 passed test files, 273 passed tests.*

5. **Full E2E Contract Test Runner**:
   ```powershell
   node tests/e2e-provider-apk/run-all.mjs
   ```
   *Expected: Exit code 0, 98/98 tests passed across Tiers 1-4.*

6. **Security Ratchet & ESLint Checks**:
   ```powershell
   node scripts/security-lint.mjs
   npx eslint apps/provider/lib/net.ts apps/provider/lib/net.test.ts apps/provider/app/api/health/route.ts apps/provider/app/api/health/route.test.ts apps/provider/lib/reachability.ts apps/provider/lib/connectivity.ts apps/provider/lib/connectivity.test.ts apps/provider/components/offline-banner.tsx apps/provider/lib/offline-banner.test.tsx apps/provider/components/outbox-replayer.tsx
   ```
   *Expected: Exit code 0, 0 errors, 0 warnings.*

Invalidation conditions:
- Any failure or regression in `netFetch` timeout handling, backoff jitter, or typed outcome discriminator.
- Any discrepancy between `deriveConnectivityState` RTT boundary (>1000ms = weak) and E2E test specifications.
- Any concurrent execution overlap in outbox replayer during flapping or rapid lifecycle events.
