# Dispatch: auditor_m2_1 (Milestone 2 Forensic Auditor)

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
Perform forensic integrity verification:
1. Verify that all implementations are genuine and not hardcoded, dummy facades, or test-cheating shortcuts.
2. Check that `netFetch` implements genuine timeout abortion, real backoff calculation with jitter, and authentic error taxonomy.
3. Check that `route.ts` genuine HEAD/GET responses are served with genuine headers.
4. Check that `connectivity.ts` and `reachability.ts` perform genuine reachability calculations and listener management.
5. Check git provenance and ensure no prohibited modifications to applied migrations.
6. Compile your forensic audit verdict (`CLEAN` or `INTEGRITY VIOLATION` with binary veto authority) into:
   `c:\workspace\urban-assist\.agents\teamwork\auditor_m2_1\handoff.md`
   and notify the orchestrator via `send_message`.

## 2026-11-02T09:33:46Z
From: dcb6c22c-0a16-4de2-bebf-94eebe6e2110
Content:
You are auditor_m2_1, a teamwork_auditor subagent.
Your working directory is: c:\workspace\urban-assist\.agents\teamwork\auditor_m2_1\
Read your dispatch instructions in: c:\workspace\urban-assist\.agents\teamwork\auditor_m2_1\DISPATCH.md
Read the immutable original user request in: c:\workspace\urban-assist\.agents\teamwork\ORIGINAL_REQUEST.md
Read the project specifications in: c:\workspace\urban-assist\.agents\teamwork\PROJECT.md
Read the worker handoff report in: c:\workspace\urban-assist\.agents\teamwork\worker_m2_it1\handoff.md

Tasks:
1. Perform exhaustive forensic integrity checks on all Milestone 2 code and tests in apps/provider/.
2. Check for stubs, dummy facades, hardcoded test strings, or circumvented logic.
3. Verify git provenance and verify no modifications to applied migrations.
4. Issue an authoritative forensic verdict (CLEAN or INTEGRITY VIOLATION) in:
   c:\workspace\urban-assist\.agents\teamwork\auditor_m2_1\handoff.md
5. Send a completion message to the orchestrator via send_message.
