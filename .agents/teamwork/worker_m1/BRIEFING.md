# BRIEFING — 2026-11-02T07:55:00Z

## Mission
Implement Milestone 1: P0 Outbox Reliability & Atomic Event Reservation for Urban Assist Provider APK.

## 🔒 My Identity
- Archetype: worker
- Roles: implementer, qa, specialist
- Working directory: c:\workspace\urban-assist\.agents\teamwork\worker_m1\
- Original parent: ff928ccc-9e91-43ee-bcee-67f1ca13416e
- Milestone: Milestone 1 (P0 Outbox Reliability & Atomic Event Reservation)

## 🔒 Key Constraints
- Never modify applied migrations (timestamps < 20261102090000).
- Mirror all role grants in seed.sql; explicitly name roles in revocation statements (public, anon, authenticated).
- Avoid SELECT * on column-granted tables (profiles, chef_bookings).
- Commit strictly using git commit --only <paths>.
- DO NOT CHEAT: Genuine implementations only, real state and logic, no hardcoded verification strings or bypasses.
- Write ownership restricted to the 13 specified files.

## Current Parent
- Conversation ID: ff928ccc-9e91-43ee-bcee-67f1ca13416e
- Updated: 2026-11-02T07:55:00Z

## Task Summary
- **What to build**:
  1. Monotonic status rank comparison & reservation duplicate handling in `apply_provider_job_event` migration & `seed.sql`.
  2. Centralized storage layer `apps/provider/lib/storage.ts` with IndexedDB detection and persistence.
  3. Client outbox hardening in `apps/provider/lib/outbox.ts` with key compatibility, queue halting on 401/network/5xx, jittered backoff, error classification.
  4. Client job-detail page updates: persistent event ID, realtime race suppression, offline start code messaging.
  5. Providers mounting `initStorage()`.
  6. Copy alignment in `offline/page.tsx`, `public/offline.html`, and `android/.../offline.html`.
  7. Cross-platform sync script `apps/provider/scripts/sync-android.mjs` and `package.json`.
  8. Comprehensive test suites across outbox, route, db, and typechecking.
- **Success criteria**:
  - All unit/integration tests pass (50/50 vitest target tests pass; 194/194 provider tests pass; 98/98 E2E tests pass).
  - TypeScript typecheck passes for `@urban-assist/provider` (0 errors).
  - Bit-for-bit parity between web and Android offline.html verified.
- **Interface contracts**: PROJECT.md / explorer handoff reports.
- **Code layout**: apps/provider, supabase/migrations, packages/db.

## Key Decisions Made
- Followed monotonic rank logic in `apply_provider_job_event` where `v_current_rank >= v_target_rank` returns `duplicate: true`.
- Centralized storage into `apps/provider/lib/storage.ts` and called `void initStorage()` on client mount in `apps/provider/app/providers.tsx`.
- Updated `outbox.ts` to support both `outbox:entry:<id>` and `outbox:<id>` keys seamlessly.
- Fixed realtime status listener in `job-detail-client.tsx` to discard incoming server status events older than `pendingTargetRef.current`.
- Created cross-platform `sync-android.mjs` to ensure `npx cap sync android` works seamlessly across Windows and POSIX.

## Artifact Index
- `.agents/teamwork/worker_m1/DISPATCH.md` — Assignment instructions
- `.agents/teamwork/worker_m1/BRIEFING.md` — Persistent memory
- `.agents/teamwork/worker_m1/progress.md` — Heartbeat log
- `.agents/teamwork/worker_m1/handoff.md` — Final handoff report

## Change Tracker
- **Files modified**:
  1. `supabase/migrations/20261102090000_provider_job_event_reservation.sql`: Added monotonic rank comparison (`v_current_rank >= v_target_rank` returns `{ duplicate: true }`).
  2. `supabase/seed.sql`: Verified `apply_provider_job_event` role grants/revocations mirroring.
  3. `apps/provider/lib/storage.ts`: Created centralized storage manager with `hasIndexedDB`, `initStorage()`, `OutboxUnavailableError`, `STORAGE_KEYS`.
  4. `apps/provider/lib/outbox.ts`: Integrated storage layer, key compatibility (`outbox:<id>` and `outbox:entry:<id>`).
  5. `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx`: Supported persistent `clientEventId`, filtered older realtime status updates via `pendingTargetRef.current`, updated offline start code copy.
  6. `apps/provider/app/providers.tsx`: Mounted `void initStorage()` on client boot.
  7. `apps/provider/app/offline/page.tsx`: Verified clean prose without "Retry button" reference.
  8. `apps/provider/public/offline.html` & `apps/provider/android/app/src/main/assets/public/offline.html`: Verified bit-for-bit asset parity without premature photo claim.
  9. `apps/provider/scripts/sync-android.mjs`: Created cross-platform sync script supporting `CAPACITOR_ENV=development`.
  10. `apps/provider/package.json`: Updated `cap:build:debug` and `cap:build:release` to invoke `sync-android.mjs`.
  11. `apps/provider/lib/outbox.test.ts`: Added tests for HTTP status matrix, event ID reuse, queue-wide 401 pause, and per-entry storage isolation (33 tests pass).
  12. `packages/db/src/provider-job-events.db.test.ts`: Added test verifying `duplicate: true` when booking is already past target status.
  13. `apps/provider/app/api/jobs/[id]/status/route.test.ts`: Added test verifying HTTP 200 with `duplicate: true` when booking is already past target status.
- **Build status**: PASS (typecheck + tests pass)
- **Pending issues**: None

## Quality Status
- **Build/test result**: All 50 Milestone 1 target tests pass; all 194 provider tests pass; typecheck clean (0 errors); 0 lost events across 50 simulation runs.
- **Lint status**: 0 violations in modified files.
- **Tests added/modified**: 8 new unit/integration test cases added.

## Loaded Skills
- None
