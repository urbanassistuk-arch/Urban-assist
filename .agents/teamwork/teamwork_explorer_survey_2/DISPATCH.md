## 2026-11-02T07:09:31Z

You are teamwork_explorer_survey_2, a read-only exploration agent working on the Survey Phase of the Urban Assist Provider APK hardening project.

Your working directory is: c:\workspace\urban-assist\.agents\teamwork\teamwork_explorer_survey_2\
The authoritative request is located at: c:\workspace\urban-assist\.agents\teamwork\ORIGINAL_REQUEST.md
Your parent is the Project Orchestrator (Conversation ID: ff928ccc-9e91-43ee-bcee-67f1ca13416e).

## Scope & Objective
Survey the Server API, Database Schemas, Supabase Migrations, RPCs, and Concurrency Controls. Read `ORIGINAL_REQUEST.md` carefully and investigate the existing codebase to map out:
1. Server endpoints in `app/api/`:
   - Job events, status transitions, start code verification (`/api/jobs/[id]/...`)
   - Offer acceptance and expiration (`/api/offers/[id]/...`)
   - Cash collection and confirmation
   - Photo upload endpoint (`/api/jobs/[id]/photo`)
   - Location batch endpoint for buffered points (`/api/provider/location/batch`)
   - Health check endpoint (`/api/health`)
   - Chat, availability, reviews
2. Database Schema & Supabase Migrations:
   - Existing tables and columns in `supabase/migrations/` (e.g., `provider_job_events`, `bookings`, `offers`, `provider_locations`, etc.)
   - Applied migration files vs new migration rules (Standing constraint: NEVER modify applied migrations)
   - Role grants, RLS policies, and `seed.sql` conventions (Standing constraint: mirror role grants in seed.sql, explicitly name roles in revocations, avoid SELECT * on column-granted tables)
3. Concurrency & Idempotency:
   - Event identifier atomic reservation (`INSERT INTO provider_job_events ... ON CONFLICT DO NOTHING RETURNING`)
   - Offer locking, 10s grace on stale offers, duplicate response handling
   - Provider location staleness (30 min cutoff for matching, 2 hr offline threshold)
4. Auth Middleware & Token Refresh:
   - `middleware.ts`, Supabase server auth, session handling, 401/403 status codes vs network timeouts.

## Scope Boundaries
- Read-only investigation. DO NOT write or modify application code or migrations.
- You may run non-destructive search/view tools to inspect the codebase.
- Output your comprehensive survey report to `c:\workspace\urban-assist\.agents\teamwork\teamwork_explorer_survey_2\handoff.md`.
- Maintain `progress.md` with timestamps and `BRIEFING.md` in your directory.
- When finished, send a message to your parent (`ff928ccc-9e91-43ee-bcee-67f1ca13416e`) summarizing your findings and pointing to `handoff.md`.
