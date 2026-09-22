-- Chef triage: admin-only Jev judgments over dietary_requirements and the
-- notes free text. Advisory badges only — nothing here changes a status, a
-- price or a queue order.
--
-- Three things that have each bitten this repo before:
--   1. The revoke is belt-and-braces (20260829093015 granted SELECT per-column,
--      so a new column is ungranted by default) — but it names the roles.
--      `revoke from public` is a no-op here.
--   2. supabase/seed.sql blanket-grants DML to authenticated before re-locking
--      per table and restates the chef_bookings grant model verbatim. The same
--      revoke is mirrored there in this change, or `supabase db reset` hands
--      these columns back on every fresh local DB.
--   3. Never edit this migration after it is applied. MCP apply_migration
--      renames the version string.

alter table public.chef_bookings
  add column triage jsonb,
  add column triage_model text,
  add column triage_at timestamptz;

comment on column public.chef_bookings.triage is
  'Admin-only Jev judgments (probabilities/scores only — no customer text). Never granted to anon/authenticated. Advisory badges only; derived at render by toBadges().';
comment on column public.chef_bookings.triage_model is
  'Model id the API returned (e.g. jev-1.13.0), so a badge can be traced to the weights that produced it.';
comment on column public.chef_bookings.triage_at is
  'When the judgments were last written. A null triage means never tried, skipped, or failed — indistinguishably, by design: awaiting a retriable failure on every admin view is worse than a row that fills in on the next load.';

-- Not added to any grant list. Read and written exclusively via
-- createServiceRole() after requireAdminPermission; every select on this table
-- stays an explicit column list, so select('*') still 42501s by design.
revoke select (triage, triage_model, triage_at)
  on public.chef_bookings from anon, authenticated;

-- chef_bookings is in the supabase_realtime publication (20260829093015 §6).
-- That is a second read path with the same exposure admin_notes and
-- chef_payout_pence already carry; the payload assertion lives in
-- apps/customer/__tests__/chef-e2e.ts (T13) rather than here.
