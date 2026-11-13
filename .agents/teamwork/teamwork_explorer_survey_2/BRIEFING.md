# BRIEFING — 2026-11-02T07:26:00Z

## Mission
Survey Server API endpoints, Database Schemas, Supabase Migrations, RPCs, and Concurrency Controls for the Urban Assist Provider APK hardening project.

## 🔒 My Identity
- Archetype: explorer
- Roles: explorer, synthesizer
- Working directory: c:\workspace\urban-assist\.agents\teamwork\teamwork_explorer_survey_2
- Original parent: ff928ccc-9e91-43ee-bcee-67f1ca13416e
- Milestone: Survey Phase

## 🔒 Key Constraints
- Read-only investigation — do NOT implement
- NEVER modify applied migrations
- Role grants must be mirrored in seed.sql, explicit role names in revocations, avoid SELECT * on column-granted tables
- Write only to your folder: c:\workspace\urban-assist\.agents\teamwork\teamwork_explorer_survey_2\

## Current Parent
- Conversation ID: ff928ccc-9e91-43ee-bcee-67f1ca13416e
- Updated: not yet

## Investigation State
- **Explored paths**:
  - `apps/provider/app/api/` (jobs/[id]/status, jobs/[id]/complete, offers/[id], offers/[id]/expire, cash-confirm, location, messages, online, reviews)
  - `supabase/migrations/` (134 migration files including `20261102090000_provider_job_event_reservation.sql`, `20260909020000_provider_job_events.sql`, `0001_schema.sql`, `0019_edge_function_workflows.sql`)
  - `supabase/seed.sql` (baseline grants, role revocations, column grant whitelists)
  - `packages/domain/src/matching/services/matching-engine.ts` (respondToOffer, expireOfferIfStale, locationMap, onlineSet)
  - `packages/domain/src/bookings/services/booking-service.ts` (applyProviderJobEvent, confirmCashPayment)
  - `packages/db/src/middleware.ts` & `apps/provider/proxy.ts` (updateSupabaseSession, getUser auth handling)
  - `apps/provider/lib/outbox.ts` & `apps/provider/components/outbox-replayer.tsx` (replay classifier, backoff, session refresh)
  - `apps/provider/public/sw.js` (service worker fetch rules)
- **Key findings**:
  - `apply_provider_job_event` RPC is in `20261102090000_provider_job_event_reservation.sql` and mirrored in `seed.sql`.
  - Photo upload is bundled synchronously in `/api/jobs/[id]/complete`; `/api/jobs/[id]/photo` does not exist yet.
  - Replaying accepted offer accept throws `offer_no_longer_pending` (needs duplicate success return); stale offers lack 10s grace.
  - Cash confirm lacks idempotency keys; re-updates timestamps on replay.
  - `/api/location` strips accuracy/source/confidence; `/api/provider/location/batch` is missing; `provider_location` table lacks metadata columns.
  - Matching algorithms lack 30m location staleness cutoff and 2hr idle provider offline threshold.
  - Middleware `updateSupabaseSession` redirects to `/login` on network timeout during `getUser()`, breaking offline capabilities.
  - `/api/health` does not exist yet for reachability probing.
- **Unexplored areas**: None within assigned survey scope.

## Key Decisions Made
- Completed read-only investigation across all 4 scope areas.
- Generated comprehensive 5-component survey report at `handoff.md`.

## Artifact Index
- DISPATCH.md — Initial dispatch instructions
- BRIEFING.md — Persistent memory index
- progress.md — Liveness heartbeat and progress log
- handoff.md — Comprehensive survey report
