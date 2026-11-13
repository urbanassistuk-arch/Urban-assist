# Handoff Report: Milestone 1 Iteration 2 Adversarial Verification

- **Document ID**: `HANDOFF-CHALLENGER-M1-ROUND2-2-001`
- **Agent**: `challenger_m1_round2_2` (Empirical Challenger / Adversarial Verifier)
- **Target Recipient**: Orchestrator `ff928ccc-9e91-43ee-bcee-67f1ca13416e`
- **Milestone**: Milestone 1 Iteration 2 (P0 Outbox Reliability & Atomic Event Reservation)
- **Date**: 2026-11-02T08:43:00Z
- **Verdict**: **`APPROVE`**

---

## 1. Observation

Direct observations obtained through independent execution of verification suites, static analysis, and adversarial stress tests:

### 1.1 PostgreSQL JSONB Array Membership Operator
- **Target**: `supabase/migrations/20261102090000_provider_job_event_reservation.sql`
- **Lines 43, 133–141**:
  ```sql
  v_allowed jsonb;
  ...
  v_allowed := v_transitions -> v_booking.status::text;
  if v_allowed is null
     or p_status is null
     or not (v_allowed ? p_status) then
    raise exception 'invalid_status_transition';
  end if;
  ```
- **Finding**: In the previous iteration, `v_allowed` was declared as `text` and evaluated with `string_to_array(v_allowed, ',')`, which caused JSON array brackets `'["on_the_way", "cancelled"]'` to corrupt string splitting into `'["on_the_way"'`. The remediated SQL uses native JSONB dereferencing (`->`) and the JSONB array membership operator (`?`).
- **Empirical Test**: `apps/provider/lib/job-complete-parity.test.ts:54-58` passed, asserting `v_allowed ? p_status` is present and `string_to_array` is absent. `tests/e2e-provider-apk/challenger-round2-stress.spec.ts:107-129` confirmed correct handling across all valid and invalid transition permutations.

### 1.2 Outbox FIFO Ordering Preservation during `requeueDead`
- **Target**: `apps/provider/lib/outbox.ts:548-563`
- **Implementation**:
  ```ts
  const firstIndex = index.findIndex((item) => item.booking_id === meta.booking_id);
  if (firstIndex !== -1) {
    index.splice(firstIndex, 0, requeuedMeta);
  } else {
    index.push(requeuedMeta);
  }
  ```
- **Finding**: When an earlier event (`a1` `in_progress`) is moved to dead letter due to `invalid_start_code`, subsequent events (`a2` `completed`) remain held in `outbox:index`. Splicing before `firstIndex` re-inserts `a1` immediately ahead of `a2`.
- **Empirical Test**:
  - `tests/e2e-provider-apk/adversarial-milestone1.test.ts:248-250` (Scenario 1.4) executed and asserted:
    ```ts
    expect(seenReplay[0].id).toBe('a1');
    expect(seenReplay[1].id).toBe('a2');
    ```
    Passed with 0 errors.
  - `apps/provider/lib/outbox.test.ts:170-224` passed, verifying FIFO order under replay.
  - `tests/e2e-provider-apk/challenger-round2-stress.spec.ts:31-86` verified multi-booking, multi-event interleaved FIFO invariants (`a1` inserted ahead of `[a2, a3, a4]` without disrupting peer booking `BookingB`).

### 1.3 Firestore Realtime Status Stream Optimistic Guard
- **Target**: `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx:514-528`
- **Implementation**:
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
- **Finding**: Parity with Supabase Realtime channel guard (lines 460-468) is achieved. Out-of-order or delayed Firestore status events that lag behind `pendingTargetRef.current` are rejected from modifying `status`, preventing UI regressions from optimistic swipe states.
- **Empirical Test**:
  - `tests/e2e-provider-apk/adversarial-milestone1.test.ts:493-543` (Test 3.2) verified the vulnerability model and shielded fix.
  - `tests/e2e-provider-apk/challenger-round2-stress.spec.ts:131-177` verified stream tolerance against stale statuses, empty arrays, null values, and numeric inputs.

### 1.4 Node DEP0190 Warning Elimination
- **Target**: `apps/provider/scripts/sync-android.mjs:12`
- **Implementation**:
  ```javascript
  const child = spawn('npx cap sync android', {
    cwd: providerRoot,
    env: { ...process.env, CAPACITOR_ENV: env },
    stdio: 'inherit',
    shell: true,
  });
  ```
- **Finding**: Executing `node apps/provider/scripts/sync-android.mjs development` ran with exit code 0 and emitted **ZERO** deprecation warnings:
  ```
  [Capacitor Sync] Target Environment: CAPACITOR_ENV=development
  √ Copying web assets from public to android\app\src\main\assets\public in 383.68ms
  √ Creating capacitor.config.json in android\app\src\main\assets in 1.07ms
  √ copy android in 445.82ms
  √ Updating Android plugins in 19.22ms
  √ update android in 150.76ms
  [info] Sync finished in 0.696s
  [Capacitor Sync] Sync completed successfully.
  ```

### 1.5 Execution Suite Results
1. `npx vitest run --config tests/e2e-provider-apk/vitest.config.mts tests/e2e-provider-apk/adversarial-milestone1.test.ts`:
   - Result: **1 file passed (9 tests passed)**.
