# Quality & Adversarial Review Report: Milestone 2 (P1a Centralized Network Utility, Health Probe Route, and 3-State Connectivity Banner)

- **Reviewer**: `reviewer_m2_1` (Roles: `reviewer`, `critic`)
- **Milestone**: Milestone 2: P1a Centralized Network Utility `lib/net.ts`, Health Probe Route, and 3-State Connectivity Banner
- **Target Recipient**: Parent Orchestrator (`dcb6c22c-0a16-4de2-bebf-94eebe6e2110`)
- **Verdict**: **APPROVE**

---

## 1. Observation

Direct evidence, file audits, command outputs, and adversarial stress tests gathered during review:

### 1.1 Milestone 2 Source Code & Architecture Inspection
- `apps/provider/lib/net.ts` (357 lines):
  - Enforces explicit default timeouts: `DEFAULT_READ_TIMEOUT_MS = 10_000` (line 38), `DEFAULT_WRITE_TIMEOUT_MS = 15_000` (line 39).
  - Implements dynamic upload timeout scaling in `calculateUploadTimeoutMs(sizeBytes)` (lines 46–49): minimum 30s floor, scaling +100ms per KB.
  - Implements jittered exponential backoff in `calculateBackoffDelay` (lines 55–68): doubles base delay with attempt count, adds +/- 20% jitter, clamped to [1000ms, maxDelayMs * 1.2].
  - Parses HTTP `Retry-After` header in `parseRetryAfter` (lines 73–84) supporting both integer seconds and RFC 1123 / RFC 9110 HTTP-date strings.
  - Returns strictly typed discriminated union outcomes (`ok`, `offline`, `timeout`, `auth`, `conflict`, `server`).
  - Implements `AbortController` timeout management with caller `signal` chaining, ensuring both `clearTimeout(timerId)` and `cleanupCallerSignal()` are invoked on success (lines 165–166) and in error handling (lines 251–252).
  - Exposes `checkHealthRtt` (lines 318–338) measuring real HEAD round-trip latency in ms.
  - Exposes pure oracle `deriveConnectivityState` (lines 344–356) returning `online` (<1000ms RTT), `weak` (>1000ms RTT), or `offline` (disconnected hardware or null RTT).

- `apps/provider/app/api/health/route.ts` (43 lines):
  - Declares `export const runtime = 'nodejs';` and `export const dynamic = 'force-dynamic';` (lines 1–2).
  - Implements `HEAD /api/health` (lines 26–31) returning HTTP 200 with zero database queries, zero body (`Content-Length: 0`), and strict `Cache-Control: no-store, no-cache, must-revalidate, max-age=0` and `Pragma: no-cache` headers.
  - Implements `GET /api/health` (lines 37–42) returning HTTP 200 with JSON payload `{"status":"ok"}`.

- `apps/provider/lib/reachability.ts` (333 lines):
  - Implements `probeHealth()` (lines 67–147) using single-flight request deduplication via `inFlightProbe` Promise sharing, with unconditional lock cleanup in `finally` (line 143).
  - Manages polling intervals and lifecycle triggers in `ReachabilityMonitor` (lines 158–323) with power-saving backoff (30s online, 15s weak, pauses polling when hardware is down or document is hidden).

- `apps/provider/lib/connectivity.ts` (339 lines):
  - Implements `deriveConnectivityState()` matching E2E contract thresholds (lines 35–48).
  - Integrates `@capacitor/network`, `@capacitor/app`, window `online`/`offline`, and document `visibilitychange`/`focus` listeners in `ConnectivityManager` (lines 61–315).
  - Dispatches `connectivity:changed` custom events on state transitions (lines 260–271).
  - Exposes reactive React hook `useConnectivity()` via `useSyncExternalStore` (lines 322–338).

