# BRIEFING — 2026-11-02T08:50:00Z

## Mission
Investigate all client fetch usage across apps/provider/, analyze requirements for lib/net.ts (Requirement R2, Feature 9/10/11), and write an exhaustive architectural handoff report with exact types, timeout rules, retry/backoff logic, outbox integration, and test plan.

## 🔒 My Identity
- Archetype: explorer
- Roles: explorer, investigator
- Working directory: c:\workspace\urban-assist\.agents\teamwork\explorer_m2_1
- Original parent: 448ceb65-6956-4206-9e6d-a1b2f9521ff5
- Milestone: Milestone 2 (Feature F05: Offline Fallback Asset)
- Active Milestone: Milestone 2 (P1a Centralized Network Utility lib/net.ts)
- Current Parent ID: ff928ccc-9e91-43ee-bcee-67f1ca13416e

## 🔒 Key Constraints
- Read-only investigation — do NOT implement or modify project source code
- Write only to `c:\workspace\urban-assist\.agents\teamwork\explorer_m2_1\`
- Provide exact self-contained HTML and verification recipe for worker_m2 in handoff.md
- Report completion back to parent orchestrator via `send_message`
- Centralized network utility architecture and design only — read-only investigation
- Fully specify types, timeouts, retries, backoff, and unit test plan for worker_m2

## Current Parent
- Conversation ID: ff928ccc-9e91-43ee-bcee-67f1ca13416e
- Updated: 2026-11-02T08:50:00Z

## Investigation State
- **Explored paths**:
  - `apps/provider/components/outbox-replayer.tsx`
  - `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx`
  - `apps/provider/lib/outbox.ts` and `outbox.test.ts`
  - `apps/provider/lib/storage.ts`
  - `apps/provider/lib/native/geolocation.ts`
  - `apps/provider/lib/post-location.ts`
  - `apps/provider/components/offline-banner.tsx` and `offline-banner.test.tsx`
  - `apps/provider/app/(app)/dashboard.tsx`
  - `apps/provider/app/(app)/offer-card.tsx` and `offers/[id]/offer-detail.tsx`
  - `apps/provider/app/(app)/earnings/earnings-client.tsx`
  - `apps/provider/app/(app)/account/account-client.tsx`
  - `apps/provider/app/login/login-form.tsx` and `register/register-form.tsx`
  - `apps/provider/components/onboarding-client.tsx`
  - `tests/e2e-provider-apk/support/contracts.ts`
  - `tests/e2e-provider-apk/tier1-features.spec.ts` (Feature 9, 10, 11)
  - `tests/e2e-provider-apk/flaky-network-simulation.test.mjs`
  - `TEST_READY.md`, `PROJECT.md`, `ORIGINAL_REQUEST.md`
- **Key findings**:
  - Existing client fetch usage across apps/provider/ is fragmented and lacks unified timeout/error handling.
  - 80%+ of client fetch calls pass no AbortSignal, risking unbounded UI spinner hangs.
  - Outbox is decoupled from fetch: `outbox.ts` receives an injected `send` function in `replay()`; `outbox-replayer.tsx` executes actual HTTP calls.
  - Zero circular dependency between `lib/net.ts` and `lib/outbox.ts`.
  - Feature 9 contracts strictly validated: 10s read, 15s write, size-scaled upload (`Math.max(30000, Math.floor(sizeBytes / 1024) * 100)`).
  - Jittered exponential backoff: base 5s doubling to 5m, +/- 20% jitter, honoring `Retry-After`. Non-idempotent writes must fail fast without retry.
- **Unexplored areas**: None. Architectural design is complete and ready for worker implementation.

## Key Decisions Made
- [Net-Architecture] Design `apps/provider/lib/net.ts` as an independent zero-dependency (or `@capacitor/network` optional) module exporting `netFetch`, timeout calculators, retry/backoff formulas, and typed `NetResult<T>`.
- [Net-Types] Define `NetResult<T>` strictly covering `ok`, `offline`, `timeout`, `auth`, `conflict`, `server`.
- [Net-Integration] Integrate `netFetch` into `outbox-replayer.tsx` and `job-detail-client.tsx`, maintaining clear layered architecture without circular references.
- [Net-Tests] Formulate 15+ comprehensive unit test scenarios for `apps/provider/lib/net.test.ts` runnable via `pnpm vitest run apps/provider/lib/net.test.ts`.

## Artifact Index
- `DISPATCH.md` — Incoming dispatch messages
- `BRIEFING.md` — Persistent working memory
- `progress.md` — Liveness heartbeat and step tracking
- `handoff.md` — Final 5-component handoff report for worker_m2 and orchestrator
