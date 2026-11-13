# Dispatch: explorer_m3_1 (Server Idempotency & Offer Locking Explorer)

## Context
Milestone 3 (P1b): Idempotent Actions & Offer Locking.
Project specifications: `c:\workspace\urban-assist\.agents\teamwork\PROJECT.md`
Original user request: `c:\workspace\urban-assist\.agents\teamwork\ORIGINAL_REQUEST.md`

## Objective
Investigate server-side and client-side handling of offer acceptance, expiration suppression, and idempotent writes across cash, availability, chat, and reviews satisfying Requirement R2.

## Scope & Analysis Questions
1. Inspect `apps/provider/app/api/offers/[id]/route.ts` (or relevant offer endpoints):
   - How is offer acceptance currently processed?
   - How to enforce `Idempotency-Key` or `client_event_id`?
   - How to implement per-offer locking (`SELECT ... FOR UPDATE`), 10s grace period for stale offers, and returning success when the offer is already won by the requesting provider?
2. Inspect client-side offer acceptance:
   - `apps/provider/app/(app)/offer-card.tsx` and `app/(app)/offers/[id]/offer-detail.tsx`:
   - How does the client trigger `/expire`? How to suppress `/expire` while an accept request is in-flight?
   - How to use `netFetch` with `idempotent: true` and explicit idempotency keys?
3. Inspect cash confirmation (`POST /api/cash-confirm`), availability updates (`POST /api/online`), chat messages (`POST /api/messages`), and reviews (`POST /api/reviews`):
   - How are idempotency keys received and checked on the server?
   - How to guarantee server deduplication and prevent duplicate entries on network drops?
4. Outline concrete database migration needs (if any idempotency column or table is needed) and client/server implementation code.

## Output
Write your findings to `c:\workspace\urban-assist\.agents\teamwork\explorer_m3_1\handoff.md` and notify the orchestrator via `send_message`.


## 2026-11-02T09:40:34Z
You are explorer_m3_1, a teamwork_explorer subagent investigating Milestone 3 (P1b Idempotent Actions & Offer Locking).
Your working directory is: c:\workspace\urban-assist\.agents\teamwork\explorer_m3_1\
Read your dispatch instructions in: c:\workspace\urban-assist\.agents\teamwork\explorer_m3_1\DISPATCH.md
Read the immutable original user request in: c:\workspace\urban-assist\.agents\teamwork\ORIGINAL_REQUEST.md
Read the project specifications in: c:\workspace\urban-assist\.agents\teamwork\PROJECT.md

Investigate server-side offer locking (FOR UPDATE, 10s grace, already won success), client /expire suppression during in-flight accept, and server-side idempotency for cash, availability, chat, and reviews.
Write your complete architectural handoff report to c:\workspace\urban-assist\.agents\teamwork\explorer_m3_1\handoff.md and notify me via send_message when finished.
