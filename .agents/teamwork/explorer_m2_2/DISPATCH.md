# Dispatch: explorer_m2_2 (Health Route & Reachability Probe Explorer)

## Context
Milestone 2 (P1a): Reachability Health Probe (`apps/provider/app/api/health/route.ts`).
Project specifications: `c:\workspace\urban-assist\.agents\teamwork\PROJECT.md`
Original user request: `c:\workspace\urban-assist\.agents\teamwork\ORIGINAL_REQUEST.md`

## Objective
Investigate existing health routes and client reachability checking across `apps/provider/` and architect the lightweight reachability probe satisfying Requirement R2.

## Scope & Analysis Questions
1. Check existing routes under `apps/provider/app/api/` or root `app/api/`. Does `/api/health` exist? What does it return?
2. Design `apps/provider/app/api/health/route.ts`:
   - Must handle `HEAD` and `GET` requests.
   - Minimal overhead, 0 database queries, 0 serialization overhead.
   - Response headers: `Cache-Control: no-store, no-cache, must-revalidate, max-age=0`, `Pragma: no-cache`.
   - Content-Length: 0 for HEAD. Fast 200 OK.
3. Design the client-side probe mechanism in `apps/provider/lib/reachability.ts` (or within `net.ts` / `connectivity.ts`):
   - Fast HEAD request to `/api/health` measuring RTT (Round Trip Time).
   - Distinguish true online, weak connection (e.g. high RTT > 1500ms or packet loss), and true offline.
   - Guard against caching by intermediate proxies/service workers (ensure `cache: 'no-store'` or cache-busting timestamp param if needed).
   - Frequency of polling: when should it probe? (e.g., periodic interval when active, immediately on network change / app resume, avoid battery drain).
4. Outline unit and integration test plan (`apps/provider/lib/reachability.test.ts` or route test).

## Output
Write your findings to `c:\workspace\urban-assist\.agents\teamwork\explorer_m2_2\handoff.md`.

## 2026-11-02T08:46:01Z
[Message] timestamp=2026-11-02T08:46:01Z sender=ff928ccc-9e91-43ee-bcee-67f1ca13416e priority=MESSAGE_PRIORITY_HIGH content=You are explorer_m2_2, a teamwork_explorer subagent working on Milestone 2 (P1a Health Route & Reachability Probe).
Your working directory is: c:\workspace\urban-assist\.agents\teamwork\explorer_m2_2\
Read your dispatch instructions in: c:\workspace\urban-assist\.agents\teamwork\explorer_m2_2\DISPATCH.md
Read the immutable original user request in: c:\workspace\urban-assist\.agents\teamwork\ORIGINAL_REQUEST.md
Read the project specifications in: c:\workspace\urban-assist\.agents\teamwork\PROJECT.md

Investigate health route implementations across apps/provider/, examine HEAD /api/health requirements, design the client-side reachability probe with RTT measurement and caching prevention, and outline testing strategies.
Write your completed report to c:\workspace\urban-assist\.agents\teamwork\explorer_m2_2\handoff.md and notify me via send_message when finished.
