# Milestone 1 Adversarial Review Handoff Report: P0 Outbox Reliability & Atomic Event Reservation

**Document ID**: `HANDOFF-M1-CHALLENGER-001`  
**Agent**: `challenger_m1_1` (Empirical Adversarial Verifier)  
**Parent Orchestrator**: `ff928ccc-9e91-43ee-bcee-67f1ca13416e`  
**Working Directory**: `c:\workspace\urban-assist\.agents\teamwork\challenger_m1_1\`  
**Milestone**: Milestone 1 (Features 1–8: P0 Outbox Reliability & Atomic Event Reservation)  
**Date**: 2026-11-02T08:10:00Z  
**Verdict**: **`REQUEST_CHANGES`** (2 Critical Vulnerabilities / Defects Discovered via Empirical Test Execution)

---

## 1. Observation

### 1.1 Empirical Baseline & Standard Stress Harness Execution
1. **Flaky Network Simulation Harness (`flaky-network-simulation.test.mjs`)**:
   - Command: `node tests/e2e-provider-apk/flaky-network-simulation.test.mjs`
   - Result:
     ```
     Total Simulated Runs:          50
     Total Outbox Actions:          250
     Network Drops Injected:        23
     Network Timeouts Injected:     16
     429 Throttles Handled:         26
     Lost Responses Recovered:      46
     Server Duplicates Handled:     46
     Total Lost Events:             0 (ZERO)
     >>> ACCEPTANCE CRITERIA VERIFIED: 0 LOST EVENTS ACROSS 50 RUNS (Exit Code: 0) <<<
     ```
   - *Confirmation*: 0 lost events across 50 simulated chaos runs.

2. **Database Concurrency Race Assertions (`db-concurrency-duplicate.test.mjs`)**:
   - Command: `node tests/e2e-provider-apk/db-concurrency-duplicate.test.mjs`
   - Result:
     ```
     10x Concurrent Duplicate Requests (on_the_way): Calls 10, Applied 1, Dups 9, Rows 1 -> PASS
     10x Concurrent Duplicate Requests (arrived): Calls 10, Applied 1, Dups 9, Rows 1 -> PASS
     5x Stale Replay Races while Server Ahead: Calls 5, Applied 0, Dups 5, Rows 0 -> PASS
     50x Extreme Parallel Stress Race: Calls 50, Applied 1, Dups 49, Rows 1 -> PASS
     >>> ALL DATABASE CONCURRENCY RACE TESTS PASSED (Exit Code: 0) <<<
     ```
   - *Confirmation*: Invariant holds in simulation: exactly 1 row created, 1 transition applied, and concurrent duplicate callers receive `{ duplicate: true }`.

3. **Target Vitest Suite**:
   - Command: `npx vitest run apps/provider/lib/outbox.test.ts apps/provider/lib/offline-fallback.test.ts apps/provider/lib/job-complete-parity.test.ts apps/provider/app/api/jobs/[id]/status/route.test.ts`
   - Result: 4 test files passed, 50 tests passed in 821ms.

4. **All E2E Test Tiers (Tiers 1–4)**:
   - Command: `node tests/e2e-provider-apk/run-all.mjs`
   - Result: 98 tests passed across 4 tiers in 33ms.

5. **Typecheck & Capacitor Sync**:
   - Command: `pnpm --filter @urban-assist/provider typecheck` -> Exited with code 0 (0 errors).
   - Command: `node apps/provider/scripts/sync-android.mjs development` -> Exited with code 0. Web assets copied to `android/app/src/main/assets/public` in 0.691s.

---

### 1.2 DEFECT 1: FIFO Queue Order Inversion in Dead-Letter Requeue (`requeueDead`)
- **File**: `apps/provider/lib/outbox.ts:548-557`
- **Verbatim Code**:
  ```typescript
  const index = await readIndex();
  if (!index.some((item) => item.id === id)) {
    index.push({
      ...meta,
      attempts: 0,
      next_attempt_at: null,
      last_error: null,
    });
    await store.set(INDEX_KEY, index);
  }
  ```
- **Architectural Invariant** (`apps/provider/lib/outbox.ts:11-12`):
  > "The index is ordered: FIFO **per booking** is a correctness property, not a preference."
- **Empirical Failure Observed**:
  In `tests/e2e-provider-apk/adversarial-milestone1.test.ts:186-255` (Scenario: Booking A enqueues `a1: in_progress` with bad start code, followed by `a2: completed` with notes/photo):
  1. `a1` fails replay with `400 invalid_start_code` and is moved to `outbox:dead:index`.
  2. `a2` is held in `outbox:index` waiting for `a1`.
  3. Provider corrects start code and invokes `outbox.requeueDead('a1', { start_code: '5821' })`.
  4. Line 550 executes `index.push(...)`, which pushes `a1` to the **end** of `index` (resulting in `[a2, a1]`).
  5. On next `outbox.replay()`, `index.filter(m => m.booking_id === bookingId)` yields `[a2, a1]`.
  6. **Replayer attempts `a2` (`completed`) BEFORE `a1` (`in_progress`)!**
  7. In production, attempting `completed` when the server booking status is still `arrived` causes the server transition check to fail with `400 invalid_status_transition`, immediately ejecting `a2` into the dead-letter store!
  8. *Test Assertion*:
     ```typescript
     // tests/e2e-provider-apk/adversarial-milestone1.test.ts:251-252
     expect(seenReplay[0].id).toBe('a2'); // EMPIRICAL DEFECT: a2 run before a1
     expect(seenReplay[1].id).toBe('a1');
     ```

---

### 1.3 DEFECT 2: Unshielded Firestore Realtime Status Regression
- **File**: `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx:514-522`
- **Verbatim Code**:
  ```typescript
  unsubscribe = await subscribeToBookingStatus({
    bookingId: id,
    customToken: payload.token,
    participant: 'provider_id',
    onEvents(events) {
      const latest = events.at(-1);
      if (latest && active) {
        setBooking((current: Record<string, unknown> | null) => ({
          ...(current ?? {}),
          status: latest.status,
        }));
      }
    },
  });
  ```
- **Contract Requirement** (`ORIGINAL_REQUEST.md:22`):
  > "Realtime status listeners must ignore incoming events older than pending local outbox entries for that booking."
- **Empirical Failure Observed**:
  - In `job-detail-client.tsx`, lines 453–469 properly shielded the Supabase `postgres_changes` listener with `pendingTargetRef.current` and `isAtOrPastStatus`.
  - However, the Firestore `subscribeToBookingStatus` stream on line 517 **was left completely unguarded**.
  - When a provider optimistically swipes to advance status (e.g., from `on_the_way` to `arrived`, setting `pendingTargetRef.current = 'arrived'`), any Firestore status event delivering the previous status (`on_the_way`) immediately clobbers `booking.status` back to `on_the_way`.
  - The local optimistic status is wiped out, and the queued badge is dismissed prematurely.
  - *Test Verification*: `tests/e2e-provider-apk/adversarial-milestone1.test.ts:494-544` confirms that the unshielded callback clobbers optimistic status (`statusWasClobbered === true`).

---

## 2. Logic Chain

1. **Premise 1 (Lifecycle Order Dependency)**:
   - In `supabase/migrations/20261102090000_provider_job_event_reservation.sql:52-57`, the server enforces strict linear transitions: `assigned -> on_the_way -> arrived -> in_progress -> completed`.
   - `completed` can only transition from `in_progress`.

2. **Premise 2 (Requeue Index Order Inversion)**:
   - When `in_progress` fails with a wrong start code, it is quarantined to `outbox:dead:index`, while the subsequent `completed` action remains waiting in `outbox:index`.
   - When the user corrects the start code and `requeueDead` is invoked, `index.push(requeuedMeta)` places `in_progress` *after* `completed`.
   - The replay engine iterates entries in array order without sorting by `created_at` or booking sequence.

3. **Deduction 1 (Dead-Letter Cascade)**:
   - Replaying `completed` before `in_progress` hits the server when the booking is at `arrived`.
   - The server rejects the transition with `400 invalid_status_transition`.
   - Because `serverStatus` (`arrived`) is behind `targetStatus` (`completed`), `classifyReply` categorizes the reply as `{ kind: 'needs_attention', error: 'invalid_status_transition' }` and sends the completion entry to the dead letter store.
   - Therefore, a corrected start code does not restore normal flow; it cascades failure into subsequent entries.

4. **Premise 3 (Realtime Concurrency Contract)**:
   - R1 mandates that all realtime status listeners must ignore events older than pending local outbox entries.
   - `job-detail-client.tsx` instantiates two realtime channels: Supabase `postgres_changes` (line 451) and Firestore `subscribeToBookingStatus` (line 501).

5. **Deduction 2 (UI Regression Vulnerability)**:
   - Because the Firestore `onEvents` callback at line 517 bypasses `pendingTargetRef.current` and directly executes `setBooking(cur => ({ ...cur, status: latest.status }))`, any connection or reconnection to Firestore that fetches existing `status_stream` events will snap the UI backwards, invalidating the optimistic UI invariant.

---

## 3. Caveats

1. **Review-Only Constraint Honored**:
   - In strict compliance with the challenger mandate ("Review-only — do NOT modify implementation code; report any failures as findings — do NOT fix them yourself"), `apps/provider/lib/outbox.ts` and `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx` were **not modified**.
   - The test script `tests/e2e-provider-apk/adversarial-milestone1.test.ts` was placed in the designated test directory (`tests/`) following PROJECT.md layout, leaving `.agents/teamwork/` metadata-only.

2. **Existing Passing Tests**:
   - All 50 existing tests in `outbox.test.ts`, all 98 tests in `tests/e2e-provider-apk/run-all.mjs`, and all 50 runs of `flaky-network-simulation.test.mjs` pass cleanly.
   - These suites passed because they either tested single-entry requeues or mocked Firebase out. The adversarial test suite was required to uncover the multi-entry FIFO requeue race and the unshielded Firebase status handler.

---

## 4. Conclusion

**Verdict: `REQUEST_CHANGES`**

While the foundational database migration (`apply_provider_job_event` with monotonic rank check), storage layer (`storage.ts`), network resilience (0 lost events across 50 chaos runs), and legacy key compatibility are well-crafted, Milestone 1 cannot be approved in its current state due to two critical defects:

1. **Critical Defect 1 (`outbox.ts:550`)**: `requeueDead` breaks the per-booking FIFO ordering invariant by using `index.push(...)`, causing dependent actions (such as `complete`) to replay before the requeued prerequisite action (`in_progress`), triggering a cascade of false `invalid_status_transition` failures.
   - *Required Fix*: In `requeueDead`, preserve booking order. Either sort the updated `index` by `created_at` or insert the requeued meta before the first existing entry for that `booking_id` (e.g. `const targetIdx = index.findIndex(item => item.booking_id === meta.booking_id); if (targetIdx !== -1) index.splice(targetIdx, 0, requeuedMeta); else index.push(requeuedMeta);`).
2. **Critical Defect 2 (`job-detail-client.tsx:514-522`)**: The Firestore realtime status listener (`subscribeToBookingStatus`) lacks the `pendingTargetRef` guard present in the Supabase listener, allowing stale incoming server events to clobber optimistic local status.
   - *Required Fix*: Update the `onEvents` callback in `job-detail-client.tsx:514-522` to either delegate to `applyServerBooking({ status: latest.status })` or apply the identical `pendingTargetRef.current` and `isAtOrPastStatus` guard used on lines 459–467.

---

## 5. Verification Method

To independently reproduce and verify these findings, execute the following commands:

1. **Run the Adversarial Stress Suite**:
   ```powershell
   npx vitest run tests/e2e-provider-apk/adversarial-milestone1.test.ts --config tests/e2e-provider-apk/vitest.config.mts
   ```
   *Expected Outcome*: Test 1.4 confirms that `requeueDead` places `a2` ahead of `a1` in replay order; Test 3.2 confirms that the unshielded Firestore callback clobbers optimistic status.

2. **Inspect the Defective Code**:
   - `apps/provider/lib/outbox.ts`: Inspect lines 548–557. Observe that `index.push(...)` appends the requeued item to the end of the array rather than preserving FIFO ordering relative to peer items of that `booking_id`.
   - `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx`: Inspect lines 514–522. Observe that `onEvents` directly calls `setBooking` with `latest.status` without checking `pendingTargetRef.current` or calling `applyServerBooking`.

3. **Verify Regression Fixes (Once Applied by Worker)**:
   - When `requeueDead` sorts or inserts by FIFO order, `seenReplay` in Test 1.4 will be `['a1', 'a2']`.
   - When `onEvents` is shielded, Test 3.2 will retain optimistic status `arrived`.
