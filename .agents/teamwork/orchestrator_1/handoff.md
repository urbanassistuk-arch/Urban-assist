# Orchestrator Soft Handoff: Milestone 1 Iteration 2 -> Successor

**Document ID**: `HANDOFF-ORCHESTRATOR-GEN1-TO-GEN2`  
**From**: Project Orchestrator Gen 1 (`ff928ccc-9e91-43ee-bcee-67f1ca13416e`)  
**To**: Project Orchestrator Gen 2 (`self`)  
**Parent / Escalation Recipient**: Sentinel (`c5ad3d62-eb03-4f2d-8cb5-009a6a60eba2`)  
**Working Directory**: `c:\workspace\urban-assist\.agents\teamwork\orchestrator_1\`  
**Date**: `2026-11-02T08:21:00Z`  
**Type**: Soft Handoff (Succession threshold 16/16 reached)  

---

## 1. Observation: Current Project State

### 1.1 Completed Foundations
1. **Survey Phase**:
   - 3 Explorers (`5defb1da`, `b03b2256`, `6b2341eb`) comprehensively surveyed Next.js App router, Capacitor 6 shell, Supabase migrations/RPCs, reverse-engineered Urban Company blueprints (`docs/reverse-engineering/`), and test landscape.
   - Initialized `c:\workspace\urban-assist\.agents\teamwork\PROJECT.md` mapping all 35 features from `ORIGINAL_REQUEST.md` to 8 sequential PR milestones.

2. **Dual Track — E2E Testing Suite (COMPLETE & VERIFIED)**:
   - Authored by `test_writer_e2e_track` (`8cb94676`).
   - Published `c:\workspace\urban-assist\TEST_READY.md` and `TEST_INFRA.md`.
   - Test suites:
     - `tests/e2e-provider-apk/flaky-network-simulation.test.mjs`: 50-run chaos network flapping simulation (0 lost events across 250 outbox actions).
     - `e2e/tests/provider-offline-flapping.spec.ts`: Playwright CDP 2G throttling profiles (250kbps, 1500ms RTT) and offline disconnect verification.
     - `tests/e2e-provider-apk/db-concurrency-duplicate.test.mjs`: PostgreSQL concurrency duplicate tests (10x, 50x parallel races).
     - `node tests/e2e-provider-apk/run-all.mjs`: 98/98 tests passing across Tiers 1–4 in ~33ms.

3. **Milestone 1 — Iteration 1 Implementation & Gate Evaluation**:
   - `worker_m1` (`02115856`) implemented:
     - `supabase/migrations/20261102090000_provider_job_event_reservation.sql`: Added monotonic rank logic (`assigned`: 1 < `on_the_way`: 2 < `arrived`: 3 < `in_progress`: 4 < `completed`: 5).
     - `supabase/seed.sql`: Revoked execute from `public, anon, authenticated` and granted execute to `service_role`.
     - `apps/provider/lib/storage.ts`: Created storage layer with `hasIndexedDB()`, `OutboxUnavailableError`, `STORAGE_KEYS`, and `initStorage()` calling `navigator.storage.persist()`.
     - `apps/provider/lib/outbox.ts`: Hardened key compatibility (`outbox:<id>`, `outbox:entry:<id>`), strict response classifier, and per-booking FIFO queue halting.
     - `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx`: Reused `client_event_id` on retry, added realtime subscription filter using `isAtOrPastStatus` to discard stale server updates, and set offline start code label to `"Code will be checked when you're back online."`.
     - `apps/provider/app/offline/page.tsx` & `public/offline.html`: Removed deleted Retry button reference and unverified offline photo claims; preserved bit-for-bit native Android asset parity.
     - `apps/provider/scripts/sync-android.mjs`: Cross-platform Node sync script for `CAPACITOR_ENV=development`.
   - Gate Verification (Iteration 1):
     - `auditor_m1_1` (`36ac60fa`): Verdict `CLEAN`.
     - `challenger_m1_2` (`6b11f8ab`): Verdict `APPROVE` (0 lost events across 150 chaos runs, exact row count = 1).
     - `reviewer_m1_1` (`3b8b554c`): Verdict `REQUEST_CHANGES`.
     - `reviewer_m1_2` (`1f162870`): Verdict `REQUEST_CHANGES`.
     - `challenger_m1_1` (`86c16f64`): Verdict `REQUEST_CHANGES`.
   - Gate Result: `FAIL` (Reviewers & Challenger REQUEST_CHANGES).

4. **Milestone 1 — Iteration 2 Exploration Phase (COMPLETE)**:
   - Dispatched 3 parallel Explorers:
     - `explorer_m1_round2_1` (`dfdea6b6`): Analyzed `apply_provider_job_event` SQL migration and designed the exact fix using PostgreSQL's native JSONB operator `?` with null safety.
     - `explorer_m1_round2_2` (`b16ee6f8`): Traced `requeueDead` in `outbox.ts` and designed the exact `firstIndex` splice insertion fix and regression-locking unit tests.
     - `explorer_m1_round2_3` (`89957585`): Mapped the Firestore status stream optimistic guard in `job-detail-client.tsx:514-522` and resolved Node warning DEP0190 in `sync-android.mjs`.

---

## 2. Logic Chain: Iteration 2 Remediation Blueprint

The successor must dispatch an implementation worker (e.g. `worker_m1_it2`) with the 3 Explorer handoffs to apply the following 4 surgical changes:

### 2.1 Remediation 1: PL/pgSQL JSON Array Membership Operator Fix
- **Target File**: `supabase/migrations/20261102090000_provider_job_event_reservation.sql`
- **Root Cause**: `v_allowed := v_transitions ->> v_booking.status::text` extracts text `'["on_the_way", "cancelled"]'`, which `string_to_array` splits into `ARRAY['["on_the_way"', ' "cancelled"]']`. The condition `p_status = any(...)` never matches `'on_the_way'`, causing PostgreSQL to throw `invalid_status_transition` on every valid forward transition.
- **Fix**:
  1. Line 43: Change declaration `v_allowed text;` to `v_allowed jsonb;`.
  2. Lines 133–140: Replace with:
     ```sql
     v_allowed := v_transitions -> v_booking.status::text;
     -- A missing key in v_transitions returns null, and null ? p_status yields null.
     -- A null IF condition does not branch, so check null explicitly or an unknown
     -- status would fall through.
     if v_allowed is null
        or p_status is null
        or not (v_allowed ? p_status) then
       raise exception 'invalid_status_transition';
     end if;
     ```
- **Reference**: Detailed in `c:\workspace\urban-assist\.agents\teamwork\explorer_m1_round2_1\handoff.md`.

### 2.2 Remediation 2: Outbox Dead-Letter Requeue FIFO Ordering Preservation
- **Target File**: `apps/provider/lib/outbox.ts:548-557`
- **Root Cause**: `requeueDead` called `index.push(...)`, which appended requeued items to the end of the queue. If dependent entries (e.g. `completed`) were already queued for that booking, this caused `completed` to replay before `in_progress`, failing with `400 invalid_status_transition`.
- **Fix**:
  Replace lines 548–557 with:
  ```typescript
  const index = await readIndex();
  if (!index.some((item) => item.id === id)) {
    const requeuedMeta: OutboxMeta = {
      ...meta,
      attempts: 0,
      next_attempt_at: null,
      last_error: null,
    };
    const firstIndex = index.findIndex((item) => item.booking_id === meta.booking_id);
    if (firstIndex !== -1) {
      index.splice(firstIndex, 0, requeuedMeta);
    } else {
      index.push(requeuedMeta);
    }
    await store.set(INDEX_KEY, index);
  }
  ```
- **Test Updates**:
  1. Add the 2 locking unit tests designed in `c:\workspace\urban-assist\.agents\teamwork\explorer_m1_round2_2\handoff.md` to `apps/provider/lib/outbox.test.ts`.
  2. Update lines 248–255 in `tests/e2e-provider-apk/adversarial-milestone1.test.ts` to expect `seenReplay[0].id === 'a1'` and `seenReplay[1].id === 'a2'`.
- **Reference**: Detailed in `c:\workspace\urban-assist\.agents\teamwork\explorer_m1_round2_2\handoff.md`.

### 2.3 Remediation 3: Firestore Realtime Status Stream Optimistic Guard
- **Target File**: `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx:514-522`
- **Root Cause**: The Firestore `onEvents` status subscription callback directly updated `booking.status` without checking `pendingTargetRef.current` or `isAtOrPastStatus`, causing delayed Firestore packets to clobber optimistic local status back to an older status and prematurely dismiss the queued badge.
- **Fix**:
  Update lines 514–522 to mirror the Supabase Realtime guard:
  ```typescript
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
- **Reference**: Detailed in `c:\workspace\urban-assist\.agents\teamwork\explorer_m1_round2_3\handoff.md`.

