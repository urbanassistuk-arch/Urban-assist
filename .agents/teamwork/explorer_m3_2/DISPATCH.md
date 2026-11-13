# Dispatch: explorer_m3_2 (Realtime Channels, Resync & Layout Mounting Explorer)

## Context
Milestone 3 (P1b): Realtime Channels, Fallback Polling, and Layout Mounting.
Project specifications: `c:\workspace\urban-assist\.agents\teamwork\PROJECT.md`
Original user request: `c:\workspace\urban-assist\.agents\teamwork\ORIGINAL_REQUEST.md`

## Objective
Investigate realtime listeners (Supabase & Firestore), reconnect resync logic, fallback 30s polling, and app-level offer listener mounting satisfying Requirement R2.

## Scope & Analysis Questions
1. App-level layout mounting:
   - Inspect `apps/provider/app/(app)/layout.tsx`.
   - Where are offer listeners currently mounted? Are they currently mounted inside dashboard or individual pages, causing missed alerts when navigating between tabs?
   - How to mount a global offer listener in `(app)/layout.tsx` so new offer alerts and broadcasts are never missed?
2. Realtime channel resilience:
   - Inspect Supabase Realtime channel setup and Firestore `onSnapshot` listeners.
   - How do they handle network disconnects and reconnects?
   - How to trigger a full resync fetch immediately upon network reconnect (hooked into `connectivityManager` or `reachability:recovered` event)?
3. Fallback polling:
   - When realtime channels are disconnected (or when in `weak` / offline-recovering state), implement fallback polling every 30s for active offers and job status updates.
   - How to ensure fallback polling automatically stops when realtime channel connection is healthy to save battery/data?

## Output
Write your findings to `c:\workspace\urban-assist\.agents\teamwork\explorer_m3_2\handoff.md` and notify the orchestrator via `send_message`.


## 2026-11-02T09:40:40Z
Investigate layout-level offer listener mounting in (app)/layout.tsx, realtime reconnect resync logic, and fallback 30s polling when disconnected.
Write your complete architectural handoff report to c:\workspace\urban-assist\.agents\teamwork\explorer_m3_2\handoff.md and notify me via send_message when finished.
