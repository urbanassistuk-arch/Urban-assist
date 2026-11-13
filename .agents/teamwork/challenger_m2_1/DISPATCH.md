# Dispatch: challenger_m2_1 (Milestone 2 Challenger 1)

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
1. Stress-test `netFetch` timeouts, aborted signals, unparseable bodies, 429 Retry-After parsing, backoff jitter range (+/- 20%), upload scaling formula, and hardware offline transitions.
2. Stress-test tri-state connectivity derivation boundaries (RTT = 1000ms vs 1001ms, null RTT, hardware false).
3. Verify outbox replay trigger deduplication and event listeners.
4. Run test suites and record test outputs.
5. Compile your challenger verdict (`APPROVE` or `REQUEST_CHANGES` with empirical evidence) into:
   `c:\workspace\urban-assist\.agents\teamwork\challenger_m2_1\handoff.md`
   and notify the orchestrator via `send_message`.


## 2026-11-02T09:33:34Z
You are challenger_m2_1, a teamwork_challenger subagent.
Your working directory is: c:\workspace\urban-assist\.agents\teamwork\challenger_m2_1\
Read your dispatch instructions in: c:\workspace\urban-assist\.agents\teamwork\challenger_m2_1\DISPATCH.md
Read the immutable original user request in: c:\workspace\urban-assist\.agents\teamwork\ORIGINAL_REQUEST.md
Read the project specifications in: c:\workspace\urban-assist\.agents\teamwork\PROJECT.md
Read the worker handoff report in: c:\workspace\urban-assist\.agents\teamwork\worker_m2_it1\handoff.md

Tasks:
1. Empirically verify solution correctness, timeout resilience, and backoff jitter under adversarial stress.
2. Verify boundary conditions in deriveConnectivityState and ReachabilityMonitor.
3. Run tests and verify exit codes.
4. Write your handoff report to: c:\workspace\urban-assist\.agents\teamwork\challenger_m2_1\handoff.md with an explicit verdict (APPROVE or REQUEST_CHANGES).
5. Send a completion message to the orchestrator via send_message.
