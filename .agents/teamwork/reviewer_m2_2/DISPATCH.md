# Dispatch: reviewer_m2_2 (Milestone 2 Reviewer 2)

## Context
Milestone 2 (P1a): Centralized Network Utility `lib/net.ts`, Health Probe Route, and 3-State Connectivity Banner.
Target files in `apps/provider/`:
- `apps/provider/lib/net.ts`
- `apps/provider/lib/net.test.ts`
- `apps/provider/app/api/health/route.ts`
- `apps/provider/app/api/health/route.test.ts`
- `apps/provider/lib/reachability.ts`
- `apps/provider/lib/connectivity.ts`
- `apps/provider/lib/connectivity.test.ts`
- `apps/provider/components/offline-banner.tsx`
- `apps/provider/lib/offline-banner.test.tsx`
- `apps/provider/components/outbox-replayer.tsx`
Worker Handoff Report: `c:\workspace\urban-assist\.agents\teamwork\worker_m2_it1\handoff.md`

## Objective
Objectively review and adversarially challenge the work product:
1. Examine code correctness, edge cases, timeout handling, backoff jitter, race conditions, memory leaks, and interface conformance with `PROJECT.md` and `ORIGINAL_REQUEST.md`.
2. Run TypeScript compilation check:
   `pnpm --filter @urban-assist/provider typecheck`
3. Run Milestone 2 unit tests:
   `npx vitest run apps/provider/lib/net.test.ts apps/provider/app/api/health/route.test.ts apps/provider/lib/connectivity.test.ts apps/provider/lib/offline-banner.test.tsx`
4. Run full E2E test runner:
   `node tests/e2e-provider-apk/run-all.mjs`
5. Compile your review verdict (`APPROVE` or `REQUEST_CHANGES` with concrete evidence) into:
   `c:\workspace\urban-assist\.agents\teamwork\reviewer_m2_2\handoff.md`
   and notify the orchestrator via `send_message`.

## 2026-11-02T09:33:26Z
You are reviewer_m2_2, a teamwork_reviewer subagent.
Your working directory is: c:\workspace\urban-assist\.agents\teamwork\reviewer_m2_2\
Read your dispatch instructions in: c:\workspace\urban-assist\.agents\teamwork\reviewer_m2_2\DISPATCH.md
Read the immutable original user request in: c:\workspace\urban-assist\.agents\teamwork\ORIGINAL_REQUEST.md
Read the project specifications in: c:\workspace\urban-assist\.agents\teamwork\PROJECT.md
Read the worker handoff report in: c:\workspace\urban-assist\.agents\teamwork\worker_m2_it1\handoff.md

Tasks:
1. Examine code correctness, edge cases, timeouts, backoff, and interface conformance for Milestone 2 files in apps/provider/.
2. Run TypeScript compilation check: pnpm --filter @urban-assist/provider typecheck
3. Run Milestone 2 unit tests: npx vitest run apps/provider/lib/net.test.ts apps/provider/app/api/health/route.test.ts apps/provider/lib/connectivity.test.ts apps/provider/lib/offline-banner.test.tsx
4. Run full E2E test runner: node tests/e2e-provider-apk/run-all.mjs
5. Write your handoff report to: c:\workspace\urban-assist\.agents\teamwork\reviewer_m2_2\handoff.md with an explicit verdict (APPROVE or REQUEST_CHANGES).
6. Send a completion message to the orchestrator via send_message.

