# Dispatch: challenger_m2_2 (Milestone 2 Challenger 2)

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
Empirically and adversarially verify solution correctness, robustness, and performance:
1. Validate flaky network and concurrency conditions: verify that `netFetch` never leaks timers or hangs indefinitely when aborted.
2. Stress test `offline-banner.tsx` rendering under rapid state oscillations and outbox count changes.
3. Verify that `outbox-replayer.tsx` never spawns runaway parallel replays during network flapping.
4. Run test suites and record test outputs.
5. Compile your challenger verdict (`APPROVE` or `REQUEST_CHANGES` with empirical evidence) into:
   `c:\workspace\urban-assist\.agents\teamwork\challenger_m2_2\handoff.md`
   and notify the orchestrator via `send_message`.