### 2.4 Remediation 4: Android Sync Script Deprecation Warning Cleanup
- **Target File**: `apps/provider/scripts/sync-android.mjs:12`
- **Fix**: Pass the command string `spawn('npx cap sync android', { shell: true, stdio: 'inherit' })` without an `args` array to eliminate Node warning `DEP0190`.
- **Reference**: Detailed in `c:\workspace\urban-assist\.agents\teamwork\explorer_m1_round2_3\handoff.md`.

---

## 3. Milestone State Table

| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| M1 | P0 Outbox Reliability & Atomic Event Reservation | Features 1–8 | None | **IN_PROGRESS (Iteration 2: ready for Worker)** |
| M2 | P1a Centralized Net Utility & Connectivity Banner | Features 9–11 | M1 | PLANNED |
| M3 | P1b Idempotent Actions & Realtime Resync | Features 12–17 | M2 | PLANNED |
| M4 | P4 Photo Decoupling & Adaptive Compression | Features 18–19 | M1 | PLANNED |
| M5 | P2 Service Worker Caching & Offline Snapshots | Features 20–26 | M2 | PLANNED |
| M6 | P3 Geolocation Never-Block & Foreground Tracking | Features 27–30 | M1 | PLANNED |
| M7 | P3b Matching Staleness & Inactivity Heartbeat | Features 31–32 | M6 | PLANNED |
| M8 | P5 APK Release Guardrails & Observability | Features 33–35 | M5, M7 | PLANNED |
| M_E2E | E2E Testing Suite (Dual Track) | Comprehensive Opaque-Box E2E Test Suite | None (in parallel) | **DONE (TEST_READY.md published, 98/98 passing)** |
| M_FINAL | Final Milestone: 100% E2E Pass + Adversarial Hardening | Phase 1 + Phase 2 | M1–M8, M_E2E | PLANNED |

