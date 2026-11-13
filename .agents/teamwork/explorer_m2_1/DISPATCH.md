# Dispatch: explorer_m2_1 (Network Utility Explorer)

## Context
Milestone 2 (P1a): Centralized Network Utility (`lib/net.ts`).
Project specifications: `c:\workspace\urban-assist\.agents\teamwork\PROJECT.md`
Original user request: `c:\workspace\urban-assist\.agents\teamwork\ORIGINAL_REQUEST.md`

## Objective
Investigate all client fetch usage across `apps/provider/` and architect the centralized network utility (`apps/provider/lib/net.ts`) satisfying Requirement R2.

## Scope & Analysis Questions
1. Examine existing fetch calls in `apps/provider/` (in `lib/outbox.ts`, components, hooks, api callers). How are timeouts, retries, and errors currently handled?
2. Design `apps/provider/lib/net.ts`:
   - Exact type definition for `NetResult<T>`:
     `{ kind: 'ok'; status: number; data: T } | { kind: 'offline'; error: string } | { kind: 'timeout'; timeoutMs: number } | { kind: 'auth'; status: 401 | 403; error: string } | { kind: 'conflict'; status: 409; error: string } | { kind: 'server'; status: number; error: string }`
   - Explicit timeouts: 10s default for reads (GET, HEAD), 15s default for writes (POST, PATCH, PUT, DELETE), size-scaled timeouts for uploads (e.g. photos/files: base + scale per MB).
   - AbortController / AbortSignal integration.
   - Jittered exponential backoff for idempotent requests: which status codes trigger retry (408, 429, 5xx, network drops)? How is jitter applied?
   - Non-idempotent requests: must fail fast without retry to prevent duplicate side effects.
3. How should `lib/net.ts` integrate with `outbox.ts` without circular dependencies?
4. Write out full implementation proposal, edge cases, and unit test suite plan (`apps/provider/lib/net.test.ts`).

## Output
Write your findings to `c:\workspace\urban-assist\.agents\teamwork\explorer_m2_1\handoff.md`.

## 2026-11-02T08:45:56Z
Investigate client fetch usage across apps/provider/, analyze requirements for lib/net.ts, and write a thorough, concrete architectural handoff report with exact types, timeout rules, retry/backoff logic, and test plan.
Write your completed report to c:\workspace\urban-assist\.agents\teamwork\explorer_m2_1\handoff.md and notify me via send_message when finished.

