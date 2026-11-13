# BRIEFING — 2026-11-02T09:48:00Z

## Mission
Investigate Milestone 3 (P1b Features 13 & 14: Queued Cash Confirmation, Queued Availability, Chat, and Reviews). Formulate blueprint for server deduplication, persistent idempotency keys, and offline queueing in `apps/provider/lib/outbox.ts` and client components.

## 🔒 My Identity
- Archetype: explorer
- Roles: Read-only investigation, analysis, synthesis
- Working directory: c:\workspace\urban-assist\.agents\teamwork\explorer_m3_2\
- Original parent: 448ceb65-6956-4206-9e6d-a1b2f9521ff5
- Milestone: M3 (Feature F09 - Geolocation Doorstep Telemetry & Geofence Bridge)
- Current Milestone: M3 P1b (Features 13 & 14: Queued Cash Confirmation, Queued Availability, Chat, Reviews)
- Subagent ID: explorer_m3_2

## 🔒 Key Constraints
- Read-only investigation — do NOT implement directly into codebase source files
- Deliver handoff report with 5 components (Observation, Logic Chain, Caveats, Conclusion, Verification Method) in `handoff.md`
- Keep BRIEFING under ~100 lines
- Maintain heartbeat in `progress.md`
- Scope Focus: Milestone 3 (P1b Features 13 & 14: Queued Cash Confirmation, Queued Availability, Chat, Reviews)

## Current Parent
- Conversation ID: dcb6c22c-0a16-4de2-bebf-94eebe6e2110
- Updated: 2026-11-02T09:37:47Z

## Investigation State
- **Explored paths**:
  - `apps/provider/app/api/cash-confirm/route.ts` & `route.test.ts`
  - `apps/provider/app/api/online/route.ts` & `route.test.ts`
  - `apps/provider/app/api/messages/route.ts`
  - `apps/provider/app/api/reviews/route.ts`
  - `packages/domain/src/bookings/services/booking-service.ts` (`confirmCashPayment`)
  - `packages/domain/src/messages/services/message-service.ts` (`sendBookingMessage`)
  - `packages/domain/src/reviews/services/review-service.ts` (`submitReview`)
  - `apps/provider/lib/outbox.ts`, `outbox.test.ts`, and `apps/provider/components/outbox-replayer.tsx`
  - `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx` & `apps/provider/app/(app)/dashboard.tsx`
  - `tests/e2e-provider-apk/tier1-features.spec.ts` & `flaky-network-simulation.test.mjs`
- **Key findings**:
  - Cash confirmation: `payments` table and `provider_job_events` already support idempotency check (`payments.status === 'succeeded'`); routes need `idempotency_key` and duplicate return.
  - Availability: `POST /api/online` and alias `/api/provider/availability` deduplicate using `profiles.is_online` and `last_seen_at`.
  - Chat: `messages.id` is UUIDv4 primary key; reusing `client_event_id` as `id` guarantees atomic deduplication on code `23505`.
  - Reviews: `reviews(booking_id, direction)` has unique constraint; code `23505` must return 200 with `duplicate: true` instead of 409 error.
  - Outbox: Extension with `CashEntry`, `AvailabilityEntry`, `ChatEntry`, `ReviewEntry` preserves FIFO per booking and isolates storage keys.
- **Unexplored areas**: None. Complete blueprint ready for worker.

## Key Decisions Made
- Design unified `OutboxEntry` union matching the test oracle `['status', 'cash', 'availability', 'chat', 'review', 'photo']`.
- Provide both top-level and `jobs/[id]` routes for maximum compatibility.

## Artifact Index
- `c:\workspace\urban-assist\.agents\teamwork\explorer_m3_2\DISPATCH.md` — Log of incoming dispatches
- `c:\workspace\urban-assist\.agents\teamwork\explorer_m3_2\progress.md` — Progress tracker and heartbeat
- `c:\workspace\urban-assist\.agents\teamwork\explorer_m3_2\BRIEFING.md` — Working memory
- `c:\workspace\urban-assist\.agents\teamwork\explorer_m3_2\handoff.md` — Final handoff report
