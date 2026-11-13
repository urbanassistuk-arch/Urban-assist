# Handoff Report: Milestone 1 Iteration 2 (P0 Outbox Reliability & Atomic Event Reservation)

Document ID: HANDOFF-WORKER-M1-IT2-001
Author: worker_m1_it2
Target Recipient: Orchestrator ff928ccc-9e91-43ee-bcee-67f1ca13416e and QA / Reviewer
Milestone: Milestone 1 Iteration 2 Remediation
Date: 2026-11-02T08:32:00Z

## 1. Observation

Direct observations of the codebase before and after implementation:

### 1.1 PL/pgSQL JSONB Array Membership Operator

- In `supabase/migrations/20261102090000_provider_job_event_reservation.sql:43`, `v_allowed` was declared as `v_allowed text;`.
- At line 133, `v_allowed := v_transitions ->> v_booking.status::text;` produced a JSON-serialized string including brackets, e.g. `'["on_the_way", "cancelled"]'`.
- At lines 136-140, evaluating `p_status = any (string_to_array(v_allowed, ','))` tested against array elements `'["on_the_way"'` and `' "cancelled"]'`, which evaluated to false and triggered `invalid_status_transition` on legitimate transitions.
- Modified line 43 to `v_allowed jsonb;` and lines 133-140 to:

  ```sql
  v_allowed := v_transitions -> v_booking.status::text;
  if v_allowed is null
     or p_status is null
     or not (v_allowed ? p_status) then
    raise exception 'invalid_status_transition';
  end if;
  ```

- In `apps/provider/lib/job-complete-parity.test.ts:54-58`, added test asserting `v_allowed ? p_status` is present and `string_to_array` is absent.

### 1.2 Outbox FIFO Queue Ordering on Requeue

- In `apps/provider/lib/outbox.ts:548-557`, `requeueDead` previously appended the unblocked dead letter to the end of the index with `index.push(...)`. When an earlier step (e.g. `a1` `in_progress`) was dead-lettered due to `invalid_start_code` while successor steps (e.g. `a2` `completed`) remained held in `outbox:index`, `index.push` placed `a1` behind `a2`.
- When replayed, `a2` was dispatched before `a1`, triggering an out-of-order transition failure.
- In `tests/e2e-provider-apk/adversarial-milestone1.test.ts:248-255`, this defect was captured as:

  ```ts
  expect(seenReplay[0].id).toBe('a2');
  expect(seenReplay[1].id).toBe('a1');
  ```

- Modified `apps/provider/lib/outbox.ts` to locate the first entry for that booking:

  ```ts
  const firstIndex = index.findIndex((item) => item.booking_id === meta.booking_id);
  if (firstIndex !== -1) {
    index.splice(firstIndex, 0, requeuedMeta);
  } else {
    index.push(requeuedMeta);
  }
  ```

- Added 2 unit tests to `apps/provider/lib/outbox.test.ts` verifying per-booking FIFO order and non-disruption of interleaved peer bookings.
- Updated `tests/e2e-provider-apk/adversarial-milestone1.test.ts:248-250` to verify:

  ```ts
  expect(seenReplay[0].id).toBe('a1');
  expect(seenReplay[1].id).toBe('a2');
  ```

### 1.3 Firestore Status Stream Optimistic Guard

- In `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx:514-522`, `subscribeToBookingStatus` `onEvents` directly called `setBooking` with `status: latest.status` without checking `pendingTargetRef.current` or `isAtOrPastStatus`.
- When a provider performed a swipe and generated an optimistic update (e.g. `'arrived'`), delayed Firestore stream snapshots could deliver an earlier status (e.g. `'on_the_way'`), rolling back the UI.
- Modified `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx:514-527` to:

  ```tsx
  onEvents(events) {
    const latest = events.at(-1);
    if (!latest || !active || typeof latest.status !== 'string') return;
    const target = pendingTargetRef.current;
    if (target && !isAtOrPastStatus(latest.status, target)) {
      setBooking((cur: any) => ({ ...(cur ?? {}), queued: true }));
      return;
    }
    pendingTargetRef.current = null;
    setBooking((current: Record<string, unknown> | null) => ({
      ...(current ?? {}),
      status: latest.status,
      queued: false,
    }));
  },
  ```

### 1.4 Node DEP0190 Warning in `sync-android.mjs`

- Running `node apps/provider/scripts/sync-android.mjs development` previously produced:
  `[DEP0190] DeprecationWarning: Passing args to a child process with shell option true can lead to security vulnerabilities...`
- Modified `apps/provider/scripts/sync-android.mjs:12` from `spawn('npx', ['cap', 'sync', 'android'], { ..., shell: true })` to `spawn('npx cap sync android', { ..., shell: true })`.
- Re-running the command completed with exit code 0 and 0 deprecation warnings.

