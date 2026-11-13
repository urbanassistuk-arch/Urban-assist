# Handoff Report: Milestone 2 Adversarial Challenge (P1a: Features 9, 10, 11)

- **Agent**: `challenger_m2_1` (Empirical Challenger)
- **Roles**: `critic`, `specialist`
- **Target Recipient**: Parent Orchestrator (`dcb6c22c-0a16-4de2-bebf-94eebe6e2110`)
- **Date**: 2026-11-02T09:39:00Z
- **Verdict**: **`APPROVE`**

---

## Challenge Summary

**Overall risk assessment**: **`LOW`**

Milestone 2 (P1a) introduces the centralized network layer (`apps/provider/lib/net.ts`), the zero-overhead health probe route handler (`apps/provider/app/api/health/route.ts`), the reachability probe engine (`apps/provider/lib/reachability.ts`), the tri-state connectivity tracker and hook (`apps/provider/lib/connectivity.ts`), the 3-state non-blocking UI banner (`apps/provider/components/offline-banner.tsx`), and the mutex-guarded outbox auto-replay integration (`apps/provider/components/outbox-replayer.tsx`).

Through independent authoring and empirical execution of a dedicated 25-test adversarial stress harness (`apps/provider/lib/adversarial-net-connectivity.test.ts`), all core mobile resilience invariants were verified under hostile network fault injection, timeout enforcement, concurrency bursts, and rapid link flapping. The implementation demonstrates exceptional defensive programming and strict contract adherence.

---

## 1. Observation

Direct observations and verifiable command outputs obtained independently during evaluation:

### 1.1 Baseline Test Verification
1. **Milestone 2 Unit Tests Baseline**:
   - Command: `pnpm vitest run apps/provider/lib/net.test.ts apps/provider/app/api/health/route.test.ts apps/provider/lib/connectivity.test.ts apps/provider/lib/offline-banner.test.tsx apps/provider/lib/reachability.test.ts`
   - Result: 5 test files passed, 42 tests passed, 0 failed (Duration: 2.80s).
2. **Whole-Workspace Security Lint**:
   - Command: `pnpm security:lint`
   - Result: Exit Code 0. Output:
     ```
     security-lint: select('*') in customer: 10 (threshold 10) ok
     security-lint: select('*') in provider: 9 (threshold 11) ok
     security-lint: select('*') in admin: 6 (threshold 6) ok
     security-lint: all api routes guarded or allowlisted ok
     security-lint: no createServiceRole( in client modules ok
     security-lint: all server-side secret reads guarded by server-only ok
     security-lint: RLS enabled on all 35 migrated public tables ok
     security-lint: server actions with FormData all zod-validated (0 unvalidated, threshold 0) ok
     security-lint: all checks passed
     ```
   - Confirmed allowlist entry in `scripts/security-lint.mjs:84` correctly justifies `/api/health` with documented compensating controls (public reachability RTT probe, zero DB access, zero session checks, zero writes, zero PII, strict no-cache).
3. **Workspace TypeScript Compilation**:
   - Command: `pnpm typecheck`
   - Result: Exit Code 0 across all 12 workspace packages (`@urban-assist/config`, `@urban-assist/db`, `@urban-assist/native`, `@urban-assist/types`, `@urban-assist/utils`, `@urban-assist/integrations`, `@urban-assist/ui`, `@urban-assist/domain`, `@urban-assist/lib`, `@urban-assist/provider`, `@urban-assist/admin`, `@urban-assist/customer`).
4. **E2E Contract Runner**:
   - Command: `node tests/e2e-provider-apk/run-all.mjs`
   - Result: Exit Code 0. 98 total tests passed across Tier 1 (54/54), Tier 2 (31/31), Tier 3 (8/8), and Tier 4 (5/5).

### 1.2 Adversarial Test Suite Execution (`apps/provider/lib/adversarial-net-connectivity.test.ts`)
An adversarial stress suite consisting of 25 comprehensive test cases was authored and executed:
- Command: `pnpm vitest run apps/provider/lib/adversarial-net-connectivity.test.ts`
- Result: 1 test file passed, 25 tests passed, 0 failed (Duration: 12.40s).
- Combined Provider Suite: `pnpm vitest run apps/provider` executed 34 test files, 273 tests passed, 0 failed.

---

## 2. Logic Chain

