## 2026-11-02T07:39:28Z
You are worker_m1, the implementation worker for Milestone 1 (P0 Outbox Reliability & Atomic Event Reservation) of the Urban Assist Provider APK hardening project.

Your working directory is: c:\workspace\urban-assist\.agents\teamwork\worker_m1\
The authoritative request is at: c:\workspace\urban-assist\.agents\teamwork\ORIGINAL_REQUEST.md
The project plan and feature inventory are at: c:\workspace\urban-assist\.agents\teamwork\PROJECT.md
The M1 Explorer handoff reports to follow:
- Client outbox & storage: c:\workspace\urban-assist\.agents\teamwork\explorer_m1_1\handoff.md
- Database RPC & reservation: c:\workspace\urban-assist\.agents\teamwork\explorer_m1_2\handoff.md
- Copy, Android sync & tests: c:\workspace\urban-assist\.agents\teamwork\explorer_m1_3\handoff.md

Your parent is the Project Orchestrator (Conversation ID: ff928ccc-9e91-43ee-bcee-67f1ca13416e).

## MANDATORY INTEGRITY WARNING
DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A teamwork_auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.

## Write Ownership (Exclusively Owned Files)
1. `supabase/migrations/20261102090000_provider_job_event_reservation.sql`: Update `apply_provider_job_event` status check to implement monotonic rank comparison (`assigned`: 1 < `on_the_way`: 2 < `arrived`: 3 < `in_progress`: 4 < `completed`: 5; `completed` superseding `cancelled`). Return `{ booking: to_jsonb(v_booking), duplicate: true }` when `v_current_rank >= v_target_rank`. Ensure start code verification rollback is intact and permissions are revoked from `public, anon, authenticated` and granted to `service_role`.
2. `supabase/seed.sql`: Mirror role grants/revocations for `apply_provider_job_event`.
3. `apps/provider/lib/storage.ts`: Create centralized storage layer implementing `hasIndexedDB()`, `initStorage()` with `navigator.storage.persist()`, and key constants.
4. `apps/provider/lib/outbox.ts`: Ensure key compatibility (`outbox:<id>` and `outbox:entry:<id>`), `OutboxUnavailableError` handling, jittered exponential backoff, per-booking FIFO queue halting, and strict response classification.
5. `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx`:
   - Pass persistent `client_event_id` in status update calls and reuse on retry.
   - Update realtime status listener (`postgres_changes` on bookings table) to discard incoming server status events older than local pending outbox entries (`pendingTargetRef.current`).
   - Label offline start code step: "Code will be checked when you're back online".
6. `apps/provider/app/providers.tsx`: Mount `void initStorage()` on client boot.
7. `apps/provider/app/offline/page.tsx`: Update line 16 to remove deleted "Retry button" reference; use clean prose.
8. `apps/provider/public/offline.html` AND `apps/provider/android/app/src/main/assets/public/offline.html`: Update line 145 to remove premature completion photo claim while ensuring strict bit-for-bit asset parity.
9. `apps/provider/scripts/sync-android.mjs`: Create cross-platform Capacitor sync helper script ensuring `CAPACITOR_ENV=development` succeeds on Windows/POSIX.
10. `apps/provider/package.json`: Update `cap:build:debug` script to invoke `node scripts/sync-android.mjs development`.
11. `apps/provider/lib/outbox.test.ts`: Implement the 8 new test cases specified by explorer_m1_3 (full HTTP status matrix, event ID reuse, queue-wide 401 pause, and per-entry IndexedDB storage isolation).
12. `packages/db/src/provider-job-events.db.test.ts`: Add test case verifying duplicate: true when booking is already past target status.
13. `apps/provider/app/api/jobs/[id]/status/route.test.ts`: Add test case verifying HTTP 200 with duplicate: true when booking is already past target status.

## Standing Constraints
- Never modify applied migrations (timestamps `< 20261102090000`).
- Mirror all role grants in `seed.sql`; explicitly name roles in revocation statements (`public, anon, authenticated`).
- Avoid `SELECT *` on column-granted tables (`profiles`, `chef_bookings`).
- Commit strictly using `git commit --only <paths>`.

## Output Requirements
- Run all tests to verify your implementation:
  - `npx vitest run apps/provider/lib/outbox.test.ts`
  - `npx vitest run apps/provider/lib/offline-fallback.test.ts`
  - `npx vitest run apps/provider/lib/job-complete-parity.test.ts`
  - `npx vitest run apps/provider/app/api/jobs/[id]/status/route.test.ts`
  - `pnpm --filter @urban-assist/provider typecheck`
- Write comprehensive handoff report to `c:\workspace\urban-assist\.agents\teamwork\worker_m1\handoff.md` with: Observation, Logic Chain, Caveats, Conclusion, Verification Method. Include exact commands and outputs.
- Send a completion message to your parent (`ff928ccc-9e91-43ee-bcee-67f1ca13416e`).
