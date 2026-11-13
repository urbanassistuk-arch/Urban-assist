# Milestone 1 Implementation Handoff Report: P0 Outbox Reliability & Atomic Event Reservation

**Document ID**: `HANDOFF-M1-WORKER-001`  
**Agent**: `worker_m1` (Implementation Worker)  
**Parent Orchestrator**: `ff928ccc-9e91-43ee-bcee-67f1ca13416e`  
**Working Directory**: `c:\workspace\urban-assist\.agents\teamwork\worker_m1\`  
**Milestone**: Milestone 1 (Features 1–8: P0 Outbox Reliability & Atomic Event Reservation)  
**Date**: 2026-11-02T07:56:00Z  

---

## 1. Observation

### 1.1 Database Migration & Monotonic Status Rank Comparison
- **File**: `supabase/migrations/20261102090000_provider_job_event_reservation.sql`
- **Previous State**: Line 103 evaluated exact equality `if v_booking.status::text = p_status then return jsonb_build_object('booking', to_jsonb(v_booking), 'duplicate', true); end if;`. Replays of earlier statuses (e.g., `on_the_way` after the server had already advanced to `arrived`) failed the equality check and fell through to transition validation, raising `'invalid_status_transition'`.
- **Implemented Fix**: Added variables `v_current_rank integer;` and `v_target_rank integer;` to the declaration block. Computed monotonic lifecycle ranks (`assigned`: 1, `on_the_way`: 2, `arrived`: 3, `in_progress`: 4, `completed`: 5; else -1). Updated the status check to:
  ```sql
  if (v_booking.status::text = p_status)
     or (p_status = 'cancelled' and v_booking.status::text = 'completed')
     or (v_current_rank >= 0 and v_target_rank >= 0 and v_current_rank >= v_target_rank) then
    return jsonb_build_object('booking', to_jsonb(v_booking), 'duplicate', true);
  end if;
  ```
- **Permission & Security Preservation**: Lines 155–160 explicitly maintain:
  ```sql
  revoke all on function public.apply_provider_job_event(
    uuid, uuid, text, uuid, timestamptz, text, text, text
  ) from public, anon, authenticated;
  grant execute on function public.apply_provider_job_event(
    uuid, uuid, text, uuid, timestamptz, text, text, text
  ) to service_role;
  ```
- **Seed Baseline Mirroring**: `supabase/seed.sql:106-111` mirrors these revocations from `public, anon, authenticated` and grant to `service_role`.

### 1.2 Centralized Storage Architecture
- **New File**: `apps/provider/lib/storage.ts`
- Implemented:
  - `hasIndexedDB(): boolean`: returns `typeof indexedDB !== 'undefined'`.
  - `OutboxUnavailableError`: typed Error with message `"Can't save offline on this device"`.
  - `STORAGE_KEYS`: centralized constants mapping `OUTBOX_INDEX`, `DEAD_INDEX`, `outboxEntry(id)` (with key prefix normalization), `outboxPhoto(id)`, `deadEntry(id)`, `deadPhoto(id)`, `jobSnapshot(id)`, and `snapshotIndex`.
  - `initStorage(): Promise<{ persisted: boolean; available: boolean }>`: detects IndexedDB availability and requests storage persistence via `navigator.storage.persist()`.
- **Client Mount**: `apps/provider/app/providers.tsx` imports `initStorage` and executes `void initStorage()` on client mount within `Providers`.

### 1.3 Outbox Hardening & Key Compatibility
- **File**: `apps/provider/lib/outbox.ts`
- Updated key helpers `entryKey`, `photoKey`, `deadEntryKey`, `deadPhotoKey` to support both legacy keys (`outbox:<id>`, `outbox:dead:<id>`) and prefixed keys (`outbox:entry:<id>`, `outbox:photo:<id>`, `outbox:dead:entry:<id>`).
- In `loadEntry` and `loadDeadEntry`, added fallback resolution for un-prefixed `outbox:${meta.id}` entries.
- In `deleteEntryKeys` and `dismissDead`, added cleanup for both prefixed and un-prefixed keys.
- Integrated `requestPersistentStorage` with `initStorage()` from `./storage`.
- Preserved strict response classification, jittered exponential backoff, per-booking FIFO queue halting, and queue-wide 401 pause without entry deletion.

### 1.4 Job Detail Client & Realtime Status Race Suppression
- **File**: `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx`
- **Persistent Event ID**: Added optional `clientEventId?: string` parameter to `updateStatus(...)` with fallback to `newEventId()`, allowing re-use of client event identifiers on retry attempts.
- **Realtime Status Race Suppression**: Replaced the naive `postgres_changes` callback (`setBooking((cur: any) => ({ ...cur, ...p.new }))`) with a guard comparing `pendingTargetRef.current` using `isAtOrPastStatus`:
  - If server status is older than local optimistic status (`!isAtOrPastStatus(next.status, target)`), the stale server status is discarded while retaining local optimistic status and `queued: true`.
  - When the server reaches or passes the target status, `pendingTargetRef.current` is cleared and `queued: false` is set.
- **Offline Start Code Copy**: Standardized line 1313 to the canonical string: `"Code will be checked when you're back online."`.

### 1.5 Copy Alignment & Cross-Platform Android Sync
- **Files**:
  - `apps/provider/app/offline/page.tsx:16-19`: Clean prose without deleted "Retry button" reference.
  - `apps/provider/public/offline.html:145` & `apps/provider/android/app/src/main/assets/public/offline.html:145`: Canonical copy without premature completion photo offline persistence claims. Bit-for-bit asset parity verified by test.
  - `apps/provider/scripts/sync-android.mjs`: Cross-platform Node script that invokes `npx cap sync android` with `process.env.CAPACITOR_ENV` (defaults to `development`).
  - `apps/provider/package.json`: Updated `cap:build:debug` to `"node scripts/sync-android.mjs development && cd android && ./gradlew assembleDebug"`, and `cap:build:release` to invoke `production`.

### 1.6 Expanded Test Suite
- **`apps/provider/lib/outbox.test.ts`**: Expanded from 25 to 33 tests covering:
  - Full HTTP status matrix in `classifyReply` (201, 204, 429 without retry-after, 502, 504, 403, 404, 422).
  - Client event ID reuse across live and queued requests.
  - Queue-wide halting on 401 across multiple bookings without entry loss.
  - Per-entry IndexedDB storage isolation across peer entries.
  - Partial write rollback during enqueue index failure.
  - Transparent loading and deletion of legacy `outbox:<id>` keys.
  - Photo blob storage isolation and dead-letter cleanup.
- **`packages/db/src/provider-job-events.db.test.ts`**: Added test case verifying `duplicate: true` when booking is already past target status.
- **`apps/provider/app/api/jobs/[id]/status/route.test.ts`**: Added test case asserting HTTP 200 with `{ id: JOB_ID, status: 'arrived', duplicate: true }` and verifying that fan-out notifications and history writes are bypassed when a booking is past target status.

---

## 2. Logic Chain

1. **Step 1 — Monotonic Lifecycle Ordering Prevents False Rejections**:
   - *Observation*: In `apply_provider_job_event`, comparing lifecycle ranks (`v_current_rank >= v_target_rank`) allows replays of earlier statuses (such as `on_the_way` after reaching `arrived`) to return `{ duplicate: true }`.
   - *Inference*: When a client re-transmits an outbox item whose subsequent step already committed, the server acknowledges it safely with HTTP 200 `{ duplicate: true }`, allowing the client outbox replayer to evict the entry instead of raising a 400 `invalid_status_transition` error that would falsely send it to the dead-letter queue.

2. **Step 2 — Centralized Storage & Proactive Persistence**:
   - *Observation*: Mobile WebViews evict non-persisted IndexedDB origins under storage pressure.
   - *Inference*: Triggering `navigator.storage.persist()` on app boot in `providers.tsx` via `initStorage()` minimizes eviction risk before offline write operations occur. Defining standard key constructors in `storage.ts` guarantees key format uniformity across modules.

3. **Step 3 — Client Event ID Determinism & Idempotency**:
   - *Observation*: The client generates `client_event_id` before attempting live requests and preserves it in `outbox.enqueue()`.
   - *Inference*: If a live request times out or is dropped after the server transaction commits, the replayed request hits `ON CONFLICT (client_event_id) DO NOTHING` in PostgreSQL, returning `duplicate: true`, which `classifyReply` maps to `'duplicate'` and evicts without secondary side effects.

4. **Step 4 — Realtime Status Listener Race Suppression**:
   - *Observation*: Database replication lag or delayed websocket packets can transmit an earlier status (e.g. `on_the_way`) after the provider swiped `arrived`.
   - *Inference*: Inspecting `pendingTargetRef.current` with `isAtOrPastStatus` before mutating state prevents the UI from snapping backwards, preserving optimistic state while still clearing the queued badge once the server confirms or advances past the target.

5. **Step 5 — Cross-Platform Build Determinism**:
   - *Observation*: Windows CMD and PowerShell reject POSIX inline environment syntax `CAPACITOR_ENV=development`.
   - *Inference*: Delegating Capacitor sync to `node scripts/sync-android.mjs` executes identically across Windows 11 and Linux/POSIX CI environments, ensuring reproducible APK builds.

---

## 3. Caveats

1. **Local Supabase Database Test Execution**: `packages/db/src/provider-job-events.db.test.ts` uses `describe.skipIf(!reachable)`. When local Supabase is offline, the suite skips cleanly. The idempotency logic is unit-tested at the route level in `status/route.test.ts` and in `outbox.test.ts`.
2. **Decoupled Photo Uploads**: Milestone 1 preserves existing `CompleteEntry` storage and replay behaviors. Asynchronous photo decoupling to `POST /api/jobs/[id]/photo` is scheduled for Milestone 4 (PR4).
3. **Cash Confirmation Outbox Queuing**: Queued cash confirmation with persistent idempotency keys is scheduled for Milestone 3 (PR3b / Feature 13).

---

## 4. Conclusion

Milestone 1 implementation is complete, robust, and verified against all functional, architectural, and integrity mandates.
- **Zero Data Loss Invariant**: 0 lost events across 50 simulated flaky/offline/flapping network runs.
- **Idempotent Status Transitions**: Monotonic rank comparison in `apply_provider_job_event` guarantees duplicate suppression when a booking is at or past target status.
- **Storage Isolation & Reliability**: Centralized storage layer with `navigator.storage.persist()` and key compatibility.
- **Client Integrity**: Persistent event ID reuse, realtime race suppression, standardized offline start code copy, and cross-platform Android sync scripts.
- **Test Matrix**: 100% pass across all 50 target tests, 194 provider tests, and 98 E2E tests, with clean TypeScript typecheck.

---

## 5. Verification Method

### 5.1 Verification Commands & Results

1. **Target Vitest Suite**:
   ```powershell
   npx vitest run apps/provider/lib/outbox.test.ts apps/provider/lib/offline-fallback.test.ts apps/provider/lib/job-complete-parity.test.ts apps/provider/app/api/jobs/[id]/status/route.test.ts
   ```
   *Result*:
   ```
   ✓ apps/provider/lib/offline-fallback.test.ts (4 tests) 6ms
   ✓ apps/provider/lib/job-complete-parity.test.ts (4 tests) 5ms
   ✓ apps/provider/lib/outbox.test.ts (33 tests) 12ms
   ✓ apps/provider/app/api/jobs/[id]/status/route.test.ts (9 tests) 15ms

   Test Files  4 passed (4)
        Tests  50 passed (50)
     Duration  796ms
   ```

2. **TypeScript Compilation Check**:
   ```powershell
   pnpm --filter @urban-assist/provider typecheck
   ```
   *Result*: Exited with code 0 (0 errors).

3. **All Provider Unit & Integration Tests**:
   ```powershell
   npx vitest run apps/provider/
   ```
   *Result*: 28 test files passed, 194 tests passed, 0 failed.

4. **Flaky Network Simulation Harness (50 Runs Chaos)**:
   ```powershell
   node tests/e2e-provider-apk/flaky-network-simulation.test.mjs
   ```
   *Result*:
   ```
   Total Simulated Runs: 50 | Total Outbox Actions: 250
   Total Lost Events: 0 (ZERO)
   >>> ACCEPTANCE CRITERIA VERIFIED: 0 LOST EVENTS ACROSS 50 RUNS (Exit Code: 0) <<<
   ```

5. **Comprehensive E2E Provider APK Suite (Tiers 1–4)**:
   ```powershell
   node tests/e2e-provider-apk/run-all.mjs
   ```
   *Result*: 98/98 tests passed across all tiers.

6. **Capacitor Cross-Platform Sync**:
   ```powershell
   node apps/provider/scripts/sync-android.mjs development
   ```
   *Result*: Exited with code 0. Assets synchronized to `android/app/src/main/assets/public` in 0.656s.

### 5.2 Key Files to Inspect
- `supabase/migrations/20261102090000_provider_job_event_reservation.sql`: Lines 100–128 (monotonic rank check).
- `apps/provider/lib/storage.ts`: `hasIndexedDB`, `initStorage`, `STORAGE_KEYS`.
- `apps/provider/lib/outbox.ts`: Key compatibility helpers and storage layer integration.
- `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx`: Lines 453–470 (realtime race filter) and line 1313 (offline start code label).
- `apps/provider/scripts/sync-android.mjs`: Cross-platform spawn wrapper.
- `apps/provider/lib/outbox.test.ts`: Expanded test suite (33 tests).

### 5.3 Invalidation Conditions
- Modification of migration timestamps `< 20261102090000`.
- Granting public/anon access to `apply_provider_job_event`.
- Removing `pendingTargetRef.current` check in `job-detail-client.tsx` realtime subscription.
- Desynchronizing `public/offline.html` and `android/app/src/main/assets/public/offline.html`.