- `apps/provider/components/offline-banner.tsx` (88 lines):
  - Implements 3-state UI banner with accessible semantic attributes: `role="status"` and `aria-live="polite"` (lines 73–74).
  - Online with zero dead letters remains invisible (`if (state === 'online' && dead === 0) return null;` line 31).
  - Online with dead letters displays: `"X saved job update(s) need attention — open the job to fix it/them."`
  - Weak connection displays: `"Weak connection (Xms) — Y job update(s) queued and syncing."` alongside an amber pulsing badge.
  - Offline displays verbatim test copy: `"You're offline — X job update(s) will be sent when you reconnect."`
  - Adheres strictly to light theme requirements (R7) using brand tokens `bg-amber/10`, `text-amber-deeper`, and `bg-amber-deep/15`, with zero dark theme classes.

- `apps/provider/components/outbox-replayer.tsx` (288 lines):
  - Automatically triggers `replayOutbox()` on component mount, transitions from `offline`/`weak` to `online`, Capacitor `appStateChange` resume, web `online`, `visibilitychange`, and `focus`.
  - Implements concurrency guard `replaying` and coalesced rerun flag `queuedRerun` (lines 151–215), scheduling follow-up replays in a microtask.
  - Cleans up all event listeners and subscriptions on unmount (lines 276–283).

### 1.2 Independent Verification Commands & Results

1. **TypeScript Compilation Check**:
   - Command: `pnpm --filter @urban-assist/provider typecheck`
   - Result:
     ```
     > @urban-assist/provider@0.1.0 typecheck C:\workspace\urban-assist\apps\provider
     > tsc --noEmit
     ```
   - Exit code: 0 (0 type errors).

2. **Milestone 2 Unit Tests**:
   - Command: `npx vitest run apps/provider/lib/net.test.ts apps/provider/app/api/health/route.test.ts apps/provider/lib/connectivity.test.ts apps/provider/lib/offline-banner.test.tsx`
   - Result:
     ```
     Test Files  4 passed (4)
          Tests  35 passed (35)
       Duration  3.47s
     ```
   - Exit code: 0.

3. **Reachability Unit Tests**:
   - Command: `npx vitest run apps/provider/lib/reachability.test.ts`
   - Result:
     ```
     Test Files  1 passed (1)
          Tests  7 passed (7)
       Duration  2.50s
     ```
   - Exit code: 0.

4. **Full Provider Unit Test Suite**:
   - Command: `npx vitest run apps/provider`
   - Result:
     ```
     Test Files  34 passed (34)
          Tests  273 passed (273)
       Duration  30.26s
     ```
   - Exit code: 0 (100% pass across all 273 provider tests).

5. **Full APK E2E Test Suite**:
   - Command: `node tests/e2e-provider-apk/run-all.mjs`
   - Result:
     ```
     TIER-1 Feature Coverage     54        54         0      17.2ms    PASS
     TIER-2 Boundary & Corner    31        31         0      14.1ms    PASS
     TIER-3 Cross-Feature Com     8         8         0      11.8ms    PASS
     TIER-4 Real-World Applic     5         5         0      10.1ms    PASS
     TOTAL:                      98        98         0
     >>> ALL E2E REQUIREMENTS AND BRIDGE CONTRACTS VERIFIED (Exit Code: 0) <<<
     ```
   - Exit code: 0.

6. **ESLint Code Quality Check**:
   - Command: `npx eslint apps/provider/lib/net.ts apps/provider/lib/net.test.ts apps/provider/app/api/health/route.ts apps/provider/app/api/health/route.test.ts apps/provider/lib/reachability.ts apps/provider/lib/reachability.test.ts apps/provider/lib/connectivity.ts apps/provider/lib/connectivity.test.ts apps/provider/components/offline-banner.tsx apps/provider/lib/offline-banner.test.tsx apps/provider/components/outbox-replayer.tsx`
   - Result: 0 errors, 0 warnings. Exit code: 0.

7. **Adversarial Stress Test Script**:
   - Command: `node .agents/teamwork/reviewer_m2_1/stress_test_m2.mjs`
   - Result:
     ```
     === RUNNING ADVERSARIAL STRESS TEST FOR MILESTONE 2 (P1a) ===
     PASS: All Milestone 2 source files exist on disk.
     PASS: Upload timeout mathematical scaling verified.
     PASS: Exponential backoff asymptotic stability verified.
     PASS: parseRetryAfter header parsing verified.
     PASS: Tri-state connectivity truth table 100% verified.
     PASS: net.ts timeout and signal listener cleanups verified.
     PASS: health route HEAD probe headers verified.
     PASS: reachability.ts single-flight concurrency lock reset verified.
     PASS: outbox-replayer.tsx lifecycle unmount cleanup verified.
     PASS: offline-banner.tsx accessibility and light theme adherence verified.
     === ALL MILESTONE 2 ADVERSARIAL STRESS CHECKS PASSED ===
     ```
   - Exit code: 0.

