# Dispatch: explorer_m2_3 (Connectivity Model & Banner Explorer)

## Context
Milestone 2 (P1a): 3-State Connectivity Tracker & UI Banner (`apps/provider/components/offline-banner.tsx`).
Project specifications: `c:\workspace\urban-assist\.agents\teamwork\PROJECT.md`
Original user request: `c:\workspace\urban-assist\.agents\teamwork\ORIGINAL_REQUEST.md`

## Objective
Investigate connectivity monitoring, app lifecycle resume events, and UI banner behavior across `apps/provider/` and architect the 3-state connectivity system satisfying Requirement R2.

## Scope & Analysis Questions
1. Inspect `apps/provider/components/offline-banner.tsx`:
   - How does it currently detect online/offline? What states does it support?
   - How does it render? (Ensure strict light theme compliance, non-blocking UI).
2. Integrate 3 sources of truth:
   - `@capacitor/network` (Network.addListener('networkStatusChange'))
   - `navigator.onLine` & `window.addEventListener('online'/'offline')`
   - Reachability health probe (`HEAD /api/health` with RTT measurement)
3. Derive the 3 distinct states:
   - `online`: connected, probe succeeds with healthy RTT (< 1500ms).
   - `weak`: connected to network (cellular or Wi-Fi) but high latency (RTT >= 1500ms) or intermittent probe timeouts/flapping.
   - `offline`: no network interface available OR probe completely fails/unreachable.
4. App lifecycle & Outbox triggering:
   - Listen to app resume via `@capacitor/app` (`App.addListener('appStateChange')`) and window focus/visibilitychange.
   - Trigger `replayOutbox()` whenever:
     a) Transition from `offline` -> `online` or `weak` -> `online`.
     b) App resumes from background to foreground.
   - Guard against concurrent/re-entrant outbox replaying.
5. Provide complete component design, hook design (`useConnectivity`), and unit test plan.

## Output
Write your findings to `c:\workspace\urban-assist\.agents\teamwork\explorer_m2_3\handoff.md`.

## 2026-11-02T08:46:12Z
You are explorer_m2_3, a teamwork_explorer subagent working on Milestone 2 (P1a 3-State Connectivity Tracker & UI Banner).
Your working directory is: c:\workspace\urban-assist\.agents\teamwork\explorer_m2_3\
Read your dispatch instructions in: c:\workspace\urban-assist\.agents\teamwork\explorer_m2_3\DISPATCH.md
Read the immutable original user request in: c:\workspace\urban-assist\.agents\teamwork\ORIGINAL_REQUEST.md
Read the project specifications in: c:\workspace\urban-assist\.agents\teamwork\PROJECT.md

Investigate connectivity monitoring, Capacitor network & app listeners, offline banner UI, and replayOutbox triggering on network transition and app resume. Provide complete design for the 3-state connectivity model and UI banner.
Write your completed report to c:\workspace\urban-assist\.agents\teamwork\explorer_m2_3\handoff.md and notify me via send_message when finished.
