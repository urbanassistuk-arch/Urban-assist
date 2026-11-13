# BRIEFING — 2026-11-02T08:08:00Z

## Mission
Empirically and adversarially stress-test Milestone 1 (P0 Outbox Reliability & Atomic Event Reservation) to determine whether to APPROVE or REQUEST_CHANGES.

## 🔒 My Identity
- Archetype: challenger
- Roles: critic, specialist
- Working directory: c:\workspace\urban-assist\.agents\teamwork\challenger_m1_1\
- Original parent: ff928ccc-9e91-43ee-bcee-67f1ca13416e
- Milestone: Milestone 1 (P0 Outbox Reliability & Atomic Event Reservation)
- Instance: 1 of 1

## 🔒 Key Constraints
- Review-only — do NOT modify implementation code
- Adversarial empirical challenge: must run verification code yourself, do not trust claims or logs; unverified claims do not count
- Keep .agents/teamwork/ limited to metadata only (tests run in tests/ directory or in-memory)

## Current Parent
- Conversation ID: ff928ccc-9e91-43ee-bcee-67f1ca13416e
- Updated: 2026-11-02T07:57:14Z

## Review Scope
- **Files to review**: `apps/provider/lib/outbox.ts`, `apps/provider/lib/storage.ts`, `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx`, `supabase/migrations/20261102090000_provider_job_event_reservation.sql`, `tests/e2e-provider-apk/*`
- **Interface contracts**: `PROJECT.md`, `ORIGINAL_REQUEST.md`, `TEST_READY.md`, `docs/reverse-engineering/checkout-and-booking/`
- **Review criteria**: Outbox reliability, error classification boundaries, key compatibility (`outbox:<id>` vs `outbox:entry:<id>`), atomic event reservations, duplicate concurrency, network resilience, optimistic lock handling

## Key Decisions Made
- Executed all required verification suites (`flaky-network-simulation.test.mjs`, `db-concurrency-duplicate.test.mjs`, provider vitest suite, E2E tiers 1-4, `sync-android.mjs`).
- Authored and executed dedicated adversarial stress suite in `tests/e2e-provider-apk/adversarial-milestone1.test.ts`.
- Confirmed two empirical defect discoveries:
  1. `apps/provider/lib/outbox.ts:550`: `requeueDead` uses `index.push(...)`, which appends requeued entries to the end of the queue. If downstream entries for that booking are waiting in the queue, this inverts the FIFO order per booking and causes subsequent transitions to fail with `400 invalid_status_transition`.
  2. `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx:514-522`: The Firestore status stream `subscribeToBookingStatus` `onEvents` callback does not check `pendingTargetRef.current` or `isAtOrPastStatus`, leaving a vulnerability where a delayed Firestore update clobbers optimistic local status back to an older status.
- Issued verdict: `REQUEST_CHANGES`.

## Artifact Index
- `DISPATCH.md` — Initial dispatch message
- `progress.md` — Liveness & progress tracking
- `tests/e2e-provider-apk/adversarial-milestone1.test.ts` — Adversarial test suite
- `handoff.md` — Final adversarial review handoff report

## Attack Surface
- **Hypotheses tested**:
  - H1: Network chaos under flapping connections does not drop events -> CONFIRMED (0 lost events across 50 runs).
  - H2: Database duplicate concurrency yields exact 1 row and 1 state transition -> CONFIRMED (tested up to 50x parallel race).
  - H3: 401 Unauthorized halts multi-booking queue without dropping or dead-lettering entries -> CONFIRMED.
  - H4: QuotaExceeded / storage failure rolls back partial writes atomically -> CONFIRMED.
  - H5: Legacy key `outbox:<id>` transparently loaded and dual-cleaned -> CONFIRMED.
  - H6: Dead-letter requeue preserves strict FIFO ordering per booking -> FAILED / DEFECT FOUND (`index.push` inverts queue order).
  - H7: Realtime status listeners ignore older events -> PARTIALLY FAILED / DEFECT FOUND (Supabase is guarded, but Firestore `subscribeToBookingStatus` is unguarded).
- **Vulnerabilities found**:
  - Critical Defect 1: `requeueDead` FIFO queue order inversion (`outbox.ts:550`).
  - Critical Defect 2: Unshielded Firestore realtime status clobbering in `job-detail-client.tsx:514-522`.
- **Untested angles**:
  - None within Milestone 1 scope.

## Loaded Skills
- None specified in dispatch
