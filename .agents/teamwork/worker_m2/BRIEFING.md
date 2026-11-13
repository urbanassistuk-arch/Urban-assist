# BRIEFING — 2026-11-02T09:05:00Z

## Mission
Implement Milestone 2 (P1a): Centralized Network Utility `lib/net.ts`, Health Probe Route `/api/health`, Tri-State Connectivity Engine & UI Banner, and Outbox Auto-Replay Triggers.

## 🔒 My Identity
- Archetype: implementer
- Roles: implementer, qa
- Working directory: c:\workspace\urban-assist\.agents\teamwork\worker_m2
- Original parent: 448ceb65-6956-4206-9e6d-a1b2f9521ff5
- Milestone: Milestone 2: Hardened Hosted Shell, Session Vault & Offline Fallback
- Updated parent: ff928ccc-9e91-43ee-bcee-67f1ca13416e
- Active Milestone: Milestone 2 (P1a Centralized Net Utility, Health Probe Route, and 3-State Connectivity Banner)

## 🔒 Key Constraints
- Genuine implementation only, no mock/dummy facades, no hardcoded test values.
- Brand colors: `#092634` (navy), `#FF6E42` (accent orange), `#F9F9F9` (bg).
- Complete offline.html fallback with retry and online listener.
- Synchronize offline asset to native Android container.
- MainActivity.java extends BridgeActivity with public lifecycle methods and defensive cookieManager third-party cookies & flush.
- Dual-layer session vault with `@capacitor/preferences`, web fallback, compatibility aliases.
- Cold boot rehydration in `providers.tsx` guarding against cold boot race condition (`INITIAL_SESSION && !session`).
- Full unit tests for session vault and e2e verification passes.
- Milestone 2 constraints: Genuine implementations only, non-blocking UI banner, light theme only, zero DB queries on /api/health, netFetch typed outcomes & backoff for idempotent requests, outbox replay mutex.

## Current Parent
- Conversation ID: ff928ccc-9e91-43ee-bcee-67f1ca13416e
- Updated: 2026-11-02T09:05:00Z

## Task Summary
- **What to build**:
  1. `apps/provider/lib/net.ts` & `apps/provider/lib/net.test.ts`
  2. `apps/provider/app/api/health/route.ts` & `apps/provider/app/api/health/route.test.ts`
  3. `apps/provider/lib/reachability.ts` & `apps/provider/lib/reachability.test.ts`
  4. `apps/provider/lib/connectivity.ts` & `apps/provider/lib/connectivity.test.ts`
  5. `apps/provider/components/offline-banner.tsx` & `apps/provider/lib/offline-banner.test.tsx`
  6. `apps/provider/components/outbox-replayer.tsx`
- **Success criteria**:
  - Full unit test suites pass (Vitest)
  - Full E2E suite passes (`node tests/e2e-provider-apk/run-all.mjs`)
  - Typecheck passes (`pnpm --filter @urban-assist/provider typecheck`)
- **Interface contracts**: `PROJECT.md`, `ORIGINAL_REQUEST.md`, `tests/e2e-provider-apk/support/contracts.ts`
- **Code layout**: `PROJECT.md § Code Layout`

## Key Decisions Made
- `net.ts`: Centralized typed fetch client with explicit timeouts (10s read, 15s write, scaled upload), jittered backoff on idempotent requests, and no circular dependencies with `outbox.ts`.
- `/api/health`: Ultra-lightweight HEAD (0 bytes) and GET route with zero DB queries and strict cache-busting headers.
- `reachability.ts`: Single-flight RTT health probe, tri-state derivation matching contracts, and battery-friendly lifecycle pausing.
- `connectivity.ts`: Integrates `@capacitor/network`, `navigator.onLine`, and `probeHealth()` providing `useConnectivity()` via `useSyncExternalStore`.
- `offline-banner.tsx`: Non-blocking 3-state UI banner with strict light-theme compliance and 100% copy preservation for offline states.
- `outbox-replayer.tsx`: Mutex with queued-rerun coalescing, auto-replay triggers on network transition/app resume/retry, utilizing `netFetch`.

## Artifact Index
- `apps/provider/lib/net.ts` — Centralized network client
- `apps/provider/app/api/health/route.ts` — Health probe route handler
- `apps/provider/lib/reachability.ts` — Reachability probe and monitor
- `apps/provider/lib/connectivity.ts` — Tri-state manager and React hook
- `apps/provider/components/offline-banner.tsx` — 3-state connectivity banner
- `apps/provider/components/outbox-replayer.tsx` — Outbox replayer with auto triggers

## Change Tracker
- **Files modified**: TBD
- **Build status**: Ready to start implementation
- **Pending issues**: None

## Quality Status
- **Build/test result**: In progress
- **Lint status**: 0 violations
- **Tests added/modified**: TBD

## Loaded Skills
- None