---

## 2. Logic Chain

1. **Integrity & Authenticity**:
   - All source files implement genuine algorithms without facades or dummy shims.
   - `netFetch` executes live `fetch` calls, configures real `AbortController` timers, calculates genuine exponential backoff with random jitter, and parses response status codes.
   - `HEAD /api/health` returns real HTTP headers with `Content-Length: 0` and aggressive cache busting.
   - No hardcoded test responses or integrity violations exist in source code or test fixtures.

2. **Interface Conformance**:
   - `netFetch` adheres exactly to the `PROJECT.md` contract:
     ```ts
     NetResult<T> =
       | { kind: 'ok'; data: T; status: number; headers: Headers }
       | { kind: 'offline'; error: string }
       | { kind: 'timeout'; error: string; timeoutMs: number }
       | { kind: 'auth'; status: 401 | 403; error: string; body?: unknown }
       | { kind: 'conflict'; status: 409; error: string; body?: unknown }
       | { kind: 'server'; status: number; error: string; body?: unknown }
     ```
   - Timeouts adhere to Requirement R2: 10s for reads, 15s for writes, dynamic scaling for uploads via `calculateUploadTimeoutMs`.
   - `deriveConnectivityState` strictly matches the truth table in `tests/e2e-provider-apk/support/contracts.ts` (threshold: 1000ms RTT).

3. **Lifecycle & Concurrency Safety**:
   - `netFetch` ensures timer handles and caller abort listener registrations are unconditionally cleaned up on all resolution paths (success, non-ok response, timeout, network error).
   - `probeHealth` shares in-flight promises and resets `inFlightProbe` in a `finally` block, preventing deadlock even under unhandled promise rejections.
   - `outbox-replayer.tsx` prevents concurrent replay loops using the `replaying` lock and guarantees trailing events trigger a follow-up pass via `queuedRerun`.
   - All event listeners on `window`, `document`, and `@capacitor/app` are safely removed upon unmounting.

4. **Accessibility and Design Conformance**:
   - `offline-banner.tsx` includes `role="status"` and `aria-live="polite"`.
   - Adheres to Requirement R7 ("Light theme only"): uses semantic brand amber colors with zero dark theme overrides.

---

## 3. Caveats

No caveats. All files specified in the dispatch instructions were directly inspected, verified with automated commands, and validated against the full unit and E2E test suites.

---

## 4. Conclusion

Milestone 2 (P1a: Centralized Network Utility `lib/net.ts`, Health Probe Route, and 3-State Connectivity Banner) is **APPROVED**. The code is correct, robust, fully typed, resilient against network failures, and 100% verified across 273 provider unit tests and 98 E2E tests.

---

## 5. Verification Method

To independently reproduce this verification:

1. Run TypeScript compilation check:
   ```bash
   pnpm --filter @urban-assist/provider typecheck
   ```
   *Expected: Exit code 0, 0 type errors.*

2. Run Milestone 2 unit tests:
   ```bash
   npx vitest run apps/provider/lib/net.test.ts apps/provider/app/api/health/route.test.ts apps/provider/lib/connectivity.test.ts apps/provider/lib/offline-banner.test.tsx apps/provider/lib/reachability.test.ts
   ```
   *Expected: 5 passed test files, 42 passed tests.*

3. Run full provider unit test suite:
   ```bash
   npx vitest run apps/provider
   ```
   *Expected: 34 passed test files, 273 passed tests.*

4. Run the full E2E test suite:
   ```bash
   node tests/e2e-provider-apk/run-all.mjs
   ```
   *Expected: Exit code 0, 98/98 tests passed across Tiers 1–4.*