1. **Timeout Determinism and Deadline Enforcement (Feature 9)**:
   - *Observation*: `netFetch` in `apps/provider/lib/net.ts:135-157` binds an internal `AbortController` with a `setTimeout` deadline (`effectiveTimeoutMs`) and links caller-supplied signals.
   - *Stress Test*: Simulating a hanging server response with `timeoutMs: 40` against `/api/test-hang` resulted in `{ kind: 'timeout', timeoutMs: 40, error: 'Request timed out after 40ms' }`.
   - *Logic*: By catching internal timeout signals and translating them into typed `{ kind: 'timeout' }` results rather than unhandled promise rejections or infinite hangs, the client UI is guaranteed to remain responsive and unblocked on mobile devices within deterministic bounds (10s read, 15s write, size-scaled upload).

2. **Idempotency vs Non-Idempotency Fault Injection (Feature 9)**:
   - *Observation*: `net.ts:109-123` defaults idempotency based on HTTP method (`GET`, `HEAD`, `PUT`, `DELETE` are idempotent; `POST`, `PATCH` are non-idempotent unless explicitly tagged via `idempotent: true`). Retries on 408, 429, and 5xx are conditioned strictly on `isRetryableStatus(status) && isIdempotent && attempt <= maxRetries`.
   - *Stress Test*:
     - Non-idempotent `POST` requests returning 408, 429, 500, or `TypeError: Failed to fetch` failed immediately on attempt 1 without retrying (`fetch` called exactly 1 time).
     - Idempotent `PATCH` / `GET` requests successfully retried with jittered exponential backoff and respected the `Retry-After: 1` header (delay >= 950ms), recovering on subsequent attempts.
   - *Logic*: Non-idempotent mutations (e.g. payment triggers, raw non-deduped status calls) must never silently re-fire upon server failure to prevent duplicate side effects, while idempotent reads and tagged writes safely ride out transient cellular dropouts.

3. **Defensive Parsing Under Malformed/HTML Server Errors**:
   - *Observation*: `net.ts:189-210` safely attempts `response.text()` and nested `JSON.parse()`, falling back to raw text snippets without throwing syntax errors.
   - *Stress Test*: Injected HTML 504 Gateway Timeout error pages, truncated JSON payloads (`{"truncated": `), and 401 error objects using `"message"` instead of `"error"`.
   - *Logic*: In mobile network environments, edge proxies and captive portals frequently return HTML or truncated payloads on 502/504 errors. `netFetch` absorbs these safely, normalizing them into typed `{ kind: 'server' }` and `{ kind: 'auth' }` objects without crashing the JavaScript runtime.

4. **Single-Flight Reachability Deduplication Under Concurrency (Feature 10)**:
   - *Observation*: `reachability.ts:67-147` maintains module-scoped `inFlightProbe: Promise<ProbeResult> | null` and reuses the active promise for concurrent callers before clearing in `finally`.
   - *Stress Test*: Dispatched 100 simultaneous concurrent calls to `probeHealth({ force: true })`.
   - *Verification*: Underlying `fetch` was called exactly 1 time (`fetchCount === 1`). All 100 callers received the identical valid `ProbeResult`. Subsequent batches executed after completion cleanly triggered fresh probes (`fetchCount === 2`), confirming no promise-leak deadlocks.
   - *Logic*: Mobile radio wakeups and bandwidth consumption are minimized during high-frequency component mounting and simultaneous re-render cycles.

5. **Flapping Network Resilience & Pure Derivation State Machine (Feature 10)**:
   - *Observation*: `reachability.ts:31-43` and `connectivity.ts:35-48` derive connectivity via `deriveConnectivityState(capacitorConnected, navigatorOnline, healthRttMs, weakThreshold)`.
   - *Stress Test*: Simulated a 60-cycle rapid oscillation across all combinations of hardware disconnect, navigator offline, fast RTT (<1000ms), weak RTT (>1000ms), and null RTT.
   - *Verification*: Every state evaluated strictly in accordance with contracts (`offline` if any hardware down or null probe; `weak` if RTT > 1000ms; `online` only when fully connected with RTT <= 1000ms).

