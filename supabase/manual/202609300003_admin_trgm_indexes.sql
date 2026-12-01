-- APPLIED to the live project 2026-10-01 (4× CREATE INDEX CONCURRENTLY via the Supabase MCP execute_sql; pg_trgm via migration 20261001023035). Re-runs are safe (IF NOT EXISTS). Phase 2, Agent D.
-- Trigram/GIN indexes for admin search patterns (roadmap #10 P-8):
--   customers OR-ilike over profiles(full_name, email)
--     (app/(app)/customers/page.tsx:67-70);
--   postcode-prefix / city ilike over addresses(postcode, city)
--     (app/(app)/customers/page.tsx:38-40, bookings page postcode filter).
-- NON-TRANSACTIONAL: CREATE INDEX CONCURRENTLY cannot run inside a migration
-- transaction. Apply via psql with `set statement_timeout`, or the Supabase
-- dashboard SQL editor — NEVER via `supabase db push` in a transaction.
-- This file lives in supabase/manual/, NOT supabase/migrations/: the CLI
-- (>= 2.92, CI pins `latest`) applies every migration inside a pipeline and
-- rejects CONCURRENTLY with SQLSTATE 25001, so in migrations/ it would break
-- `supabase start` for every DB-backed CI job (supabase/cli#2898, #5139).
-- IF NOT EXISTS makes re-runs safe; writes are unaffected (read-only indexes).
-- Rollback per index:
--   drop index concurrently if exists public.profiles_full_name_trgm;
--   drop index concurrently if exists public.profiles_email_trgm;
--   drop index concurrently if exists public.addresses_city_trgm;
--   drop index concurrently if exists public.addresses_postcode_trgm;

-- NOTE: opclasses assume pg_trgm lives in the `extensions` schema (repo
-- convention per 202608080008). If the DBA finds pg_trgm in `public`, either
-- relocate it (`alter extension pg_trgm set schema extensions;`) or drop the
-- `extensions.` qualifier before applying.

create extension if not exists pg_trgm with schema extensions;

create index concurrently if not exists profiles_full_name_trgm
  on public.profiles using gin (full_name extensions.gin_trgm_ops);

create index concurrently if not exists profiles_email_trgm
  on public.profiles using gin (email extensions.gin_trgm_ops);

create index concurrently if not exists addresses_city_trgm
  on public.addresses using gin (city extensions.gin_trgm_ops);

create index concurrently if not exists addresses_postcode_trgm
  on public.addresses using gin (postcode extensions.gin_trgm_ops);
