# BRIEFING — 2026-11-02T09:02:00Z

## Mission
Investigate connectivity monitoring, Capacitor network & app listeners, offline banner UI, and replayOutbox triggering on network transition and app resume. Provide complete design for the 3-state connectivity model and UI banner.

## 🔒 My Identity
- Archetype: explorer
- Roles: explorer, investigator, architect
- Working directory: c:\workspace\urban-assist\.agents\teamwork\explorer_m2_3
- Original parent: 448ceb65-6956-4206-9e6d-a1b2f9521ff5
- Milestone: Milestone 2 (Feature F07: Native Session Token Vault)
- Re-assigned Milestone: Milestone 2 (P1a 3-State Connectivity Tracker & UI Banner)

## 🔒 Key Constraints
- Read-only investigation — do NOT implement or modify source code
- Write only to c:\workspace\urban-assist\.agents\teamwork\explorer_m2_3/
- Provide exact TypeScript code, signatures, and wiring recommendations in handoff.md
- Strict light theme only for UI components
- Tri-state connectivity derivation: online, weak, offline
- Guard against concurrent/re-entrant outbox replaying

## Current Parent
- Conversation ID: ff928ccc-9e91-43ee-bcee-67f1ca13416e
- Updated: 2026-11-02T08:46:12Z

## Investigation State
- **Explored paths**:
  - `apps/provider/components/offline-banner.tsx` (verified binary online/offline state, copy strings, styling, and test expectations)
  - `apps/provider/lib/offline-banner.test.tsx` (verified role="status" and text matching assertions)
  - `apps/provider/package.json` (confirmed `@capacitor/network` ^6.0.2, `@capacitor/app` ^6.0.1, `@capacitor/core` ^6.1.2 installed)
  - `apps/provider/components/outbox-replayer.tsx` (examined replaying promise, lack of export, lack of native app resume and tri-state triggers)
  - `apps/provider/lib/outbox.ts` (examined outbox queueing, backoff delays, and replay lifecycle)
  - `packages/native/src/app-lifecycle.ts` (checked existing native app lifecycle helpers)
  - `tests/e2e-provider-apk/support/contracts.ts` (verified `deriveConnectivityState` contract: 120ms -> online, 1500ms -> weak, null -> offline)
  - `tests/e2e-provider-apk/tier1-features.spec.ts` (confirmed Feature 10 and Feature 11 test assertions)
- **Key findings**:
  - Three sources of truth: `@capacitor/network` (hardware connection), `navigator.onLine` / window events (browser connection), and `HEAD /api/health` RTT measurement (reachability).
  - Derivation logic: `offline` if hardware or web interface is disconnected or health probe fails; `weak` if connected with RTT > 1000ms / 1500ms; `online` if healthy with RTT <= 1000ms.
  - Strict light theme banner design using `bg-amber/10` and `text-amber-deeper`, preserving 100% backward compatibility with `offline-banner.test.tsx`.
  - Mutex with queued-rerun coalescing for `replayOutbox()` guarding against parallel writes.
  - Auto-replay triggers on network transition (offline/weak -> online), native app resume (`App.addListener('appStateChange')`), and web resume (`visibilitychange`/`focus`).
- **Unexplored areas**: None. Complete design formulated.

## Key Decisions Made
- Formulated complete implementation for `apps/provider/lib/connectivity.ts` including `deriveConnectivityState`, `probeHealth`, `connectivityManager`, and `useConnectivity`.
- Formulated refactored `apps/provider/components/offline-banner.tsx` supporting online, weak, and offline states.
- Formulated refactored `apps/provider/components/outbox-replayer.tsx` exporting `replayOutbox()` with concurrency mutex and auto-replay triggers.
- Designed test suites for `connectivity.test.ts` and `offline-banner.test.tsx`.

## Artifact Index
- DISPATCH.md — record of orchestrator instructions
- BRIEFING.md — persistent working memory
- progress.md — liveness heartbeat
- handoff.md — final comprehensive report