2. `node tests/e2e-provider-apk/flaky-network-simulation.test.mjs`:
   - Result: **50/50 runs passed, 0 lost events across 250 outbox operations**.
3. `node tests/e2e-provider-apk/db-concurrency-duplicate.test.mjs`:
   - Result: **All 4 concurrency scenarios passed (10x, 10x, 5x, 50x parallel races)**.
4. `node tests/e2e-provider-apk/run-all.mjs`:
   - Result: **98/98 tests passed across Tiers 1–4 in 35ms**.
5. `pnpm --filter @urban-assist/provider typecheck`:
   - Result: **Exit code 0, 0 diagnostic errors**.
6. `npx vitest run apps/provider/`:
   - Result: **28 files passed (197 tests passed)**.
7. `npx vitest run --config tests/e2e-provider-apk/vitest.config.mts tests/e2e-provider-apk/`:
   - Result: **8 test files passed (137 tests passed)**, including newly authored `challenger-round2-stress.spec.ts`.

---

## 2. Logic Chain

1. **SQL Transition Validation (Observation 1.1)**:
   - Dereferencing `v_transitions -> v_booking.status::text` yields a JSONB array.
   - The PostgreSQL `?` operator evaluates whether `p_status` exists as an element in that array (`jsonb ? text -> boolean`).
   - Testing `v_allowed is null or p_status is null` prevents unmapped or missing states from falling through.
   - This provides atomic, sound transition validation in `apply_provider_job_event` without string manipulation.

2. **FIFO Preservation (Observation 1.2)**:
   - Successor events for a booking are held in `outbox:index` whenever an antecedent entry fails start code verification and enters dead letter.
   - By definition, any existing entries in `index` for `booking_id` belong chronologically after the failed entry.
   - Locating `firstIndex` via `index.findIndex(item => item.booking_id === meta.booking_id)` and splicing before that index re-establishes the dead-lettered event at the head of that booking's sequence.
   - Scenario 1.4 confirms `a1` replays before `a2`, preventing out-of-order transition failures.

3. **Realtime Status Isolation (Observation 1.3)**:
   - The UI optimistically updates upon provider swipe action and sets `pendingTargetRef.current = target`.
   - Firestore stream deliveries are asynchronous and can deliver lagged snapshots (e.g. `'on_the_way'` after the client swiped `'arrived'`).
   - Checking `isAtOrPastStatus(latest.status, target)` before setting status discards obsolete snapshots while keeping `queued: true`.
   - When the server acknowledges the transition (`latest.status >= target`), `pendingTargetRef.current` clears and `queued: false` is rendered.

4. **Process Execution Safety (Observation 1.4)**:
   - Node deprecates passing an argument array when `shell: true` is configured (`DEP0190`).
   - Supplying `'npx cap sync android'` as a unified command string delegates parsing to the shell, eliminating the security warning while preserving platform compatibility.

---

## 3. Caveats

- Physical hardware execution: Tests were executed against simulated Capacitor native bridges and Node/PostgreSQL environments rather than a connected physical Android device. However, this adheres strictly to the mandated test suite design (`TEST_READY.md`).
- No caveats found regarding code correctness or data safety.

---

## 4. Conclusion

**Verdict: `APPROVE`**

Milestone 1 Iteration 2 remediation has been thoroughly, empirically stress-tested and proven sound:
- All 4 defects flagged in Round 1 review are completely resolved.
- Strict FIFO ordering per booking is preserved across dead-letter requeue cycles.
- Database RPC handles state transitions atomically and rejects illegal transitions via JSONB membership checks.
- Realtime streams across both Supabase and Firestore respect optimistic local mutations.
- Build scripts run cleanly without Node deprecation warnings.
- 100% of test suites, chaos simulations, concurrency stress runs, and typechecks pass.

---

## 5. Verification Method

To independently reproduce and verify this assessment:

1. **Adversarial Milestone 1 Suite**:
   ```bash
   npx vitest run --config tests/e2e-provider-apk/vitest.config.mts tests/e2e-provider-apk/adversarial-milestone1.test.ts
   ```
   *Expected*: 1 file passed, 9 tests passed.

2. **Challenger Round 2 Stress Suite**:
   ```bash
   npx vitest run --config tests/e2e-provider-apk/vitest.config.mts tests/e2e-provider-apk/challenger-round2-stress.spec.ts
   ```
   *Expected*: 1 file passed, 9 tests passed.

3. **Chaos Network Simulation (50 runs)**:
   ```bash
   node tests/e2e-provider-apk/flaky-network-simulation.test.mjs
   ```
   *Expected*: 50/50 runs passed, 0 lost events.

4. **Database Concurrency Stress Race**:
   ```bash
   node tests/e2e-provider-apk/db-concurrency-duplicate.test.mjs
   ```
   *Expected*: 4/4 scenarios passed, row count = 1.

5. **Full E2E APK Runner**:
   ```bash
   node tests/e2e-provider-apk/run-all.mjs
   ```
   *Expected*: 98/98 tests passed.

6. **Capacitor Android Sync**:
   ```bash
   node apps/provider/scripts/sync-android.mjs development
   ```
   *Expected*: Exit code 0, 0 DEP0190 warnings.

7. **TypeScript Typecheck**:
   ```bash
   pnpm --filter @urban-assist/provider typecheck
   ```
   *Expected*: Exit code 0, 0 errors.