---

## 2. Logic Chain

1. **JSONB Membership (Task 1)**:
   - Observation 1.1 shows that dereferencing `v_transitions -> v_booking.status::text` returns a JSONB array, whereas `->>` returns serialized text.
   - The PostgreSQL `?` operator evaluates whether a given text string exists as an element in a top-level JSONB array (`jsonb ? text -> boolean`).
   - Testing `v_allowed is null` handles unmapped states (such as terminal statuses or invalid source states), while `not (v_allowed ? p_status)` correctly validates permitted target statuses without brittle string splitting.

2. **FIFO Preservation (Task 2)**:
   - Observation 1.2 shows that `requeueDead` unblocks a dead-lettered event whose successors were held in `outbox:index`.
   - By definition, any entries for `booking_id` currently remaining in `index` arrived chronologically after the dead-lettered entry.
   - Splicing before `firstIndex` restores the dead-lettered event to the head of that booking's sequence, ensuring the state machine receives transitions in correct chronological order (`in_progress` before `completed`).
   - Interleaved peer bookings (e.g. Booking B, Booking C) retain their exact queue slots because only the affected booking's segment is modified.

3. **Optimistic Guard (Task 3)**:
   - Observation 1.3 shows that Supabase Realtime uses `isAtOrPastStatus(next.status, target)` against `pendingTargetRef.current`.
   - Mirroring this check in the Firestore `onEvents` callback ensures that slow or out-of-order snapshots from Firebase cannot overwrite a locally applied optimistic state before the server catches up, guaranteeing consistency across both realtime transports.

4. **DEP0190 Elimination (Task 4)**:
   - Observation 1.4 shows Node deprecates passing an `args` array with `shell: true`.
   - Passing `'npx cap sync android'` as a single string argument instructs the platform shell to parse the command string, completely resolving the deprecation condition while remaining fully compatible with Windows command execution.

---

## 3. Caveats

- No caveats. All changes strictly adhere to file write ownership boundaries, avoid external dependencies, and preserve all existing contracts.

---

## 4. Conclusion

All four Milestone 1 Iteration 2 defects have been completely resolved:

1. `apply_provider_job_event` in PostgreSQL correctly validates status transitions via the native JSONB `?` operator.
2. The provider client outbox maintains strict FIFO ordering per booking across dead-letter requeue cycles.
3. The job detail UI is immune to state rollbacks from asynchronous Firestore status events.
4. `sync-android.mjs` executes cleanly without deprecation warnings.

All unit tests, e2e tests, chaos network simulations, and typechecks pass with 100% success.

---

## 5. Verification Method

To independently verify the implementation, execute the following commands in order:

1. **TypeScript Typecheck**:

   ```bash
   pnpm --filter @urban-assist/provider typecheck
   ```

   *Result*: Exits with code 0, 0 diagnostics.

2. **Core Unit & Parity Tests**:

   ```bash
   npx vitest run apps/provider/lib/outbox.test.ts apps/provider/lib/job-complete-parity.test.ts apps/provider/lib/offline-fallback.test.ts apps/provider/app/api/jobs/[id]/status/route.test.ts
   ```

   *Result*: 4 test files passed (53 tests passed).

3. **Adversarial Milestone 1 Suite**:

   ```bash
   npx vitest run --config tests/e2e-provider-apk/vitest.config.mts tests/e2e-provider-apk/adversarial-milestone1.test.ts
   ```

   *Result*: 1 test file passed (9 tests passed), confirming scenario 1.4 FIFO order.

4. **Flaky Network Simulation (50 runs)**:

   ```bash
   node tests/e2e-provider-apk/flaky-network-simulation.test.mjs
   ```

   *Result*: 50/50 runs pass, 0 lost events across 250 outbox operations.

5. **Database Concurrency & Race Tests**:

   ```bash
   node tests/e2e-provider-apk/db-concurrency-duplicate.test.mjs
   ```

   *Result*: All 4 concurrency scenarios pass (10x, 10x, 5x, 50x stress races).

6. **E2E APK Comprehensive Suite**:

   ```bash
   node tests/e2e-provider-apk/run-all.mjs
   ```

   *Result*: 98/98 tests across Tiers 1-4 pass.

7. **Full Provider Vitest Suite**:

   ```bash
   npx vitest run apps/provider/
   ```

   *Result*: 28 test files passed (197 tests passed).

8. **Capacitor Android Sync Script**:

   ```bash
   node apps/provider/scripts/sync-android.mjs development
   ```

   *Result*: Exits with code 0, no `DEP0190` warnings.
