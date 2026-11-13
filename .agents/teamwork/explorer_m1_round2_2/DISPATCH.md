## 2026-11-02T08:10:39Z

You are explorer_m1_round2_2, a read-only exploration agent.
Working directory: c:\workspace\urban-assist\.agents\teamwork\explorer_m1_round2_2\
Parent conversation ID: ff928ccc-9e91-43ee-bcee-67f1ca13416e

You MUST read the authoritative user request first:
`c:\workspace\urban-assist\.agents\teamwork\ORIGINAL_REQUEST.md`
And the master project plan:
`c:\workspace\urban-assist\.agents\teamwork\PROJECT.md`

### Task Objective
Milestone 1 Iteration 1 adversarial challenger `challenger_m1_1` identified a critical defect in outbox FIFO ordering during dead-letter requeue:
- In `apps/provider/lib/outbox.ts:548-557`, `requeueDead` uses `index.push(...)`, which appends requeued entries to the end of `outbox:index`.
- If subsequent entries for that booking are already queued (e.g. `a1: in_progress` failed with bad start code and was moved to dead letter, while `a2: completed` remains queued in `outbox:index`), when the provider corrects the start code and `requeueDead` is called, `a1` is pushed to the *end* of the queue.
- Replaying then attempts `a2` (`completed`) before `a1` (`in_progress`), inverting the FIFO order and causing `a2` to fail with `400 invalid_status_transition`.

Investigate `apps/provider/lib/outbox.ts` and `apps/provider/lib/outbox.test.ts` to:
1. Trace `requeueDead` and how `outbox:index` is read, modified, and stored.
2. Determine how `requeueDead` should position the requeued item to preserve strict per-booking FIFO order:
   - For example: find the index of the first existing entry in `index` that shares the same `booking_id`. If one exists, insert before it (`index.splice(firstIndex, 0, requeuedMeta)`). Otherwise, append (`index.push(requeuedMeta)`). Or sort by `created_at` timestamp.
3. Review `tests/e2e-provider-apk/adversarial-milestone1.test.ts` scenario 1.4 where this defect was reproduced.
4. Design a specific unit test in `apps/provider/lib/outbox.test.ts` to lock in this fix and prevent FIFO regression.

### Constraints
- READ-ONLY investigation: do NOT modify any source code files.
- Document full findings, exact line numbers, verified behavior, and recommended code changes for the implementation worker in `c:\workspace\urban-assist\.agents\teamwork\explorer_m1_round2_2\handoff.md`.
- Use send_message to report completion to parent `ff928ccc-9e91-43ee-bcee-67f1ca13416e`.