---

## 4. Immediate Concrete Next Steps for Successor

1. **Spawn Worker for Milestone 1 Iteration 2**:
   - Spawn a fresh worker `teamwork_worker` (e.g. named `worker_m1_it2`).
   - Working directory: `c:\workspace\urban-assist\.agents\teamwork\worker_m1_it2\`
   - Pass paths to:
     - `c:\workspace\urban-assist\.agents\teamwork\ORIGINAL_REQUEST.md` (mandatory verbatim path)
     - `c:\workspace\urban-assist\.agents\teamwork\PROJECT.md`
     - `c:\workspace\urban-assist\.agents\teamwork\explorer_m1_round2_1\handoff.md`
     - `c:\workspace\urban-assist\.agents\teamwork\explorer_m1_round2_2\handoff.md`
     - `c:\workspace\urban-assist\.agents\teamwork\explorer_m1_round2_3\handoff.md`
   - Include the **MANDATORY INTEGRITY WARNING** verbatim in prompt:
     > DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A teamwork_auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.
   - Require the worker to run:
     - `pnpm --filter @urban-assist/provider typecheck`
     - `npx vitest run apps/provider/lib/outbox.test.ts apps/provider/lib/job-complete-parity.test.ts apps/provider/lib/offline-fallback.test.ts "apps/provider/app/api/jobs/[id]/status/route.test.ts"`
     - `npx vitest run --config tests/e2e-provider-apk/vitest.config.mts tests/e2e-provider-apk/adversarial-milestone1.test.ts`
     - `node tests/e2e-provider-apk/run-all.mjs`
     - `node tests/e2e-provider-apk/flaky-network-simulation.test.mjs`
     - `node apps/provider/scripts/sync-android.mjs development`

2. **Run Verification Gate for Iteration 2**:
   - Spawn 2 fresh Reviewers (`teamwork_reviewer`): `reviewer_m1_it2_1`, `reviewer_m1_it2_2`.
   - Spawn 2 fresh Challengers (`teamwork_challenger`): `challenger_m1_it2_1`, `challenger_m1_it2_2`.
   - Spawn 1 fresh Forensic Auditor (`teamwork_auditor`): `auditor_m1_it2_1`.
   - Record verdicts in `c:\workspace\urban-assist\.agents\teamwork\orchestrator_1\GATE_STATUS.md`.
   - When all pass (auditor CLEAN, reviewers APPROVE, challengers APPROVE, builds/tests PASS), mark Milestone 1 as `DONE` in `PROJECT.md` and `progress.md`.

3. **Advance to Milestone 2 (P1a Net Utility & Connectivity Banner)**:
   - Features 9–11: `apps/provider/lib/net.ts`, `apps/provider/app/api/health/route.ts`, connectivity tracker with `@capacitor/network` + `navigator.onLine` + RTT health checks, offline/weak/online banner in `apps/provider/components/offline-banner.tsx`, and outbox auto-replay on app resume / connectivity restore.

---

## 5. Constraints & Hard Invariants

- **DISPATCH-ONLY**: Never write source code or run test commands directly.
- **Audit Enforcement**: Auditor `INTEGRITY VIOLATION` is a binary veto.
- **Never reuse a subagent** after it has delivered its handoff report — always spawn fresh agents.
- **Applied migrations invariant**: Never modify applied migrations (`< 20261102090000`). All new schema modifications must be added as new migration files with higher timestamps.
- **Database permissions**: Mirror all role grants in `seed.sql`; revoke explicitly from `public, anon, authenticated`; grant to `service_role`.
- **Git commits**: Commit strictly using `git commit --only <paths>`.
- **Theme**: Light theme only.

---

## 6. Key Artifacts Index

- `c:\workspace\urban-assist\.agents\teamwork\ORIGINAL_REQUEST.md`: Authoritative immutable user requirements.
- `c:\workspace\urban-assist\.agents\teamwork\PROJECT.md`: Master project specification, 35-feature inventory, 8 PR milestones, and interface contracts.
- `c:\workspace\urban-assist\TEST_READY.md`: Master E2E test suite readiness artifact (100% pass across Tiers 1–4).
- `c:\workspace\urban-assist\.agents\teamwork\orchestrator_1\BRIEFING.md`: Working state index.
- `c:\workspace\urban-assist\.agents\teamwork\orchestrator_1\progress.md`: Milestone progress checklist and heartbeat.
- `c:\workspace\urban-assist\.agents\teamwork\orchestrator_1\GATE_STATUS.md`: Structured gate verdict history.
- `c:\workspace\urban-assist\.agents\teamwork\explorer_m1_round2_1\handoff.md`: Database migration fix design.
- `c:\workspace\urban-assist\.agents\teamwork\explorer_m1_round2_2\handoff.md`: Outbox FIFO dead-letter requeue fix design.
- `c:\workspace\urban-assist\.agents\teamwork\explorer_m1_round2_3\handoff.md`: Firestore status stream guard & Android sync script design.
