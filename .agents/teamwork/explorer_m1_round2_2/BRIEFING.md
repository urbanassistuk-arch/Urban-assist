# BRIEFING — 2026-11-02T08:18:30Z

## Mission
Investigate dead-letter requeue FIFO ordering defect in outbox.ts and provide actionable recommendations and unit test designs.

## 🔒 My Identity
- Archetype: explorer
- Roles: explorer, analyst
- Working directory: c:\workspace\urban-assist\.agents\teamwork\explorer_m1_round2_2
- Original parent: ff928ccc-9e91-43ee-bcee-67f1ca13416e
- Milestone: milestone-1

## 🔒 Key Constraints
- Read-only investigation — do NOT implement
- Do NOT modify any source code files
- Document full findings, exact line numbers, verified behavior, and recommended code changes in handoff.md
- Use send_message to report completion to parent ff928ccc-9e91-43ee-bcee-67f1ca13416e

## Current Parent
- Conversation ID: ff928ccc-9e91-43ee-bcee-67f1ca13416e
- Updated: not yet

## Investigation State
- **Explored paths**:
  - `apps/provider/lib/outbox.ts` (lines 529-570 requeueDead, 420-517 replay, 350-371 enqueue, 95-101 keys)
  - `apps/provider/lib/outbox.test.ts` (lines 143-160 requeueDead test suite)
  - `tests/e2e-provider-apk/adversarial-milestone1.test.ts` (lines 190-259 scenario 1.4)
  - `tests/e2e-provider-apk/challenger-m1-adversarial.spec.ts` (lines 217-260 quarantine tests)
  - `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx` (lines 885-913 retryDead consumer)
- **Key findings**:
  - In `outbox.ts:548-557`, `requeueDead` uses `index.push(...)` which appends the requeued item to the end of `outbox:index`.
  - In a chained workflow (`a1: in_progress`, `a2: completed`), when `a1` is dead-lettered due to `invalid_start_code`, `a2` remains held in `index`.
  - When provider fixes the start code and `requeueDead('a1')` is called, `a1` is pushed behind `a2`, causing `replay` to attempt `a2` before `a1`, triggering `400 invalid_status_transition`.
  - In `adversarial-milestone1.test.ts:248-255`, this bug was asserted as current behavior with `expect(seenReplay[0].id).toBe('a2')`.
  - Requeuing should insert before the first existing entry for the same `booking_id` using `index.findIndex` and `index.splice(firstIndex, 0, requeuedMeta)`, or `index.push(requeuedMeta)` if none exist.
- **Unexplored areas**: none (investigation complete).

## Key Decisions Made
- Recommending `firstIndex` splice approach (`index.findIndex((item) => item.booking_id === meta.booking_id)`) over timestamp sorting because timestamp sorting is susceptible to clock skew and fails when test mock timestamps are identical strings (`ISO_NOW`).
- Designed two comprehensive unit tests for `outbox.test.ts` to lock in strict FIFO ordering across single-booking chains and interleaved multi-booking queues.
- Identified that `adversarial-milestone1.test.ts` lines 253-254 must be updated to expect `['a1', 'a2']` once the fix is applied.

## Artifact Index
- DISPATCH.md — Initial dispatch message
- progress.md — Liveness heartbeat
- handoff.md — Comprehensive 5-component report for implementation worker
