# BRIEFING — 2026-11-02T08:05:00Z

## Mission
Perform independent, objective quality and adversarial review of Milestone 1 (Features 1–8: Outbox Reliability & Atomic Event Reservation).

## 🔒 My Identity
- Archetype: reviewer / critic
- Roles: reviewer, critic
- Working directory: c:\workspace\urban-assist\.agents\teamwork\reviewer_m1_2\
- Original parent: ff928ccc-9e91-43ee-bcee-67f1ca13416e
- Milestone: Milestone 1 (P0 Outbox Reliability & Atomic Event Reservation)
- Instance: 2 of 2 (reviewer_m1_2)

## 🔒 Key Constraints
- Review-only — do NOT modify implementation code
- Integrity check: detect hardcoding, facade logic, shortcuts, fabricated verification, self-certification
- Independent verification via executing tests, checking types, and reviewing logic

## Current Parent
- Conversation ID: ff928ccc-9e91-43ee-bcee-67f1ca13416e
- Updated: 2026-11-02T08:05:00Z

## Review Scope
- **Files to review**:
  - `supabase/migrations/20261102090000_provider_job_event_reservation.sql`
  - `supabase/seed.sql`
  - `apps/provider/lib/storage.ts`
  - `apps/provider/lib/outbox.ts`
  - `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx`
  - `apps/provider/app/providers.tsx`
  - `apps/provider/app/offline/page.tsx`
  - `apps/provider/public/offline.html`
  - `apps/provider/android/app/src/main/assets/public/offline.html`
  - `apps/provider/scripts/sync-android.mjs`
  - `apps/provider/package.json`
  - `apps/provider/lib/outbox.test.ts`
  - `packages/db/src/provider-job-events.db.test.ts`
  - `apps/provider/app/api/jobs/[id]/status/route.test.ts`
- **Interface contracts**: `PROJECT.md`, `ORIGINAL_REQUEST.md`, `TEST_READY.md`
- **Review criteria**: correctness, integrity, reliability, error handling, edge cases, conformance

## Key Decisions Made
- Independent test execution completed: Target Vitest (50/50 pass), typecheck (0 errors), E2E runner (98/98 pass), Flaky network simulation (50/50 pass, 0 lost events), DB concurrency test (pass), all provider vitest (194/194 pass).
- Identified Critical SQL defect in `supabase/migrations/20261102090000_provider_job_event_reservation.sql:133-140`: `v_allowed := v_transitions ->> v_booking.status::text` extracts JSON string `'["on_the_way", "cancelled"]'`; `string_to_array(v_allowed, ',')` splits on comma producing `['["on_the_way"', ' "cancelled"]']`, which never matches `'on_the_way'`. Every valid forward status transition in PostgreSQL will raise `'invalid_status_transition'`.
- Verdict determined: REQUEST_CHANGES.

## Artifact Index
- `c:\workspace\urban-assist\.agents\teamwork\reviewer_m1_2\handoff.md` — Final review report
- `c:\workspace\urban-assist\.agents\teamwork\reviewer_m1_2\progress.md` — Liveness heartbeat

## Review Checklist
- **Items reviewed**: All 14 files inspected; all test commands executed independently
- **Verdict**: REQUEST_CHANGES
- **Unverified claims**: Local Supabase DB test was skipped by worker due to unreachable local Supabase; unit tests mocked domain RPC, masking the SQL array parsing defect.

## Attack Surface
- **Hypotheses tested**: Monotonic status rank comparison, JSONB transition evaluation in PL/pgSQL, IndexedDB storage rollback on error, client event ID reuse, realtime race suppression.
- **Vulnerabilities found**: Fatal SQL syntax/type mismatch in `apply_provider_job_event` status transition check (`string_to_array` on JSON array string).
- **Untested angles**: Live Supabase container execution (blocked by local Windows environment permissions).