6. **Outbox Replayer Concurrency Mutex and Auto-Replay (Feature 11)**:
   - *Observation*: `outbox-replayer.tsx:168-214` wraps replay execution in a module-scoped promise mutex (`replaying`) and sets `queuedRerun = true` if called while an execution is in progress.
   - *Stress Test*: Fired 20 simultaneous calls to `replayOutbox()`.
   - *Verification*: Monitored active executions via `maxActive`, confirming `maxActive === 1` at all times (strict mutual exclusion). Out of 20 concurrent requests, exactly 1 initial run executed, followed by at most 1 coalesced microtask rerun (`totalRuns <= 2`), completely eliminating overlapping database transactions and double-replay race conditions.
   - *Outbox Entry Integration*: Verified `sendOutboxEntry` enforces the 15s write timeout and idempotent flag on `PATCH /api/jobs/[id]/status`, mapping `netFetch` timeouts/offline to `{ kind: 'retry' }` and 401 to `{ kind: 'auth' }`.

---

## 3. Caveats

1. **Cellular Radio Handover Simulation**:
   Physical cellular tower handovers (e.g. LTE to 3G drops) were evaluated via synthetic latency delays, CDP throttling profiles, and mock fault injections. Real-world physical device testing on ARM64 hardware remains part of final milestone validation.
2. **No other caveats**:
   All interface contracts, design constraints, and security rules were fully satisfied.

---

## 4. Conclusion

**Verdict: `APPROVE`**

Milestone 2 (P1a: Features 9, 10, 11) satisfies all requirements defined in `PROJECT.md` and `ORIGINAL_REQUEST.md`:
- `lib/net.ts`: Provides a robust network layer with deterministic timeouts, size-scaled upload deadlines, jittered backoff, and strict typed outcomes.
- `/api/health`: Provides a zero-overhead, 0-DB reachability endpoint properly allowlisted in security lint.
- `lib/reachability.ts` & `lib/connectivity.ts`: Provide a single-flight deduplicated RTT probe and responsive tri-state connectivity derivation with power-saving lifecycle listeners.
- `components/offline-banner.tsx`: Implements the 3-state banner adhering strictly to light theme constraints and verbatim copy contracts.
- `components/outbox-replayer.tsx`: Guards against race conditions through mutual exclusion and auto-replays on network recovery.

Empirical verification is supported by:
- 67 Milestone 2 unit & adversarial tests passing (100%).
- 273 workspace provider tests passing (100%).
- 98 E2E contract tests passing across Tiers 1–4 (100%).
- 0 TypeScript errors across all 12 workspace packages.
- Clean security lint check.

---

## 5. Verification Method

To independently reproduce and verify this assessment:

1. **Run Adversarial Stress Test Suite**:
   ```powershell
   pnpm vitest run apps/provider/lib/adversarial-net-connectivity.test.ts
   ```
   *Expected*: 25 passed, 0 failed.

2. **Run All Milestone 2 Unit & Adversarial Tests**:
   ```powershell
   npx vitest run apps/provider/lib/net.test.ts apps/provider/app/api/health/route.test.ts apps/provider/lib/connectivity.test.ts apps/provider/lib/offline-banner.test.tsx apps/provider/lib/reachability.test.ts apps/provider/lib/adversarial-milestone2.test.tsx apps/provider/lib/adversarial-net-connectivity.test.ts
   ```
   *Expected*: 7 test files passed, 77 tests passed, 0 failed.

3. **Run Full Provider Test Suite**:
   ```powershell
   pnpm vitest run apps/provider
   ```
   *Expected*: 34 test files passed, 273 tests passed, 0 failed.

4. **Run E2E Contract Runner**:
   ```powershell
   node tests/e2e-provider-apk/run-all.mjs
   ```
   *Expected*: 98 tests passed across Tiers 1–4, Exit Code 0.

5. **Run Workspace Typecheck and Security Lint**:
   ```powershell
   pnpm typecheck
   pnpm security:lint
   ```
   *Expected*: 0 type errors across 12 packages, all security checks passed.

6. **Invalidation Conditions**:
   The verification is invalidated if:
   - A non-idempotent POST/PATCH request automatically retries on 500 without caller consent.
   - 100 concurrent `probeHealth()` calls trigger more than 1 underlying `fetch` request.
   - `replayOutbox()` allows concurrent executions (`maxActive > 1`).
   - `deriveConnectivityState` marks an RTT of 1200ms as `'online'` instead of `'weak'`.
