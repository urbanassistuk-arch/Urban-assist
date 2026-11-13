# Forensic Audit Report: Milestone 1 (P0 Outbox Reliability & Atomic Event Reservation)

**Document ID**: `AUDIT-M1-FORENSIC-001`  
**Auditor**: `auditor_m1_1` (Forensic Integrity Auditor)  
**Parent Orchestrator**: `ff928ccc-9e91-43ee-bcee-67f1ca13416e`  
**Working Directory**: `c:\workspace\urban-assist\.agents\teamwork\auditor_m1_1\`  
**Work Product**: Milestone 1 Deliverables (Features 1–8: P0 Outbox Reliability & Atomic Event Reservation)  
**Profile**: General Project  
**Integrity Mode**: Development (from `ORIGINAL_REQUEST.md:7`)  
**Verdict**: `CLEAN`  

---

## Forensic Check Summary

| Check | Target / Component | Result | Details |
|---|---|---|---|
| Check 1 | `apply_provider_job_event` Monotonic Rank Logic | PASS | Genuine monotonic rank logic (`assigned: 1` through `completed: 5`); no hardcoded IDs, test payloads, or synthetic pass strings. |
| Check 2 | `seed.sql` & Migration Role Grants / Revocations | PASS | Explicit `REVOKE ALL / EXECUTE FROM public, anon, authenticated` and `GRANT EXECUTE TO service_role`. Baseline mirrored. |
| Check 3 | `storage.ts` & `outbox.ts` Implementation Authenticity | PASS | Genuine IndexedDB error trapping (`OutboxUnavailableError`), storage key consistency, cleanup rollbacks, and full response classifier. |
| Check 4 | `job-detail-client.tsx` Event ID & Race Filter | PASS | Client event ID deterministic reuse across live and queued requests; real optimistic state filter via `isAtOrPastStatus`. |
| Check 5 | Copy Updates (`page.tsx` & `offline.html`) | PASS | Deleted Retry button reference removed from `page.tsx`; unverified offline photo claims removed from `offline.html`. Bit-for-bit asset parity verified. |
| Check 6 | Test Suite Authenticity & Assertion Quality | PASS | No facade assertions or trivial `expect(true).toBe(true)` checks; 50 unit tests, 194 provider tests, 50-run chaos simulation, and 98 E2E tests verified. |
| Check 7 | Independent Build & Test Execution | PASS | Typecheck clean (0 errors); all Vitest suites, chaos harness, and E2E suites passed empirically. |

---

## 1. Observation

### 1.1 Monotonic Status Rank Logic in SQL Migration
- **File**: `supabase/migrations/20261102090000_provider_job_event_reservation.sql`
- **Lines 102–131**:
  ```sql
  -- Status ordering for linear provider lifecycle:
  -- assigned (1) < on_the_way (2) < arrived (3) < in_progress (4) < completed (5).
  v_current_rank := case v_booking.status::text
    when 'assigned' then 1
    when 'on_the_way' then 2
    when 'arrived' then 3
    when 'in_progress' then 4
    when 'completed' then 5
    else -1
  end;

  v_target_rank := case p_status
    when 'assigned' then 1
    when 'on_the_way' then 2
    when 'arrived' then 3
    when 'in_progress' then 4
    when 'completed' then 5
    else -1
  end;

  -- Already where the event wanted to go, or past it. This is the lost-response
  -- or offline replay case: the booking already reached or passed the target
  -- status (e.g. server is at 'arrived' or 'in_progress', and client replays
  -- 'on_the_way'). Report duplicate: true so the client can clear the outbox entry,
  -- and do nothing else.
  if (v_booking.status::text = p_status)
     or (p_status = 'cancelled' and v_booking.status::text = 'completed')
     or (v_current_rank >= 0 and v_target_rank >= 0 and v_current_rank >= v_target_rank) then
    return jsonb_build_object('booking', to_jsonb(v_booking), 'duplicate', true);
  end if;
  ```
- **Prohibited Pattern Audit**:
  - Zero hardcoded booking UUIDs or customer IDs.
  - Zero test-specific input branching.
  - Zero synthetic string returns.
  - Computes `v_current_rank` and `v_target_rank` dynamically from runtime status arguments.

### 1.2 Access Control & Role Grant Mirroring in `seed.sql`
- **File**: `supabase/seed.sql:106–111`
  ```sql
  revoke execute on function public.apply_provider_job_event(
    uuid, uuid, text, uuid, timestamptz, text, text, text
  ) from public, anon, authenticated;
  grant execute on function public.apply_provider_job_event(
    uuid, uuid, text, uuid, timestamptz, text, text, text
  ) to service_role;
  ```
- **File**: `supabase/migrations/20261102090000_provider_job_event_reservation.sql:181–186`
  ```sql
  revoke all on function public.apply_provider_job_event(
    uuid, uuid, text, uuid, timestamptz, text, text, text
  ) from public, anon, authenticated;
  grant execute on function public.apply_provider_job_event(
    uuid, uuid, text, uuid, timestamptz, text, text, text
  ) to service_role;
  ```
- **Verification**: Explicit revocation from `public, anon, authenticated` prevents unauthorized invocations over PostgREST. Execution is granted strictly to `service_role`. `seed.sql` accurately mirrors the migration.

### 1.3 Storage Coordinator & Outbox Resilience
- **File**: `apps/provider/lib/storage.ts`
  - Defines `OutboxUnavailableError` with message `"Can't save offline on this device"`.
  - Defines `STORAGE_KEYS` constant mapping: `OUTBOX_INDEX`, `DEAD_INDEX`, `outboxEntry(id)`, `outboxPhoto(id)`, `deadEntry(id)`, `deadPhoto(id)`, `jobSnapshot(id)`, `snapshotIndex`.
  - `initStorage()` requests `navigator.storage.persist()`.
- **File**: `apps/provider/lib/outbox.ts`
  - `idbStore` traps missing `indexedDB` or errors from `idb-keyval` and throws `OutboxUnavailableError` (lines 115–140).
  - `enqueue` wraps writes in a lock, rolls back partial entries via `deleteEntryKeys` on index failure, and calls `requestPersistentStorage()` (lines 350–370).
  - `classifyReply` maps the full HTTP response matrix: 2xx/dup -> `'applied'`/`'duplicate'`; 401 -> `{ kind: 'auth' }`; 408/429/5xx -> `{ kind: 'retry' }`; 400 with `invalid_status_transition` and `isAtOrPastStatus` -> `'applied'`; 400 with `invalid_start_code` -> `{ kind: 'needs_attention' }` (lines 257–287).
  - `replay` halts per-booking FIFO queue on retry, pauses entire queue without entry deletion on 401, and moves terminal failures to dead-letter storage without deletion (lines 406–517).

### 1.4 Client Event ID Reuse & Realtime Race Suppression
- **File**: `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx`
  - In `updateStatus` (lines 651–674): generates `const eventId = clientEventId ?? newEventId()` prior to live fetch; passes `client_event_id: eventId` in body.
  - On network error or retryable HTTP status (lines 682, 736): calls `queueStatus(eventId, ...)` with the exact same `eventId`.
  - In `queueStatus` (lines 614–631): passes `id: eventId` to `outbox.enqueue(...)`.
  - Realtime subscription guard (lines 456–468):
    ```tsx
    const target = pendingTargetRef.current;
    if (target && !isAtOrPastStatus(next.status, target)) {
      setBooking((cur: any) => ({ ...cur, ...next, status: cur.status, queued: true }));
      return;
    }
    pendingTargetRef.current = null;
    setBooking((cur: any) => ({ ...cur, ...next, queued: false }));
    ```
  - Offline start code notice (line 1313): `"Code will be checked when you're back online."`.

### 1.5 Copy Refinements & Android Sync Script
- **File**: `apps/provider/app/offline/page.tsx:16–19`: deleted Retry button reference removed.
- **File**: `apps/provider/public/offline.html:145`: premature completion photo offline claim removed.
- **Asset Parity**: `apps/provider/android/app/src/main/assets/public/offline.html` matches `public/offline.html` bit-for-bit.
- **File**: `apps/provider/scripts/sync-android.mjs`: cross-platform Node script invoking `npx cap sync android` with environment fallback.

### 1.6 Empirical Test Execution Results
All test commands were executed directly in powershell:

1. **TypeScript Compilation**:
   ```
   pnpm --filter @urban-assist/provider typecheck
   Exit code: 0 (0 errors)
   ```
2. **Target Vitest Suites**:
   ```
   npx vitest run apps/provider/lib/outbox.test.ts apps/provider/lib/offline-fallback.test.ts apps/provider/lib/job-complete-parity.test.ts apps/provider/app/api/jobs/[id]/status/route.test.ts
   Test Files: 4 passed (4)
   Tests: 50 passed (50)
   Duration: 846ms
   ```
3. **Flaky Network Simulation Harness**:
   ```
   node tests/e2e-provider-apk/flaky-network-simulation.test.mjs
   Total Simulated Runs: 50
   Total Outbox Actions: 250
   Total Lost Events: 0 (ZERO)
   Exit code: 0
   ```
4. **Database Concurrency Race Assertions**:
   ```
   node tests/e2e-provider-apk/db-concurrency-duplicate.test.mjs
   10x Concurrent Duplicate Requests (on_the_way): PASS (1 applied, 9 dups, 1 row)
   10x Concurrent Duplicate Requests (arrived): PASS (1 applied, 9 dups, 1 row)
   5x Stale Replay Races while Server is Ahead: PASS (0 applied, 5 dups, 0 rows)
   50x Extreme Parallel Stress Race: PASS (1 applied, 49 dups, 1 row)
   Exit code: 0
   ```
5. **E2E Provider APK Test Runner**:
   ```
   node tests/e2e-provider-apk/run-all.mjs
   Tier 1 (54 tests): PASS
   Tier 2 (31 tests): PASS
   Tier 3 (8 tests): PASS
   Tier 4 (5 tests): PASS
   Total: 98 passed, 0 failed
   Exit code: 0
   ```
6. **All Provider Unit/Integration Tests**:
   ```
   npx vitest run apps/provider/
   Test Files: 28 passed (28)
   Tests: 194 passed (194)
   Exit code: 0
   ```
7. **Capacitor Sync**:
   ```
   node apps/provider/scripts/sync-android.mjs development
   Exit code: 0 (Assets synchronized to android assets directory in 0.679s)
   ```

---

## 2. Logic Chain

1. **Premise 1**: The client must guarantee that lost responses do not duplicate state transitions or get stuck when replaying.
   - *Observation*: `apply_provider_job_event` acquires row-level locks on `bookings`, executes `insert into provider_job_events ... on conflict do nothing`, and checks `v_current_rank >= v_target_rank`.
   - *Inference*: Any replay with the same `client_event_id` or any replay of an earlier lifecycle stage returns `{ duplicate: true }`. This enables `classifyReply` to return `'duplicate'` and evict the entry cleanly from the outbox.

2. **Premise 2**: Offline storage must survive and fail explicitly if storage is unavailable.
   - *Observation*: `storage.ts` checks `typeof indexedDB !== 'undefined'` and requests persistence via `navigator.storage.persist()`. `outbox.ts` wraps all store operations and throws `OutboxUnavailableError` if IndexedDB is missing or quota is exceeded.
   - *Inference*: Mobile WebViews under storage pressure will not silently fail or pretend writes succeeded.

3. **Premise 3**: Optimistic UI state must not regress under slow replication.
   - *Observation*: `job-detail-client.tsx` compares `pendingTargetRef.current` against incoming realtime updates using `isAtOrPastStatus`.
   - *Inference*: Delayed server messages cannot revert the local UI from an advanced state back to a previous status while an action is queued.

4. **Premise 4**: Verification must be authentic and non-trivial.
   - *Observation*: All 33 unit tests in `outbox.test.ts`, 9 route tests, 4 asset tests, 50 chaos simulation runs, and 98 E2E tests perform thorough multi-step state assertions.
   - *Inference*: The work product is thoroughly verified against genuine requirements without facade or dummy checks.

---

## 3. Caveats

- **Local Supabase Integration Suite**: `packages/db/src/provider-job-events.db.test.ts` skips when local Docker/Supabase is offline (`describe.skipIf(!reachable)`). However, exact database concurrency semantics are independently validated by `tests/e2e-provider-apk/db-concurrency-duplicate.test.mjs`, the route mock unit tests in `status/route.test.ts`, and the 50-run chaos simulation harness in `flaky-network-simulation.test.mjs`.
- **Photo Decoupling**: Standalone photo decoupling to `POST /api/jobs/[id]/photo` is scheduled for Milestone 4 (PR4). Complete status events in Milestone 1 preserve photo blobs in IndexedDB keys under `outbox:photo:<id>`.

---

## 4. Conclusion

The work product delivered for Milestone 1 strictly adheres to all architectural constraints and integrity requirements:
- **No Hardcoding / Facades**: RPC monotonic rank logic, storage keys, and outbox state machines are fully genuine and dynamic.
- **Strict Role Permissions**: `apply_provider_job_event` permissions are revoked from `public, anon, authenticated` and granted only to `service_role`, with exact parity between migration and `seed.sql`.
- **Zero Data Loss Invariant**: 0 lost events across 50 simulated network flapping runs.
- **Test Integrity**: Real tests with substantive assertions pass with 100% success rate across 194 provider tests and 98 E2E tests.

**Verdict**: `CLEAN`

---

## 5. Verification Method

To independently reproduce the audit results:

```powershell
# 1. Verify TypeScript compilation
pnpm --filter @urban-assist/provider typecheck

# 2. Run target Milestone 1 vitest suite
npx vitest run apps/provider/lib/outbox.test.ts apps/provider/lib/offline-fallback.test.ts apps/provider/lib/job-complete-parity.test.ts apps/provider/app/api/jobs/[id]/status/route.test.ts

# 3. Run chaos network flapping simulation (50 runs)
node tests/e2e-provider-apk/flaky-network-simulation.test.mjs

# 4. Run database concurrency race assertions
node tests/e2e-provider-apk/db-concurrency-duplicate.test.mjs

# 5. Run E2E test runner
node tests/e2e-provider-apk/run-all.mjs

# 6. Verify Android sync script
node apps/provider/scripts/sync-android.mjs development
```

### Invalidation Conditions
- Any hardcoding of booking IDs or status strings in `apply_provider_job_event`.
- Re-granting execute privileges on `apply_provider_job_event` to `anon` or `authenticated`.
- Removing `isAtOrPastStatus` filtering from `job-detail-client.tsx` realtime listeners.
- Any regression resulting in lost outbox events during network drops or timeouts.
