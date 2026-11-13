# Progress - challenger_m1_1

Last visited: 2026-11-02T08:08:00Z

## Status
Completed adversarial empirical review of Milestone 1. Two critical defects identified with reproducible test harnesses. Verdict issued: REQUEST_CHANGES.

## Completed
- [x] Received dispatch and initialized BRIEFING.md and DISPATCH.md.
- [x] Inspected worker handoff report, PROJECT.md, ORIGINAL_REQUEST.md, TEST_READY.md, and codebase.
- [x] Verified flaky network chaos harness (`tests/e2e-provider-apk/flaky-network-simulation.test.mjs`): 0 lost events across 50 runs.
- [x] Verified database concurrency duplicate harness (`tests/e2e-provider-apk/db-concurrency-duplicate.test.mjs`): exact row count = 1, 0 duplicates.
- [x] Verified targeted vitest suite (50/50 passed), E2E test suite (98/98 passed), typecheck (0 errors), and Capacitor sync (exit code 0).
- [x] Authored adversarial test suite (`tests/e2e-provider-apk/adversarial-milestone1.test.ts`) covering outbox error classification boundaries, key compatibility, storage quota rollback, dead letter requeue ordering, and realtime listeners.
- [x] Discovered two critical defects:
  1. `apps/provider/lib/outbox.ts:550`: `requeueDead` appends requeued entries to the end of the queue via `index.push`, inverting FIFO order when subsequent entries for that booking are already queued.
  2. `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx:514-522`: Firestore status stream `subscribeToBookingStatus` `onEvents` callback unconditionally overwrites local status without checking `pendingTargetRef.current` or `isAtOrPastStatus`.
- [x] Updated BRIEFING.md and prepared handoff report.