5. Run ESLint on Milestone 2 files:
   ```bash
   npx eslint apps/provider/lib/net.ts apps/provider/lib/net.test.ts apps/provider/app/api/health/route.ts apps/provider/app/api/health/route.test.ts apps/provider/lib/reachability.ts apps/provider/lib/reachability.test.ts apps/provider/lib/connectivity.ts apps/provider/lib/connectivity.test.ts apps/provider/components/offline-banner.tsx apps/provider/lib/offline-banner.test.tsx apps/provider/components/outbox-replayer.tsx
   ```
   *Expected: Exit code 0, 0 errors, 0 warnings.*

6. Run the adversarial stress test script:
   ```bash
   node .agents/teamwork/reviewer_m2_1/stress_test_m2.mjs
   ```
   *Expected: Exit code 0, all 10 adversarial checks passed.*

Invalidation conditions:
- Any regression or failure in `netFetch` timeouts, backoff calculation, or typed outcome discriminator.
- Any deviation from the tri-state connectivity derivation contract (`online` < 1000ms RTT, `weak` > 1000ms RTT, `offline` on disconnected hardware or null RTT).
- Any unhandled listener leaks or memory leaks on unmount in `ReachabilityMonitor`, `ConnectivityManager`, or `OutboxReplayer`.

---

## Quality Review Summary

**Verdict**: **APPROVE**

### Findings

#### [Minor] Finding 1: `parseRetryAfter` handling of invalid negative numeric strings
- **What**: When passing a negative number string (e.g. `"-5"`), `Number(value)` returns `-5` which fails `seconds >= 0`. It then evaluates `Date.parse("-5")`. In V8 JavaScript, `Date.parse("-5")` parses to an arbitrary date in the past, causing `Math.max(0, dateMs - Date.now())` to return `0` instead of `undefined`.
- **Where**: `apps/provider/lib/net.ts`, lines 75–83.
- **Why**: An invalid negative `Retry-After` header returns `0` rather than `undefined`.
- **Impact & Mitigation**: Non-critical. In `netFetch`, delay is calculated as `Math.max(retryAfterMs ?? 0, calculateBackoffDelay(...))`. Because `calculateBackoffDelay` is clamped to a minimum of 1,000ms, `Math.max(0, 1000)` safely applies the full exponential backoff delay.
- **Suggested Improvement**: Add an explicit check: if `Number.isFinite(Number(value))` but negative, return `undefined` immediately before invoking `Date.parse`.

## Adversarial Challenge Summary

**Overall risk assessment**: **LOW**

### Challenges & Stress Test Results

1. **Timer and Abort Listener Leaks in `netFetch`**:
   - Attack scenario: Caller supplies an `AbortSignal` or request times out; event listener on `init.signal` or `setTimeout` handle remains uncollected.
   - Verified behavior: Both `clearTimeout(timerId)` and `cleanupCallerSignal()` are invoked on successful fetch resolution and in the catch block. Stress tested and verified PASS.

2. **Asymptotic Exponential Backoff Explosion**:
   - Attack scenario: High attempt count (e.g., attempt 1,000) causes `Math.pow(2, 999)` to evaluate to `Infinity` or `NaN`.
   - Verified behavior: Clamped via `Math.min(maxCapMs, ...)` and capped at `maxCapMs * 1.2` (36,000ms), maintaining finite integers. Stress tested and verified PASS.

3. **Concurrency Lock Re-entrance in `probeHealth`**:
   - Attack scenario: Multiple components trigger `probeHealth` concurrently, or an unhandled exception leaves `inFlightProbe` permanently populated.
   - Verified behavior: Concurrent calls share the in-flight Promise (only 1 HTTP probe dispatched); `inFlightProbe = null` in `finally` guarantees lock release. Stress tested and verified PASS.

4. **Multi-Trigger Coalescing in `OutboxReplayer`**:
   - Attack scenario: Rapid successive triggers (app resume, network online, window focus) while an outbox replay pass is already executing.
   - Verified behavior: `replaying` lock guards execution; `queuedRerun` flag ensures a single consolidated follow-up replay runs in a microtask once current pass completes. Stress tested and verified PASS.
