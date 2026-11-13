# Dispatch: worker_m2_it1 (Milestone 2 Worker)

## Context
Milestone 2 (P1a): Centralized Network Utility `lib/net.ts`, Health Probe Route, and 3-State Connectivity Banner.
The files for Milestone 2 have been authored:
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

## Objective
1. Inspect the authored files in `apps/provider/` for Milestone 2 (Features 9, 10, 11).
2. Run TypeScript compilation check:
   `pnpm --filter @urban-assist/provider typecheck`
3. Run unit tests for Milestone 2:
   `npx vitest run apps/provider/lib/net.test.ts apps/provider/app/api/health/route.test.ts apps/provider/lib/connectivity.test.ts apps/provider/lib/offline-banner.test.tsx`
4. Run full unit test suite for provider:
   `pnpm --filter @urban-assist/provider test:unit`
5. Run E2E test suite:
   `node tests/e2e-provider-apk/run-all.mjs`
6. If any test fails or TypeScript errors appear, fix them directly in the target files.
7. Compile and write a comprehensive handoff report to:
   `c:\workspace\urban-assist\.agents\teamwork\worker_m2_it1\handoff.md`
   and notify the orchestrator via `send_message`.

## Mandatory Integrity Warning
DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A teamwork_auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.


## 2026-11-02T09:24:57Z
sender: dcb6c22c-0a16-4de2-bebf-94eebe6e2110
priority: MESSAGE_PRIORITY_HIGH
content:
You are worker_m2_it1, a teamwork_worker subagent responsible for executing and verifying Milestone 2 (P1a Centralized Network Utility lib/net.ts, Health Route, and 3-State Connectivity Banner).

Your working directory is:
c:\workspace\urban-assist\.agents\teamwork\worker_m2_it1\

Read your dispatch instructions in:
c:\workspace\urban-assist\.agents\teamwork\worker_m2_it1\DISPATCH.md

Read the immutable original user request in:
c:\workspace\urban-assist\.agents\teamwork\ORIGINAL_REQUEST.md

Read the project specifications in:
c:\workspace\urban-assist\.agents\teamwork\PROJECT.md

MANDATORY INTEGRITY WARNING:
DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A teamwork_auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.

Tasks:
1. Verify Milestone 2 files in apps/provider/:
   - apps/provider/lib/net.ts
   - apps/provider/lib/net.test.ts
   - apps/provider/app/api/health/route.ts
   - apps/provider/app/api/health/route.test.ts
   - apps/provider/lib/reachability.ts
   - apps/provider/lib/connectivity.ts
   - apps/provider/lib/connectivity.test.ts
   - apps/provider/components/offline-banner.tsx
   - apps/provider/lib/offline-banner.test.tsx
   - apps/provider/components/outbox-replayer.tsx
2. Run TypeScript compilation check:
   pnpm --filter @urban-assist/provider typecheck
3. Run unit tests for Milestone 2:
   npx vitest run apps/provider/lib/net.test.ts apps/provider/app/api/health/route.test.ts apps/provider/lib/connectivity.test.ts apps/provider/lib/offline-banner.test.tsx
4. Run full unit test suite for provider:
   pnpm --filter @urban-assist/provider test:unit
5. Run E2E test suite:
   node tests/e2e-provider-apk/run-all.mjs
6. Fix any issues encountered until all checks pass.
7. Write a detailed handoff report to:
   c:\workspace\urban-assist\.agents\teamwork\worker_m2_it1\handoff.md
8. Send a completion message back to the orchestrator via send_message.
