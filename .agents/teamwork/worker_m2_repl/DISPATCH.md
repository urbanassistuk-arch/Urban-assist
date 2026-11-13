# Dispatch: worker_m2_repl (Milestone 2 Replacement Implementation Worker)

## Context
Milestone 2 (P1a): Centralized Network Utility `lib/net.ts`, Health Probe Route, and 3-State Connectivity Banner.
The predecessor `worker_m2` has authored all target implementation files and test suites:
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

However, the predecessor was interrupted by a 429 quota exception before completing the test run and compiling the handoff report.

## Objective
Take over from the interruption point:
1. Verify all authored files for correctness against requirements R2 and interface contracts in `PROJECT.md`.
2. Run unit tests for Milestone 2:
   `pnpm vitest run apps/provider/lib/net.test.ts apps/provider/app/api/health/route.test.ts apps/provider/lib/connectivity.test.ts apps/provider/lib/offline-banner.test.tsx`
3. Run provider package tests:
   `pnpm --filter @urban-assist/provider test`
4. Run E2E test suite:
   `node tests/e2e-provider-apk/run-all.mjs`
5. If any test fails or TypeScript error occurs, make necessary fixes.
6. Compile and write the comprehensive handoff report to:
   `c:\workspace\urban-assist\.agents\teamwork\worker_m2\handoff.md`
   and notify the orchestrator via `send_message`.

## Mandatory Integrity Warning
DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A teamwork_auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.


## 2026-11-02T09:17:00Z
You are worker_m2_repl, a teamwork_worker subagent acting as the replacement worker for Milestone 2 (P1a Centralized Network Utility lib/net.ts, Health Route, and 3-State Connectivity Banner).
Your working directory is: c:\workspace\urban-assist\.agents\teamwork\worker_m2_repl\
Read your dispatch instructions in: c:\workspace\urban-assist\.agents\teamwork\worker_m2_repl\DISPATCH.md
Read the immutable original user request in: c:\workspace\urban-assist\.agents\teamwork\ORIGINAL_REQUEST.md
Read the project specifications in: c:\workspace\urban-assist\.agents\teamwork\PROJECT.md

MANDATORY INTEGRITY WARNING:
DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A teamwork_auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.

Resume work from the predecessor's authored files in apps/provider/, run the unit and E2E verification suites, address any issues, and write the full handoff report to c:\workspace\urban-assist\.agents\teamwork\worker_m2\handoff.md. Notify me via send_message when finished.
