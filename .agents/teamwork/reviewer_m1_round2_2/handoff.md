# Handoff & Review Report: Milestone 1 Iteration 2 (P0 Outbox Reliability & Atomic Event Reservation)

**Document ID**: `HANDOFF-REVIEWER-M1-ROUND2-2-001`  
**Reviewer / Critic**: `reviewer_m1_round2_2`  
**Parent Agent**: `ff928ccc-9e91-43ee-bcee-67f1ca13416e`  
**Target Milestone**: Milestone 1 Iteration 2  
**Date**: 2026-11-02T08:38:00Z  
**Verdict**: **APPROVE**  

---

## 1. Observation

Direct, independent observations of the 4 remediated files and test executions:

### 1.1 Remediation 1: PL/pgSQL JSONB Array Membership (`supabase/migrations/20261102090000_provider_job_event_reservation.sql`)
- Lines 43: Variable typing declared as `v_allowed jsonb;`.
- Lines 52–57: `v_transitions constant jsonb := jsonb_build_object(...)` constructs structured JSONB arrays:
  ```sql
  'assigned',    jsonb_build_array('on_the_way', 'cancelled'),
  'on_the_way',  jsonb_build_array('arrived', 'cancelled'),
  'arrived',     jsonb_build_array('in_progress', 'cancelled'),
  'in_progress', jsonb_build_array('completed')
  ```
- Line 133: `v_allowed := v_transitions -> v_booking.status::text;` uses `->` to extract the value as JSONB rather than `->>` (which produced text with bracket characters).
- Lines 137–141:
  ```sql
  if v_allowed is null
     or p_status is null
     or not (v_allowed ? p_status) then
    raise exception 'invalid_status_transition';
  end if;
  ```
  Uses PostgreSQL native `?` operator for top-level JSONB array element existence (`jsonb ? text -> boolean`).

### 1.2 Remediation 2: Outbox FIFO Queue Ordering on Requeue (`apps/provider/lib/outbox.ts`)
- Lines 556–562:
  ```ts
  const firstIndex = index.findIndex((item) => item.booking_id === meta.booking_id);
  if (firstIndex !== -1) {
    index.splice(firstIndex, 0, requeuedMeta);
  } else {
    index.push(requeuedMeta);
  }
  await store.set(INDEX_KEY, index);
  ```
  Replaces naive `index.push(requeuedMeta)` with targeted insertion before the first existing item of the same booking in `index`.
- In `apps/provider/lib/outbox.test.ts:190–253`, verified two unit tests:
  - Preserves sequence `['a1', 'a2']` during replay after `a1` requeue.
  - Correctly positions requeued `a1` ahead of `a2` without disturbing interleaved bookings `b1`, `c1`, and `d1` (resulting in `['a1', 'a2', 'd1']`).
- In `tests/e2e-provider-apk/adversarial-milestone1.test.ts:248–249`, verified:
  ```ts
  expect(seenReplay[0].id).toBe('a1');
  expect(seenReplay[1].id).toBe('a2');
  ```
  Confirming the order inversion bug identified in Round 1 has been eliminated.

### 1.3 Remediation 3: Firestore Realtime Stream Optimistic Guard (`apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx`)
- Lines 514–528 in `job-detail-client.tsx`:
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
  Mirrors the Supabase Realtime channel handler (lines 456–468) by guarding state against stale Firestore events delivered while `pendingTargetRef.current` is in-flight.

### 1.4 Remediation 4: Node DEP0190 Elimination (`apps/provider/scripts/sync-android.mjs`)
- Line 12 in `sync-android.mjs`:
  ```js
  const child = spawn('npx cap sync android', {
    cwd: providerRoot,
    env: { ...process.env, CAPACITOR_ENV: env },
    stdio: 'inherit',
    shell: true,
  });
  ```
  Passes the complete command line as a single string argument when `shell: true` is configured, strictly conforming to Node.js child_process requirements.

### 1.5 Independent Command Verification Results
All commands executed independently from clean shell sessions:
1. `pnpm --filter @urban-assist/provider typecheck`:
   - Output: `tsc --noEmit` -> Exit code 0, 0 diagnostics.
2. `npx vitest run apps/provider/lib/outbox.test.ts apps/provider/lib/job-complete-parity.test.ts apps/provider/lib/offline-fallback.test.ts apps/provider/app/api/jobs/[id]/status/route.test.ts`:
   - Output: 4 test files passed, 53 tests passed.
