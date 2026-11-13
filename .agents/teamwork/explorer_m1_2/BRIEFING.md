# BRIEFING — 2026-11-02T07:35:00Z

## Mission
Investigate server-side RPC `apply_provider_job_event`, migration `20261102090000_provider_job_event_reservation.sql`, access controls, seed mirroring, and route handler integration for Milestone 1.

## 🔒 My Identity
- Archetype: explorer
- Roles: explorer, investigator, synthesizer
- Working directory: c:\workspace\urban-assist\.agents\teamwork\explorer_m1_2\
- Original parent: ff928ccc-9e91-43ee-bcee-67f1ca13416e
- Milestone: Milestone 1 (P0 Outbox Reliability & Atomic Event Reservation)

## 🔒 Key Constraints
- Read-only investigation — do NOT implement
- Never modify applied migrations (< 20261102090000)
- Mirror all role grants in supabase/seed.sql (grant execute to service_role; revoke from public, anon, authenticated)
- Avoid SELECT * on column-granted tables
- Produce structured fix recommendation with exact SQL/TypeScript code snippets in handoff.md

## Current Parent
- Conversation ID: ff928ccc-9e91-43ee-bcee-67f1ca13416e
- Updated: not yet

## Investigation State
- **Explored paths**:
  - `supabase/migrations/20261102090000_provider_job_event_reservation.sql`
  - `supabase/migrations/0019_edge_function_workflows.sql`
  - `supabase/seed.sql`
  - `apps/provider/app/api/jobs/[id]/status/route.ts` & `route.test.ts`
  - `apps/provider/app/api/jobs/[id]/complete/route.ts` & `route.test.ts`
  - `apps/provider/lib/outbox.ts` & `outbox.test.ts`
  - `apps/provider/lib/job-complete-parity.test.ts`
  - `packages/domain/src/bookings/job-status.ts`
  - `packages/domain/src/bookings/services/booking-service.ts`
  - `packages/db/src/provider-job-events.db.test.ts`
- **Key findings**:
  - Critical bug confirmed in line 103 of `20261102090000_provider_job_event_reservation.sql`: checks only `v_booking.status::text = p_status`. If booking has advanced to `arrived`, `in_progress`, or `completed` and client replays an earlier event (e.g. `on_the_way`), it throws `invalid_status_transition` instead of returning `{ ...booking, duplicate: true }`.
  - Exact lifecycle status hierarchy identified: `assigned` (1) < `on_the_way` (2) < `arrived` (3) < `in_progress` (4) < `completed` (5).
  - Start code verification in `apply_provider_job_event` calls `verify_booking_start_code` inside the atomic transaction; transaction rollback on non-'verified' result safely reverts `provider_job_events` reservation without burning `client_event_id` or consuming code. Rate limiting is enforced via `otpPhoneRateLimit().limit` in the API route.
  - Role grants in `20261102090000_...sql` and `supabase/seed.sql` both correctly revoke from `public, anon, authenticated` and grant to `service_role`.
  - Route handler `status/route.ts` cleanly intercepts `duplicate: true`, suppressing Firestore sync (`appendBookingStatus`) and customer notifications (`admin.from('notifications').insert`), returning HTTP 200 `{ ...booking, duplicate: true }`.
- **Unexplored areas**: None within Milestone 1 scope.

## Key Decisions Made
- Confirmed SQL replacement chunk for `apply_provider_job_event` line 100-105 using monotonic status ranking.
- Formulated exact SQL and TypeScript patch proposals and test recommendations.

## Artifact Index
- DISPATCH.md — record of orchestrator dispatches
- BRIEFING.md — persistent working memory
- progress.md — heartbeat progress tracker
- handoff.md — structured 5-component handoff report