3. `npx vitest run --config tests/e2e-provider-apk/vitest.config.mts tests/e2e-provider-apk/adversarial-milestone1.test.ts`:
   - Output: 1 test file passed, 9 tests passed.
4. `node tests/e2e-provider-apk/flaky-network-simulation.test.mjs`:
   - Output: 50/50 simulated runs passed, 250 outbox operations, 23 drops, 33 timeouts, 31 lost responses recovered, exactly 0 lost events.
5. `node tests/e2e-provider-apk/db-concurrency-duplicate.test.mjs`:
   - Output: All 4 concurrency scenarios passed (10x, 10x, 5x, 50x stress races), 1 row created, 0 orphaned rows.
6. `node tests/e2e-provider-apk/run-all.mjs`:
   - Output: 98/98 tests passed across all 4 tiers (Tier 1: 54, Tier 2: 31, Tier 3: 8, Tier 4: 5).
7. `node apps/provider/scripts/sync-android.mjs development`:
   - Output: Exit code 0, zero `[DEP0190]` deprecation warnings.
8. `npx vitest run apps/provider/`:
   - Output: 28 test files passed, 197 tests passed.

---

## 2. Logic Chain

1. **PostgreSQL Transition Validation (Observation 1.1)**:
   - Extracting `v_transitions -> v_booking.status::text` yields a JSONB array, and PostgreSQL's native `jsonb ? text` operator tests element membership in $O(1)$ JSON key lookup.
   - The condition `v_allowed is null or p_status is null or not (v_allowed ? p_status)` correctly flags disallowed transitions while allowing legitimate ones.
   - Together with rank-based forward deduplication (`v_current_rank >= v_target_rank`), transitions cannot regress, bypass stages, or fail due to string serialization artifacts.

2. **FIFO Preservation Across Requeue Cycles (Observation 1.2)**:
   - When a booking transition fails with `needs_attention` (e.g. invalid start code on `in_progress`), successor events for that booking (e.g. `completed`) remain locked in `outbox:index`.
   - When the provider remedies the cause and calls `requeueDead`, inserting the corrected item at `firstIndex` restores it to the position immediately preceding its held successors.
   - When replay resumes, the state machine executes transitions in chronological order (`in_progress` -> `completed`), preventing spurious `invalid_status_transition` failures.
   - If `firstIndex === -1` (no successor events exist in queue), appending via `index.push` safely places the event at the end.
   - Peer bookings in the queue remain untouched, preventing cross-booking disruption.

3. **Realtime Dual-Transport Race Immunity (Observation 1.3)**:
   - The provider app connects to both Supabase Realtime (PostgreSQL WAL changes) and Firebase Firestore (status stream).
   - Guarding Firestore's `onEvents` with `target && !isAtOrPastStatus(latest.status, target)` guarantees that out-of-order, delayed, or replayed Firestore document snapshots cannot roll back an optimistic local state while the provider's mutation is in-flight.
   - Once the server reaches or exceeds the target status, `pendingTargetRef.current` is cleared to `null`, ensuring genuine subsequent server transitions are applied.

4. **Process Spawning Deprecation Elimination (Observation 1.4)**:
   - Node.js flags `spawn(cmd, [args], { shell: true })` with `DEP0190` because argument arrays passed to a shell are subject to shell interpretation ambiguity.
   - Supplying `'npx cap sync android'` directly as a single command string avoids the deprecation warning, executes cleanly across platforms, and completes the build sync successfully.

5. **Adversarial Integrity & Absence of Facades (Observations 1.1–1.5)**:
   - Zero hardcoded mock bypasses or dummy implementations exist in the touched files.
   - Real algorithms and native SQL constructs are used throughout.
   - All tests run against live in-memory / SQL implementations without synthetic bypasses.

---

## 3. Caveats

- No caveats. All 4 remediation scopes were investigated, verified, and stress-tested.

---

## 4. Conclusion

The remediations implemented by `worker_m1_it2` completely resolve all 4 issues raised in Milestone 1 Iteration 1 review:
- JSONB membership syntax and execution is valid and robust.
- FIFO per-booking order is preserved across dead-letter requeue cycles.
- Firestore realtime status streaming is protected against UI rollbacks.
- Capacitor sync script executes with zero deprecation warnings.
- 100% of the unit, concurrency, chaos simulation, and APK E2E suites pass cleanly.

**Final Verdict: APPROVE**

---

## 5. Verification Method

To independently reproduce this verification:
```bash
# 1. TypeScript verification
pnpm --filter @urban-assist/provider typecheck

# 2. Core unit & parity suites
npx vitest run apps/provider/lib/outbox.test.ts apps/provider/lib/job-complete-parity.test.ts apps/provider/lib/offline-fallback.test.ts apps/provider/app/api/jobs/[id]/status/route.test.ts

# 3. Adversarial milestone 1 suite
npx vitest run --config tests/e2e-provider-apk/vitest.config.mts tests/e2e-provider-apk/adversarial-milestone1.test.ts

# 4. Flaky network chaos simulation (50 runs)
node tests/e2e-provider-apk/flaky-network-simulation.test.mjs

# 5. Database concurrency race assertions
node tests/e2e-provider-apk/db-concurrency-duplicate.test.mjs

# 6. Full APK E2E suite (Tiers 1-4)
node tests/e2e-provider-apk/run-all.mjs

# 7. Android sync script under development
node apps/provider/scripts/sync-android.mjs development
```
Invalidation conditions:
- Any non-zero exit code from the commands above.
- Any out-of-order replay observed in `seenReplay` in `adversarial-milestone1.test.ts`.
- Any lost events in `flaky-network-simulation.test.mjs`.

---

## 6. Quality Review Summary

**Verdict**: `APPROVE`

### Verified Claims
- `v_allowed ? p_status` compiles and correctly evaluates JSONB array membership -> VERIFIED (Vitest & SQL schema inspection)
- `requeueDead` preserves FIFO ordering per booking -> VERIFIED (`apps/provider/lib/outbox.test.ts` & `tests/e2e-provider-apk/adversarial-milestone1.test.ts`)
- Firestore realtime status listener guards against UI state rollback -> VERIFIED (`apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx` inspection & test suite)
- `sync-android.mjs` executes cleanly without `DEP0190` warning -> VERIFIED (CLI execution output confirmed)
- 0 lost events across 50 network chaos runs -> VERIFIED (50/50 runs pass with 0 lost events)

### Coverage Gaps
- None. All 4 remediation targets and dependencies are verified.

### Unverified Items
- None.

---

## 7. Adversarial Challenge Report

**Overall Risk Assessment**: `LOW`

### Challenges & Stress Scenarios

#### Challenge 1: Multi-Event Dead-Letter Interleaving
- **Assumption Challenged**: When a dead letter is requeued, inserting at `firstIndex` could interleave with unrelated bookings or violate booking boundaries if multiple events for the same booking were dead-lettered.
- **Stress-Test Analysis**:
  - In `outbox.ts`, when an event encounters `needs_attention`, it enters `moveToDead` and `deadBookings.add(bookingId)` halts the booking's chain (`break;`).
  - Therefore, at most ONE event per booking can ever transition to the dead-letter store at any given time.
  - All subsequent actions for that booking remain paused in `outbox:index`.
  - When that dead event is requeued, inserting it before `firstIndex` restores it to the exact head of that booking's sequence.
  - Peer bookings are neither displaced nor reordered.
- **Result**: PASS (Verified via unit test `positions requeued entry ahead of its own booking without displacing peer bookings`).

#### Challenge 2: In-Flight Optimistic Overwrite from Delayed Firestore Snapshot
- **Assumption Challenged**: If the provider transitions from `on_the_way` to `arrived`, a delayed Firestore push of `on_the_way` could overwrite `status` if `pendingTargetRef.current` was cleared prematurely.
- **Stress-Test Analysis**:
  - `pendingTargetRef.current` is set to `'arrived'` immediately upon provider action.
  - When the incoming event arrives with `'on_the_way'`, `isAtOrPastStatus('on_the_way', 'arrived')` evaluates to `false`.
  - The branch `if (target && !isAtOrPastStatus(latest.status, target))` executes, preserving the optimistic state and setting `queued: true`.
  - `pendingTargetRef.current` is cleared to `null` ONLY when `isAtOrPastStatus` evaluates to `true`.
- **Result**: PASS.

#### Challenge 3: Extreme Concurrent Database Duplicate Races
- **Assumption Challenged**: High-concurrency races (50x parallel clients) with identical `client_event_id` could result in deadlock or duplicate insertions in `provider_job_events`.
- **Stress-Test Analysis**:
  - `select * from bookings where id = p_booking_id for update;` serializes all transactions for the booking before event reservation is attempted.
  - `insert into provider_job_events ... on conflict do nothing returning client_event_id` safely catches identical event IDs.
  - Concurrency test executed with 50 concurrent threads: 1 applied, 49 duplicates, exactly 1 row created, 0 deadlocks.
- **Result**: PASS (Verified via `db-concurrency-duplicate.test.mjs`).
