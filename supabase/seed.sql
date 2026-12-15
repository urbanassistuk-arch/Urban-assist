-- Local demo fixtures. Runs on `supabase db reset` after migrations.
-- Catalog categories/promos already come from migration 0004_seed.sql.
-- Profiles are created by handle_new_user from auth.users meta.role.

begin;

-- ── Local grant baseline ────────────────────────────────────────────────────
-- Hosted Supabase grants anon/authenticated full DML by default; local roles.sql
-- (CLI 2.109) only leaves Truncate/References/Trigger/Maintain on tables created
-- by postgres. Without this, RLS policies exist but PostgREST returns 42501.
grant select on all tables in schema public to authenticated;
grant insert, update, delete on all tables in schema public to authenticated;
-- 20260901091209 (#97): anon never gets the blanket grant. Its whole surface is
-- the catalog, public browse tables, and the profiles column list below.
grant select on public.service_categories,
                public.service_subcategories,
                public.service_skus,
                public.service_attributes,
                public.service_sku_variants,
                public.service_sku_addons,
                public.provider_services,
                public.reviews
  to anon;
-- 20261012140000 (PR3): platform_settings public rows (maintenance, min build
-- time) are polled unauthenticated by both apps; RLS hides non-public rows.
grant select on public.platform_settings to anon, authenticated;
revoke insert, update, delete, truncate on public.platform_settings from anon, authenticated;

-- service_role is affected by the same local default. Hosted grants it full DML on
-- every public table; locally it was left with only Truncate/References/Trigger, so
-- anything server-side failed with 42501 — `pnpm bootstrap:admin` got as far as
-- creating the auth user and the profile, then died on admin_roles. Verified against
-- production: service_role holds DELETE,INSERT,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE.
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- Re-apply intentional locks from security migrations so RLS tests stay honest.
revoke update on public.profiles from anon, authenticated;
grant update (full_name, phone, avatar_url, bio, notification_prefs)
  on public.profiles to authenticated;
revoke insert, delete, truncate on public.profiles from anon, authenticated;
-- 20260831183444: the `read provider public fields` policy is qual (role='provider')
-- with no column restriction — RLS filters rows, never columns — so anon could read
-- every column of every provider row, including email, phone and stripe_account_id.
-- Column grants are the only lever. This list is the union of the three
-- anon-reachable reads: providers/[id]/page.tsx:15 and :40, homepage-data.ts:242.
-- PostgREST needs SELECT on filter columns too, hence role/kyc_status/rating_count.
revoke select on public.profiles from anon;
grant select (id, role, full_name, avatar_url, rating_avg, rating_count, kyc_status, acceptance_rate)
  on public.profiles to anon;
-- 20260901091221 (#98): authenticated reads every column EXCEPT email — the
-- provider-fields policy exposes provider rows to all signed-in users and RLS
-- cannot filter columns. Email flows go through service_role.
-- 20261114130000 (audit #9): phone left too — any customer could harvest every
-- provider's number. Own phone: my_profile_phone() / service role.
revoke select on public.profiles from authenticated;
grant select (
  id, role, full_name, avatar_url, kyc_status,
  rating_avg, rating_count, acceptance_rate, is_online, last_seen_at,
  created_at, stripe_account_id, business_name, years_experience, bio,
  travel_radius_miles, registration_completed, is_blocked, bg_consent,
  notification_prefs
) on public.profiles to authenticated;

-- 20260922104500: a provider must not author their own DBS validity. expires_at and
-- purged_at are withheld from the insert grant, and UPDATE is revoked outright, so the
-- only unexpired-DBS claim the approval RPC can see is one the provider could not forge.
-- storage_path stays insertable (the upload needs it) and nullable (the retention cron
-- nulls it) — "a dbs row with no file" is blocked in the RPC, not by a grant.
revoke insert, update on public.provider_documents from anon, authenticated;
grant insert (provider_id, doc_type, storage_path, issued_on, dbs_level)
  on public.provider_documents to authenticated;
-- Column lists do not extend to columns added later, so the two profiles grants above
-- do not cover these and the badge would silently read nothing.
grant select (dbs_verified_until) on public.profiles to anon, authenticated;
grant select (kyc_decided_at) on public.profiles to authenticated;
grant execute on function public.my_profile_phone() to authenticated;
revoke execute on function public.my_profile_phone() from public, anon;
-- 20261215130000 (Aikido 20): private provider fields leave the session grant above;
-- the owner reads them via my_profile_private(). Mirror so local stays honest.
revoke select (stripe_account_id, is_blocked, kyc_decided_at, notification_prefs, bg_consent, last_seen_at)
  on public.profiles from anon, authenticated;
grant execute on function public.my_profile_private() to authenticated;
revoke execute on function public.my_profile_private() from public, anon;

-- 202608080007: offer responses are service-role only. Without this the blanket grant
-- above re-opens direct PATCH /rest/v1/booking_offers, which let a provider flip their own
-- declined offers to 'accepted' and pin acceptance_rate at 1.0.
revoke insert, update, delete, truncate on public.booking_offers from anon, authenticated;
-- 20261012170000 (PR7): the refunds ledger is service-role only.
revoke all on public.refunds from anon, authenticated;
-- 20261116090000: the cash-commission ledger is service-role only.
revoke all on public.provider_ledger from anon, authenticated;

-- 20261012200000 (PR12): metrics history is service-role only.
revoke all on public.daily_metrics from anon, authenticated;

-- 20261012180000 (PR9): customers read replies on their own tickets (RLS) but
-- never write messages; reports are insert + own-read only.
revoke all on public.support_ticket_messages from anon;
revoke insert, update, delete, truncate on public.support_ticket_messages from authenticated;
revoke all on public.user_reports from anon;
revoke update, delete, truncate on public.user_reports from authenticated;

-- 20261012150000 (PR4): admin broadcasts are service-role only; the fan-out
-- lands in notifications, which keeps its owner-read policy.
revoke all on public.admin_broadcasts from anon, authenticated;

-- 20260909020000: provider_job_events is service-role only (offline replay dedupe).
-- The blanket grants above would re-open it; mirror the migration.
revoke all on public.provider_job_events from anon, authenticated;

-- 20261102090000: apply_provider_job_event reserves the event id, checks the
-- transition and consumes the start code in one transaction. SERVICE ROLE ONLY:
-- a session key must never reach it, because p_provider_id is trusted input.
-- Hosted/default ACLs grant EXECUTE to anon/authenticated on every new function,
-- so name all three sources (PUBLIC included) before granting service_role.
revoke execute on function public.apply_provider_job_event(
  uuid, uuid, text, uuid, timestamptz, text, text, text
) from public, anon, authenticated;
grant execute on function public.apply_provider_job_event(
  uuid, uuid, text, uuid, timestamptz, text, text, text
) to service_role;

-- 20260909030000: bookings INSERT is service-role only (forged total_pence /
-- status via POST /rest/v1/bookings). The blanket grants above would re-open
-- it; mirror the migration. createBooking() inserts via service_role.
revoke insert, update, delete, truncate on public.bookings from anon, authenticated;
-- 202608170001: provider_sensitive_details is service-role write-only. Mirror
-- here so local `supabase db reset` stays honest with hosted.
revoke update, delete, truncate on public.provider_sensitive_details from anon, authenticated;
-- 20261215120000: TRUNCATE ignores RLS; no client role ever needs it. Mirror the migration.
revoke truncate on all tables in schema public from anon, authenticated;

-- 20260901091125 (#95): promo codes are not enumerable pre-auth. The blanket
-- SELECT grant above re-opens them to anon; the homepage banner reads via
-- service_role instead.
revoke all on public.promo_codes from anon;

revoke insert, update, delete, truncate on public.service_categories from anon, authenticated;
revoke insert, update, delete, truncate on public.service_subcategories from anon, authenticated;
revoke insert, update, delete, truncate on public.service_skus from anon, authenticated;
revoke insert, update, delete, truncate on public.service_attributes from anon, authenticated;
-- 20261030120000: L4 catalogue is service-role write-only. booking_items
-- (20260904080112) was never mirrored here; createBooking writes it via service_role.
revoke insert, update, delete, truncate on public.service_sku_variants, public.service_sku_addons from anon, authenticated;
revoke insert, update, delete, truncate on public.booking_items from anon, authenticated;

-- 20260829145921: chef bookings use column-level privileges — chef_payout_pence
-- and admin_notes are never customer-readable, and customers can only write the
-- accept/discuss columns. The blanket grants above re-open full DML, so the
-- whole grant model is restated here verbatim from the migration.
revoke select, insert, update, delete, truncate on public.chef_bookings from anon, authenticated;
grant select (
  id, customer_id, event_type, event_date, guest_count, cuisine_preferences,
  dietary_requirements, budget_indication, notes, postcode, status,
  quoted_price_pence, booking_id, created_at, updated_at,
  time_slot, cuisine, dishes_count, venue_type, helpers_count, address,
  quote_summary, assigned_chef
) on public.chef_bookings to authenticated;
grant insert (
  customer_id, event_type, event_date, guest_count, cuisine_preferences,
  dietary_requirements, budget_indication, notes, postcode,
  time_slot, cuisine, dishes_count, venue_type, helpers_count, address
) on public.chef_bookings to authenticated;
grant update (status, notes) on public.chef_bookings to authenticated;
-- 20260922205301: chef triage columns are admin-only and deliberately absent
-- from the grant list restated above. Mirror the migration's named-role revoke
-- anyway: the blanket `grant select on all tables` at the top of this seed
-- would otherwise hand them to authenticated on every `supabase db reset`.
revoke select (triage, triage_model, triage_at)
  on public.chef_bookings from anon, authenticated;
-- 20261113090000: chef reviews are written by the service role only.
revoke all on public.chef_reviews from anon, authenticated;
grant select on public.chef_reviews to authenticated;

-- 20260831060000: revoke anon execute granted by default ACL. Hosted default ACL
-- grants every new function in public to anon/authenticated; local CLI does the same.
-- Without this, `supabase db reset` silently reopens the 43 SECURITY DEFINER
-- anon-executable hole that the migration closes. Keepers are the only functions
-- RLS policies evaluate as the calling role, plus the two intentional public RPCs.
-- postgis moved to `extensions` in 20261001170000; guard so the seed runs either way.
do $$
begin
  if to_regclass('public.spatial_ref_sys') is not null then
    execute 'revoke insert, update, delete on public.spatial_ref_sys from anon, authenticated';
  end if;
  if to_regclass('extensions.spatial_ref_sys') is not null then
    execute 'revoke insert, update, delete on extensions.spatial_ref_sys from anon, authenticated';
  end if;
end $$;

do $$
declare
  r record;
  v_keeper text[] := array[
    'user_role','admin_has_permission','has_admin_role','is_admin_user',
    'chef_social_proof','wallet_balance','booking_customer_name','st_estimatedextent',
    -- 20260831202812: policy helpers as well. Authenticated-only, but the loop must not
    -- take them if a future default ACL ever hands anon EXECUTE.
    'user_has_offer_on_booking','user_serves_address',
    -- 20261012120000 (PR1): the typed-code check in the booking wizard runs as
    -- the signed-in customer.
    'check_promo_code'
  ];
begin
  for r in
    select p.oid, p.proname, pg_get_function_identity_arguments(p.oid) as args
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    -- deptype='e' excludes extension-owned functions: PostGIS and pg_net live in
    -- public, and revoking their 718 functions breaks geometry under a user session.
    left join pg_depend d on d.objid = p.oid and d.deptype = 'e'
    where n.nspname='public' and d.objid is null and p.prokind in ('f','p')
      and not p.proname = any(v_keeper)
      and has_function_privilege('anon', p.oid, 'EXECUTE')
  loop
    -- Must name all three. Postgres grants EXECUTE to PUBLIC on every new function,
    -- and Supabase's default ACL grants it to anon/authenticated as named roles.
    -- Revoking only one source leaves has_function_privilege('anon',...) true.
    execute format('revoke execute on function public.%I(%s) from public, anon, authenticated', r.proname, r.args);
  end loop;
  if exists (
    select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname='wallet_balance'
      and has_function_privilege('anon', p.oid, 'EXECUTE')
  ) then
    execute 'revoke execute on function public.wallet_balance(uuid) from anon';
  end if;
end;
$$;
-- Ensure booking_customer_name stays authenticated-only (anon revoked above, but
-- explicit grant ensures a fresh local DB matches production 20260831045534)
grant execute on function public.booking_customer_name(uuid) to authenticated;
revoke execute on function public.booking_customer_name(uuid) from anon;
-- wallet_balance: authenticated + service_role, anon revoked
grant execute on function public.wallet_balance(uuid) to authenticated, service_role;
revoke execute on function public.wallet_balance(uuid) from anon;
-- RLS helpers must be executable by the calling role. 20261128090200 moved every
-- helper-calling policy to TO authenticated (anon policies no longer call them), and
-- revoked anon/PUBLIC. Mirror that here: seed runs after migrations and would re-open it.
grant execute on function public.user_role() to authenticated, service_role;
grant execute on function public.is_admin_user(uuid) to authenticated, service_role;
grant execute on function public.has_admin_role(uuid, text) to authenticated, service_role;
grant execute on function public.admin_has_permission(text) to authenticated, service_role;
revoke execute on function public.user_role() from public, anon;
revoke execute on function public.is_admin_user(uuid) from public, anon;
revoke execute on function public.has_admin_role(uuid, text) from public, anon;
revoke execute on function public.admin_has_permission(text) from public, anon;
-- 20261114090000: role→permission mapping split out of admin_has_permission (which now
-- also requires aal2). Authenticated-only: it reveals the caller's own permissions and
-- the admin-permission parity DB test calls it directly.
grant execute on function public.admin_role_permits(text) to authenticated, service_role;
revoke execute on function public.admin_role_permits(text) from public, anon;
grant execute on function public.chef_social_proof() to anon, authenticated;
-- Coverage gate (mirrors 20260905181500_is_postcode_covered.sql — the seed
-- re-grants after migrations; an unmirrored grant silently diverges locally)
grant execute on function public.is_postcode_covered(text, uuid) to anon, authenticated;
-- Boundary-safe postcode matcher (mirrors 20261128120000_postcode_boundary_matching.sql)
revoke all on function public.postcode_matches_pattern(text, text) from public, anon, authenticated;
grant execute on function public.postcode_matches_pattern(text, text) to service_role;
-- Policy helpers for bookings/addresses (and so, transitively, payments). Evaluated as the
-- calling role, so authenticated needs EXECUTE or every read of those tables 42501s.
grant execute on function public.user_has_offer_on_booking(uuid) to authenticated;
grant execute on function public.user_serves_address(uuid) to authenticated;
-- 20261012120000 (PR1) / 20261012190000 (PR11): authenticated may check a typed
-- promo code (preview with reason); anon may not.
grant execute on function public.check_promo_code(text, integer, uuid) to authenticated, service_role;
revoke execute on function public.check_promo_code(text, integer, uuid) from anon;
-- 20261012190000 (PR11): customers read their own redemptions only.
revoke all on public.promo_redemptions from anon;
revoke insert, update, delete, truncate on public.promo_redemptions from authenticated;
-- Fix default ACL for any objects created later in this same seed transaction
alter default privileges in schema public revoke execute on functions from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public;
alter default privileges in schema public revoke all on tables from anon, authenticated;

-- ── Fixed IDs (stable across resets) ────────────────────────────────────────
-- providers: approved online + pending KYC
-- customers: two London addresses with real lat/lng

create extension if not exists pgcrypto;

-- ── Catalog: one subcategory + SKU under cleaning (needed for provider_services) ─
insert into public.service_subcategories (id, category_id, slug, name, description, sort_order)
select
  'b1000000-0000-4000-8000-000000000001'::uuid,
  c.id,
  'standard-clean',
  'Standard clean',
  'Regular home clean',
  1
from public.service_categories c
where c.slug = 'cleaning'
on conflict do nothing;

insert into public.service_skus (
  id, subcategory_id, slug, name, description,
  min_price_pence, max_price_pence, duration_mins, is_popular, is_active, sort_order
) values (
  'b2000000-0000-4000-8000-000000000001'::uuid,
  'b1000000-0000-4000-8000-000000000001'::uuid,
  '2bed-flat',
  '2-bed flat clean',
  'Up to 2 bedrooms',
  4500,
  9000,
  120,
  true,
  true,
  1
) on conflict do nothing;

-- ── Auth users (phone OTP; test_otp → 123456) ───────────────────────────────
-- instance_id is the local GoTrue default.
insert into auth.users (
  instance_id, id, aud, role,
  email, encrypted_password,
  email_confirmed_at, phone, phone_confirmed_at,
  raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token,
  is_sso_user, is_anonymous
) values
(
  '00000000-0000-0000-0000-000000000000',
  'a0000000-0000-4000-8000-000000000001',
  'authenticated', 'authenticated',
  'provider.approved@example.com',
  crypt('password-not-used', gen_salt('bf')),
  now(), '447700900001', now(),
  '{"provider":"phone","providers":["phone"]}'::jsonb,
  '{"role":"provider","full_name":"Alex Rivera"}'::jsonb,
  now(), now(),
  '', '', '', '',
  false, false
),
(
  '00000000-0000-0000-0000-000000000000',
  'a0000000-0000-4000-8000-000000000002',
  'authenticated', 'authenticated',
  'provider.pending@example.com',
  crypt('password-not-used', gen_salt('bf')),
  now(), '447700900002', now(),
  '{"provider":"phone","providers":["phone"]}'::jsonb,
  '{"role":"provider","full_name":"Sam Okonkwo"}'::jsonb,
  now(), now(),
  '', '', '', '',
  false, false
),
(
  '00000000-0000-0000-0000-000000000000',
  'a0000000-0000-4000-8000-000000000003',
  'authenticated', 'authenticated',
  'customer.one@example.com',
  crypt('password-not-used', gen_salt('bf')),
  now(), '447700900003', now(),
  '{"provider":"phone","providers":["phone"]}'::jsonb,
  '{"role":"customer","full_name":"Jordan Lee"}'::jsonb,
  now(), now(),
  '', '', '', '',
  false, false
),
(
  '00000000-0000-0000-0000-000000000000',
  'a0000000-0000-4000-8000-000000000004',
  'authenticated', 'authenticated',
  'customer.two@example.com',
  crypt('password-not-used', gen_salt('bf')),
  now(), '447700900004', now(),
  '{"provider":"phone","providers":["phone"]}'::jsonb,
  '{"role":"customer","full_name":"James Kelly"}'::jsonb,
  now(), now(),
  '', '', '', '',
  false, false
),
(
  '00000000-0000-0000-0000-000000000000',
  'a0000000-0000-4000-8000-000000000005',
  'authenticated', 'authenticated',
  'customer.three@example.com',
  crypt('password-not-used', gen_salt('bf')),
  now(), '447700900005', now(),
  '{"provider":"phone","providers":["phone"]}'::jsonb,
  '{"role":"customer","full_name":"Priya Raman"}'::jsonb,
  now(), now(),
  '', '', '', '',
  false, false
),
(
  '00000000-0000-0000-0000-000000000000',
  'a0000000-0000-4000-8000-000000000006',
  'authenticated', 'authenticated',
  'customer.four@example.com',
  crypt('password-not-used', gen_salt('bf')),
  now(), '447700900006', now(),
  '{"provider":"phone","providers":["phone"]}'::jsonb,
  '{"role":"customer","full_name":"Tomasz Wozniak"}'::jsonb,
  now(), now(),
  '', '', '', '',
  false, false
),
(
  '00000000-0000-0000-0000-000000000000',
  'a0000000-0000-4000-8000-000000000007',
  'authenticated', 'authenticated',
  'customer.five@example.com',
  crypt('password-not-used', gen_salt('bf')),
  now(), '447700900007', now(),
  '{"provider":"phone","providers":["phone"]}'::jsonb,
  '{"role":"customer","full_name":"Aisha Bakari"}'::jsonb,
  now(), now(),
  '', '', '', '',
  false, false
),
(
  '00000000-0000-0000-0000-000000000000',
  'a0000000-0000-4000-8000-000000000008',
  'authenticated', 'authenticated',
  'customer.six@example.com',
  crypt('password-not-used', gen_salt('bf')),
  now(), '447700900008', now(),
  '{"provider":"phone","providers":["phone"]}'::jsonb,
  '{"role":"customer","full_name":"Daniel O''Connor"}'::jsonb,
  now(), now(),
  '', '', '', '',
  false, false
),
(
  '00000000-0000-0000-0000-000000000000',
  'a0000000-0000-4000-8000-000000000009',
  'authenticated', 'authenticated',
  'customer.seven@example.com',
  crypt('password-not-used', gen_salt('bf')),
  now(), '447700900009', now(),
  '{"provider":"phone","providers":["phone"]}'::jsonb,
  '{"role":"customer","full_name":"Elena Novak"}'::jsonb,
  now(), now(),
  '', '', '', '',
  false, false
),
(
  '00000000-0000-0000-0000-000000000000',
  'a0000000-0000-4000-8000-00000000000a',
  'authenticated', 'authenticated',
  'customer.eight@example.com',
  crypt('password-not-used', gen_salt('bf')),
  now(), '447700900010', now(),
  '{"provider":"phone","providers":["phone"]}'::jsonb,
  '{"role":"customer","full_name":"Marcus Taylor"}'::jsonb,
  now(), now(),
  '', '', '', '',
  false, false
)
on conflict (id) do nothing;

insert into auth.identities (
  id, user_id, identity_data, provider, provider_id,
  last_sign_in_at, created_at, updated_at
)
select
  u.id,
  u.id,
  jsonb_build_object('sub', u.id::text, 'phone', u.phone),
  'phone',
  u.phone,
  now(), now(), now()
from auth.users u
where u.id in (
  'a0000000-0000-4000-8000-000000000001',
  'a0000000-0000-4000-8000-000000000002',
  'a0000000-0000-4000-8000-000000000003',
  'a0000000-0000-4000-8000-000000000004',
  'a0000000-0000-4000-8000-000000000005',
  'a0000000-0000-4000-8000-000000000006',
  'a0000000-0000-4000-8000-000000000007',
  'a0000000-0000-4000-8000-000000000008',
  'a0000000-0000-4000-8000-000000000009',
  'a0000000-0000-4000-8000-00000000000a'
)
on conflict do nothing;

-- ── Provider profile flags (trigger already inserted the rows) ──────────────
-- Seed runs as postgres with no JWT; guard_profile_protected_columns would block
-- kyc_status / registration_completed. Flip the trigger off for these trusted writes.
alter table public.profiles disable trigger trg_guard_profile_protected_columns;

update public.profiles set
  kyc_status = 'approved',
  is_online = true,
  registration_completed = true,
  rating_avg = 4.80,
  rating_count = 3,
  acceptance_rate = 0.92,
  travel_radius_miles = 12,
  bio = 'Reliable cleaner across North London.',
  stripe_account_id = 'acct_local_demo_approved',
  -- Admin-authored in production (only admin_set_provider_vetting writes these).
  -- Seeded here to match the DBS document below, so the customer "DBS checked"
  -- badge has something real to render against locally.
  --
  -- Deliberately RECENT, not 30 days old. The retention cron purges scans whose
  -- decision is older than RETENTION_DAYS (30), so a fixture decided exactly 30
  -- days ago is already eligible: the first local run of
  -- /api/cron/purge-dbs-scans deleted this provider's certificate, leaving a
  -- storage_path of null that the approval guard then (correctly) refuses. To
  -- exercise the cron, age a row yourself rather than relying on the fixture.
  kyc_decided_at = now() - interval '2 days',
  dbs_verified_until = ((current_date - 30) + interval '12 months')::date
where id = 'a0000000-0000-4000-8000-000000000001';

update public.profiles set
  kyc_status = 'pending',
  is_online = false,
  registration_completed = false,
  bio = 'Awaiting KYC approval.'
where id = 'a0000000-0000-4000-8000-000000000002';

update public.profiles set
  registration_completed = true,
  avatar_url = case id
    when 'a0000000-0000-4000-8000-000000000003' then '/images/people/avatar-01.webp'
    when 'a0000000-0000-4000-8000-000000000004' then '/images/people/avatar-02.webp'
    when 'a0000000-0000-4000-8000-000000000005' then '/images/people/avatar-03.webp'
    when 'a0000000-0000-4000-8000-000000000006' then '/images/people/avatar-04.webp'
    when 'a0000000-0000-4000-8000-000000000007' then '/images/people/avatar-05.webp'
    when 'a0000000-0000-4000-8000-000000000008' then '/images/people/avatar-06.webp'
    when 'a0000000-0000-4000-8000-000000000009' then '/images/people/avatar-07.webp'
    when 'a0000000-0000-4000-8000-00000000000a' then '/images/people/avatar-08.webp'
  end
where id in (
  'a0000000-0000-4000-8000-000000000003',
  'a0000000-0000-4000-8000-000000000004',
  'a0000000-0000-4000-8000-000000000005',
  'a0000000-0000-4000-8000-000000000006',
  'a0000000-0000-4000-8000-000000000007',
  'a0000000-0000-4000-8000-000000000008',
  'a0000000-0000-4000-8000-000000000009',
  'a0000000-0000-4000-8000-00000000000a'
);

alter table public.profiles enable trigger trg_guard_profile_protected_columns;

-- ── Provider documents (approved provider has ID + selfie + DBS on file) ────
-- The DBS row is not optional decoration: since 20260922104500 the approval RPC
-- raises dbs_missing_or_expired without an unexpired one, so every local "approve"
-- would fail. issued_on is relative to the reset date so the fixture never ages out.
insert into public.provider_documents (
  id, provider_id, doc_type, storage_path, issued_on, dbs_level
) values
  ('e1000000-0000-4000-8000-000000000001'::uuid, 'a0000000-0000-4000-8000-000000000001'::uuid, 'id', 'seeds/provider-1-id.jpg', null, null),
  ('e1000000-0000-4000-8000-000000000002'::uuid, 'a0000000-0000-4000-8000-000000000001'::uuid, 'selfie', 'seeds/provider-1-selfie.jpg', null, null),
  ('e1000000-0000-4000-8000-000000000003'::uuid, 'a0000000-0000-4000-8000-000000000001'::uuid, 'dbs', 'seeds/provider-1-dbs.pdf', current_date - 30, 'enhanced')
on conflict (id) do nothing;

-- ── Addresses (real London lat/lng) ─────────────────────────────────────────
insert into public.addresses (id, profile_id, label, line1, city, postcode, lat, lng, is_default) values
(
  'c1000000-0000-4000-8000-000000000001',
  'a0000000-0000-4000-8000-000000000003',
  'Home',
  '14 Upper Street',
  'London',
  'N1 0PQ',
  51.5380,
  -0.1025,
  true
),
(
  'c1000000-0000-4000-8000-000000000002',
  'a0000000-0000-4000-8000-000000000004',
  'Home',
  '22 Brixton Road',
  'London',
  'SW9 6DE',
  51.4635,
  -0.1122,
  true
),
(
  'c1000000-0000-4000-8000-000000000003',
  'a0000000-0000-4000-8000-000000000005',
  'Home',
  '45 Broad Street',
  'Reading',
  'RG1 2AP',
  51.4543,
  -0.9781,
  true
),
(
  'c1000000-0000-4000-8000-000000000004',
  'a0000000-0000-4000-8000-000000000006',
  'Home',
  '8 High Street',
  'Kingston',
  'KT1 1EY',
  51.4123,
  -0.3007,
  true
),
(
  'c1000000-0000-4000-8000-000000000005',
  'a0000000-0000-4000-8000-000000000007',
  'Home',
  '12 Western Road',
  'Brighton',
  'BN1 2AE',
  50.8242,
  -0.1512,
  true
),
(
  'c1000000-0000-4000-8000-000000000006',
  'a0000000-0000-4000-8000-000000000008',
  'Home',
  '31 High Street',
  'Watford',
  'WD17 2DJ',
  51.6565,
  -0.3903,
  true
),
(
  'c1000000-0000-4000-8000-000000000007',
  'a0000000-0000-4000-8000-000000000009',
  'Home',
  '5 George Street',
  'Richmond',
  'TW9 1JY',
  51.4613,
  -0.3037,
  true
),
(
  'c1000000-0000-4000-8000-000000000008',
  'a0000000-0000-4000-8000-00000000000a',
  'Home',
  '19 High Street',
  'Bromley',
  'BR1 1LF',
  51.4039,
  0.0154,
  true
),
(
  'c1000000-0000-4000-8000-000000000009',
  'a0000000-0000-4000-8000-000000000003',
  'Portsmouth',
  '10 Commercial Road',
  'Portsmouth',
  'PO1 2AB',
  50.7989,
  -1.0912,
  false
),
(
  'c1000000-0000-4000-8000-00000000000a',
  'a0000000-0000-4000-8000-000000000004',
  'Winchester',
  '15 High Street',
  'Winchester',
  'SO23 9BE',
  51.0632,
  -1.3080,
  false
),
(
  'c1000000-0000-4000-8000-00000000000b',
  'a0000000-0000-4000-8000-000000000005',
  'Fareham',
  '28 West Street',
  'Fareham',
  'PO16 7EB',
  50.8548,
  -1.1786,
  false
)
on conflict do nothing;

-- ── Provider services + areas + schedule ────────────────────────────────────
insert into public.provider_services (
  id, provider_id, category_id, sku_id, title, price_pence, duration_mins, is_active
)
select
  'd1000000-0000-4000-8000-000000000001'::uuid,
  'a0000000-0000-4000-8000-000000000001'::uuid,
  c.id,
  'b2000000-0000-4000-8000-000000000001'::uuid,
  '2-bed flat clean',
  1, -- overwritten by trg_provider_service_price from SKU
  120,
  true
from public.service_categories c
where c.slug = 'cleaning'
union all
select
  'd1000000-0000-4000-8000-000000000002'::uuid,
  'a0000000-0000-4000-8000-000000000001'::uuid,
  c.id,
  null,
  'Washing Machine Repair',
  5500,
  90,
  true
from public.service_categories c
where c.slug = 'appliance-repair'
union all
select
  'd1000000-0000-4000-8000-000000000004'::uuid,
  'a0000000-0000-4000-8000-000000000001'::uuid,
  c.id,
  null,
  'Bathroom Waterproofing & Tiling',
  12000,
  180,
  true
from public.service_categories c
where c.slug = 'painting'
union all
select
  'd1000000-0000-4000-8000-000000000005'::uuid,
  'a0000000-0000-4000-8000-000000000001'::uuid,
  c.id,
  null,
  'Emergency Pipe Leak Repair',
  7500,
  60,
  true
from public.service_categories c
where c.slug = 'plumbing'
union all
select
  'd1000000-0000-4000-8000-000000000006'::uuid,
  'a0000000-0000-4000-8000-000000000001'::uuid,
  c.id,
  null,
  'Garden Maintenance & Lawn Care',
  4500,
  120,
  true
from public.service_categories c
where c.slug = 'gardening'
union all
select
  'd1000000-0000-4000-8000-000000000007'::uuid,
  'a0000000-0000-4000-8000-000000000001'::uuid,
  c.id,
  null,
  'Emergency Lockout & Rekeying',
  8500,
  60,
  true
from public.service_categories c
where c.slug = 'locksmith'
on conflict do nothing;

insert into public.provider_service_areas (provider_id, category_id, postcode_pattern)
select
  'a0000000-0000-4000-8000-000000000001'::uuid,
  c.id,
  p.pattern
from public.service_categories c
cross join (values ('N1'), ('PO1'), ('PO14')) as p(pattern)
where c.slug = 'cleaning'
on conflict do nothing;

insert into public.provider_service_areas (provider_id, category_id, postcode_pattern)
select
  'a0000000-0000-4000-8000-000000000002'::uuid,
  c.id,
  'SW9'
from public.service_categories c
where c.slug = 'cleaning'
on conflict do nothing;

-- Mon–Fri 09:00–17:00 for approved provider (weekday 1=Mon … 5=Fri; 0=Sun in schema)
insert into public.availability_slots (provider_id, weekday, start_time, end_time)
select 'a0000000-0000-4000-8000-000000000001'::uuid, d, '09:00'::time, '17:00'::time
from generate_series(1, 5) as d
on conflict do nothing;

insert into public.time_off (provider_id, start_date, end_date) values
(
  'a0000000-0000-4000-8000-000000000001',
  (current_date + 21),
  (current_date + 23)
)
on conflict do nothing;

-- ── Bookings across statuses ────────────────────────────────────────────────
-- Helpers: price 4500 + vat 900 = total 5400
insert into public.bookings (
  id, short_code, customer_id, provider_id, category_id, provider_service_id,
  service_sku_id, address_id, scheduled_at, status,
  price_pence, vat_pence, total_pence, payment_method,
  matched_at, started_at, completed_at, cancelled_at
)
select
  b.id, b.short_code, b.customer_id, b.provider_id, c.id,
  'd1000000-0000-4000-8000-000000000001'::uuid,
  'b2000000-0000-4000-8000-000000000001'::uuid,
  b.address_id, b.scheduled_at, b.status::public.booking_status,
  4500, 900, 5400, b.payment_method::public.payment_method,
  b.matched_at, b.started_at, b.completed_at, b.cancelled_at
from public.service_categories c
cross join (values
  (
    'e1000000-0000-4000-8000-000000000001'::uuid, 'ASSIGN01',
    'a0000000-0000-4000-8000-000000000003'::uuid,
    'a0000000-0000-4000-8000-000000000001'::uuid,
    'c1000000-0000-4000-8000-000000000001'::uuid,
    now() + interval '2 days', 'assigned', 'card',
    now() - interval '1 hour', null::timestamptz, null::timestamptz, null::timestamptz
  ),
  (
    'e1000000-0000-4000-8000-000000000002'::uuid, 'ONWAY001',
    'a0000000-0000-4000-8000-000000000004'::uuid,
    'a0000000-0000-4000-8000-000000000001'::uuid,
    'c1000000-0000-4000-8000-000000000002'::uuid,
    now() + interval '3 hours', 'on_the_way', 'card',
    now() - interval '2 hours', null, null, null
  ),
  (
    'e1000000-0000-4000-8000-000000000003'::uuid, 'INPROG01',
    'a0000000-0000-4000-8000-000000000003'::uuid,
    'a0000000-0000-4000-8000-000000000001'::uuid,
    'c1000000-0000-4000-8000-000000000001'::uuid,
    now() - interval '30 minutes', 'in_progress', 'cash',
    now() - interval '2 hours', now() - interval '20 minutes', null, null
  ),
  (
    'e1000000-0000-4000-8000-000000000004'::uuid, 'DONE0001',
    'a0000000-0000-4000-8000-000000000003'::uuid,
    'a0000000-0000-4000-8000-000000000001'::uuid,
    'c1000000-0000-4000-8000-000000000001'::uuid,
    now() - interval '10 days', 'completed', 'card',
    now() - interval '10 days', now() - interval '10 days', now() - interval '10 days' + interval '2 hours', null
  ),
  (
    'e1000000-0000-4000-8000-000000000005'::uuid, 'DONE0002',
    'a0000000-0000-4000-8000-000000000004'::uuid,
    'a0000000-0000-4000-8000-000000000001'::uuid,
    'c1000000-0000-4000-8000-000000000002'::uuid,
    now() - interval '7 days', 'completed', 'card',
    now() - interval '7 days', now() - interval '7 days', now() - interval '7 days' + interval '2 hours', null
  ),
  (
    'e1000000-0000-4000-8000-000000000006'::uuid, 'DONE0003',
    'a0000000-0000-4000-8000-000000000005'::uuid,
    'a0000000-0000-4000-8000-000000000001'::uuid,
    'c1000000-0000-4000-8000-000000000003'::uuid,
    now() - interval '5 days', 'completed', 'cash',
    now() - interval '5 days', now() - interval '5 days', now() - interval '5 days' + interval '2 hours', null
  ),
  (
    'e1000000-0000-4000-8000-000000000009'::uuid, 'DONE0004',
    'a0000000-0000-4000-8000-000000000006'::uuid,
    'a0000000-0000-4000-8000-000000000001'::uuid,
    'c1000000-0000-4000-8000-000000000004'::uuid,
    now() - interval '4 days', 'completed', 'card',
    now() - interval '4 days', now() - interval '4 days', now() - interval '4 days' + interval '2 hours', null
  ),
  (
    'e1000000-0000-4000-8000-00000000000a'::uuid, 'DONE0005',
    'a0000000-0000-4000-8000-000000000007'::uuid,
    'a0000000-0000-4000-8000-000000000001'::uuid,
    'c1000000-0000-4000-8000-000000000005'::uuid,
    now() - interval '3 days', 'completed', 'card',
    now() - interval '3 days', now() - interval '3 days', now() - interval '3 days' + interval '2 hours', null
  ),
  (
    'e1000000-0000-4000-8000-00000000000b'::uuid, 'DONE0006',
    'a0000000-0000-4000-8000-000000000008'::uuid,
    'a0000000-0000-4000-8000-000000000001'::uuid,
    'c1000000-0000-4000-8000-000000000006'::uuid,
    now() - interval '2 days', 'completed', 'card',
    now() - interval '2 days', now() - interval '2 days', now() - interval '2 days' + interval '2 hours', null
  ),
  (
    'e1000000-0000-4000-8000-00000000000c'::uuid, 'DONE0007',
    'a0000000-0000-4000-8000-000000000009'::uuid,
    'a0000000-0000-4000-8000-000000000001'::uuid,
    'c1000000-0000-4000-8000-000000000007'::uuid,
    now() - interval '1 day', 'completed', 'card',
    now() - interval '1 day', now() - interval '1 day', now() - interval '1 day' + interval '2 hours', null
  ),
  (
    'e1000000-0000-4000-8000-00000000000d'::uuid, 'DONE0008',
    'a0000000-0000-4000-8000-00000000000a'::uuid,
    'a0000000-0000-4000-8000-000000000001'::uuid,
    'c1000000-0000-4000-8000-000000000008'::uuid,
    now() - interval '12 hours', 'completed', 'card',
    now() - interval '12 hours', now() - interval '12 hours', now() - interval '12 hours' + interval '2 hours', null
  ),
  (
    'e1000000-0000-4000-8000-000000000007'::uuid, 'CANCEL01',
    'a0000000-0000-4000-8000-000000000004'::uuid,
    'a0000000-0000-4000-8000-000000000001'::uuid,
    'c1000000-0000-4000-8000-000000000002'::uuid,
    now() - interval '1 day', 'cancelled', 'card',
    now() - interval '2 days', null, null, now() - interval '1 day'
  ),
  -- pending_match booking that backs the live offer
  (
    'e1000000-0000-4000-8000-000000000008'::uuid, 'OFFER001',
    'a0000000-0000-4000-8000-000000000003'::uuid,
    null::uuid,
    'c1000000-0000-4000-8000-000000000001'::uuid,
    now() + interval '1 day', 'pending_match', 'card',
    null, null, null, null
  )
) as b(
  id, short_code, customer_id, provider_id, address_id,
  scheduled_at, status, payment_method,
  matched_at, started_at, completed_at, cancelled_at
)
where c.slug = 'cleaning'
on conflict (id) do nothing;

-- Live offer for approved provider (future responds_by)
insert into public.booking_offers (
  id, booking_id, provider_id, status, rank, offered_at, responds_by
) values (
  'f1000000-0000-4000-8000-000000000001',
  'e1000000-0000-4000-8000-000000000008',
  'a0000000-0000-4000-8000-000000000001',
  'pending',
  1,
  now(),
  now() + interval '15 minutes'
)
on conflict do nothing;

-- Payments for completed + in-progress cash job
insert into public.payments (id, booking_id, method, amount_pence, vat_pence, status, cash_collected_at) values
(
  'f2000000-0000-4000-8000-000000000001',
  'e1000000-0000-4000-8000-000000000004',
  'card', 5400, 900, 'succeeded', null
),
(
  'f2000000-0000-4000-8000-000000000002',
  'e1000000-0000-4000-8000-000000000005',
  'card', 5400, 900, 'succeeded', null
),
(
  'f2000000-0000-4000-8000-000000000003',
  'e1000000-0000-4000-8000-000000000006',
  'cash', 5400, 900, 'succeeded', now() - interval '3 days'
),
(
  'f2000000-0000-4000-8000-000000000004',
  'e1000000-0000-4000-8000-000000000003',
  'cash', 5400, 900, 'pending', null
)
on conflict do nothing;

insert into public.payouts (
  id, provider_id, amount_pence, period_start, period_end, status, stripe_transfer_id
) values
(
  'f3000000-0000-4000-8000-000000000001',
  'a0000000-0000-4000-8000-000000000001',
  7200,
  (current_date - 14),
  (current_date - 7),
  'paid',
  'tr_local_demo_1'
),
(
  'f3000000-0000-4000-8000-000000000002',
  'a0000000-0000-4000-8000-000000000001',
  3600,
  (current_date - 7),
  current_date,
  'pending',
  null
)
on conflict do nothing;

-- Reviews on completed jobs (triggers recompute rating_avg)
insert into public.reviews (
  id, booking_id, author_id, target_id, direction, rating, comment
) values
(
  'f4000000-0000-4000-8000-000000000001',
  'e1000000-0000-4000-8000-000000000004',
  'a0000000-0000-4000-8000-000000000003',
  'a0000000-0000-4000-8000-000000000001',
  'customer_to_provider',
  5,
  'The cleaning service was outstanding. Professional, punctual, and they left my flat spotless.'
),
(
  'f4000000-0000-4000-8000-000000000002',
  'e1000000-0000-4000-8000-000000000005',
  'a0000000-0000-4000-8000-000000000004',
  'a0000000-0000-4000-8000-000000000001',
  'customer_to_provider',
  5,
  'Had my washing machine repaired within 2 hours of booking. Fair price too.'
),
(
  'f4000000-0000-4000-8000-000000000003',
  'e1000000-0000-4000-8000-000000000006',
  'a0000000-0000-4000-8000-000000000005',
  'a0000000-0000-4000-8000-000000000001',
  'customer_to_provider',
  4,
  'Great service for AC installation. Slight delay but they communicated well.'
),
(
  'f4000000-0000-4000-8000-000000000004',
  'e1000000-0000-4000-8000-000000000009',
  'a0000000-0000-4000-8000-000000000006',
  'a0000000-0000-4000-8000-000000000001',
  'customer_to_provider',
  5,
  'Gardener turned our overgrown mess into a proper lawn in one visit. Booked a repeat on the spot.'
),
(
  'f4000000-0000-4000-8000-000000000005',
  'e1000000-0000-4000-8000-00000000000a',
  'a0000000-0000-4000-8000-000000000007',
  'a0000000-0000-4000-8000-000000000001',
  'customer_to_provider',
  4,
  'Locksmith arrived within the hour after we were locked out. Clear pricing, no drama.'
),
(
  'f4000000-0000-4000-8000-000000000006',
  'e1000000-0000-4000-8000-00000000000b',
  'a0000000-0000-4000-8000-000000000008',
  'a0000000-0000-4000-8000-000000000001',
  'customer_to_provider',
  5,
  'Two rooms painted over a weekend, edges crisp and everything covered up properly.'
),
(
  'f4000000-0000-4000-8000-000000000007',
  'e1000000-0000-4000-8000-00000000000c',
  'a0000000-0000-4000-8000-000000000009',
  'a0000000-0000-4000-8000-000000000001',
  'customer_to_provider',
  5,
  'Plumber sorted out our leaking radiator quickly and explained everything clearly. Spotless clean-up.'
),
(
  'f4000000-0000-4000-8000-000000000008',
  'e1000000-0000-4000-8000-00000000000d',
  'a0000000-0000-4000-8000-00000000000a',
  'a0000000-0000-4000-8000-000000000001',
  'customer_to_provider',
  5,
  'Carpentry work on our alcove shelving was top tier. On time, polite, and finished ahead of schedule.'
)
on conflict do nothing;

commit;

-- uk-benchmark-prices (mirrors 202608140002; keep in sync via scratchpad generator)
update public.service_skus s
set min_price_pence = v.min_p,
    max_price_pence = v.max_p
from (values
  ('regular-house-cleaning',       3000, 12000), -- hourly £15-£30 x 2-4h visit
  ('deep-cleaning',                9500, 55000),
  ('end-of-tenancy-cleaning',      10000, 35000),
  ('move-in-move-out-cleaning',    10000, 40000),
  ('spring-cleaning',              15000, 55000),
  ('deep-kitchen-cleaning',        7000, 15000),
  ('oven-cleaning',                3000, 13000),
  ('extractor-hood-cleaning',      3000, 10000),
  ('fridge-cleaning',              1000, 3500),
  ('bathroom-deep-clean',          5000, 10000),
  ('limescale-removal',            4000, 12000),
  ('tile-grout-cleaning',          5000, 15000), -- fixed-job minimum alternative in source
  ('carpet-cleaning',              2000, 10000), -- per room
  ('rug-cleaning',                 2500, 10000),
  ('sofa-cleaning',                5000, 15000),
  ('mattress-cleaning',            1800, 6500),
  ('curtain-cleaning',             1500, 6000),
  ('internal-windows',             2000, 6000),
  ('external-windows',             2000, 6000),
  ('conservatory-cleaning',        5000, 20000),
  ('gutter-cleaning',              7500, 20000),
  ('tap-repair',                   5000, 12000),
  ('pipe-leak-repair',             10000, 25000),
  ('toilet-repair',                6000, 18000),
  ('shower-repair',                8000, 25000),
  ('sink-repair',                  6000, 18000),
  ('tap-installation',             8000, 15000),
  ('toilet-installation',          15000, 35000),
  ('basin-installation',           15000, 40000),
  ('shower-installation',          30000, 80000),
  ('dishwasher-installation',      5000, 12000),
  ('washing-machine-installation', 5000, 12000),
  ('burst-pipe',                   20000, 60000),
  ('blocked-drain',                6000, 25000),
  ('overflow',                     6000, 18000),
  ('water-leak',                   10000, 30000),
  ('socket-repair',                6000, 12000),
  ('light-repair',                 6000, 15000),
  ('circuit-fault',                10000, 35000),
  ('fuse-box-repair',              15000, 50000),
  ('light-fitting-installation',   7000, 15000),
  ('ceiling-fan-installation',     10000, 30000),
  ('smart-doorbell-installation',  8000, 20000),
  ('cctv-installation',            40000, 150000),
  ('ev-charger-installation',      80000, 150000),
  ('additional-sockets',           12000, 25000),
  ('electrical-inspection',        15000, 30000),
  ('pat-testing',                  4000, 10000), -- J: £40-£60 min charge to ~30 items at £1-£3
  ('smoke-alarm-installation',     8000, 18000),
  ('ikea-furniture-assembly',      4000, 12000),
  ('wardrobe-assembly',            8000, 25000),
  ('bed-assembly',                 5000, 15000),
  ('office-furniture-assembly',    5000, 25000),
  ('tv-mounting',                  5000, 12000),
  ('shelf-installation',           4000, 8000),
  ('mirror-hanging',               3000, 8000),
  ('curtain-pole-installation',    4000, 9000),
  ('door-handle-repair',           4000, 10000),
  ('lock-replacement',             6000, 13000), -- standard internal lock (handyman scope)
  ('minor-repairs',                6000, 20000), -- hourly £30-£50 x 2-4h
  ('picture-hanging',              3000, 6000),
  ('room-painting',                25000, 100000),
  ('whole-house-painting',         200000, 750000),
  ('wallpaper-installation',       30000, 52500), -- per room labour
  ('wallpaper-removal',            25000, 35000), -- per room
  ('exterior-house-painting',      110000, 250000),
  ('fence-painting',               15000, 60000),
  ('deck-painting',                20000, 80000),
  ('garage-painting',              40000, 150000),
  ('custom-shelves',               15000, 40000), -- per bay
  ('wardrobes',                    120000, 950000), -- quote-led
  ('cabinets',                     70000, 450000), -- quote-led
  ('door-hanging',                 12000, 25000),
  ('door-repair',                  6000, 25000),
  ('lock-installation',            6000, 18000), -- labour plus lock
  ('laminate-flooring',            50000, 200000), -- fixed-project alternative in source
  ('hardwood-flooring',            70000, 160000), -- J: £35-£80/m2 labour x ~20m2 room
  ('skirting-boards',              12000, 48000), -- J: £8-£32/m x ~15m room
  ('grass-cutting',                2000, 5000),
  ('hedge-trimming',               4000, 15000),
  ('weed-removal',                 7500, 25000), -- fixed-job alternative in source
  ('garden-clearance',             12500, 60000),
  ('turf-installation',            52000, 100000), -- J: £13-£25/m2 x ~40m2 lawn
  ('patio-installation',           160000, 300000), -- J: £80-£150/m2 x ~20m2 patio
  ('decking',                      120000, 375000), -- J: £80-£250/m2 x ~15m2 deck
  ('fencing',                      50000, 150000), -- J: £50-£150/m x ~10m run
  ('tree-pruning',                 10000, 50000),
  ('tree-removal',                 30000, 200000),
  ('stump-grinding',               10000, 40000),
  ('rat-treatment',                12000, 30000),
  ('mouse-treatment',              12000, 30000),
  ('wasp-nest-removal',            7500, 15000),
  ('ant-treatment',                9000, 20000),
  ('cockroach-treatment',          10000, 45000),
  ('bed-bug-treatment',            10000, 150000), -- chemical to heat treatment span
  ('flea-treatment',               8000, 28000),
  ('bird-proofing',                10000, 50000),
  ('washing-machine-repair',       7000, 40000),
  ('dishwasher-repair',            11500, 30000),
  ('tumble-dryer-repair',          5000, 40000),
  ('oven-repair',                  5000, 30000),
  ('fridge-freezer-repair',        6000, 40000),
  ('microwave-repair',             6000, 20000),
  ('washing-machine-install',      2500, 12000),
  ('dishwasher-install',           2500, 12000),
  ('electric-cooker-install',      8500, 18000), -- rounded from £84-£179
  ('integrated-appliances',        12000, 25000), -- rounded from £119-£250
  ('boiler-repair',                12000, 75000),
  ('boiler-installation',          120000, 550000), -- supply and fit
  ('boiler-service',               8000, 12000),
  ('radiator-installation',        15000, 35000),
  ('radiator-bleeding',            8000, 15000),
  ('thermostat-installation',      10000, 30000),
  ('gas-safety-certificate',       6000, 9000),
  ('gas-leak-inspection',          10000, 30000),
  ('cooker-installation',          15000, 25000),
  ('ac-split-install',             100000, 250000), -- single-room split baseline
  ('ac-multi-install',             250000, 500000), -- J: multi-room extrapolation, quote-led
  ('ac-ducted-install',            400000, 1000000), -- J: highest tier per research, quote-led
  ('ac-repair',                    10000, 50000),
  ('ac-service',                   10000, 25000),
  ('ac-gas-recharge',              6000, 12000),
  ('roof-leak-repair',             15000, 100000), -- J: within roof-repair £150-£1500 band
  ('tile-replacement',             15000, 50000), -- J: within roof-repair band
  ('flashing-repair',              20000, 80000), -- J: within roof-repair band
  ('repointing',                   30000, 120000), -- J: within roof-repair band
  ('full-roof-replacement',        700000, 1900000),
  ('flat-roof',                    280000, 750000),
  ('chimney-repair',               20000, 150000),
  ('gutter-replacement',           65000, 150000),
  ('emergency-lockout',            9000, 25000),
  ('cylinder-change',              9000, 17500), -- lock replacement benchmark
  ('mortice-lock-change',          10000, 20000), -- J: mortice labour above cylinder swap
  ('smart-lock-install',           15000, 40000), -- J: within security-upgrade band plus device
  ('door-alignment',               8000, 20000), -- J: within locksmith door-repair £80-£300
  ('door-frame-repair',            10000, 30000), -- J: within locksmith door-repair band
  ('door-reinforcement',           15000, 40000), -- J: within security-upgrade £150-£600
  ('security-assessment',          5000, 15000), -- J: survey visit, often credited to works
  ('window-locks',                 8000, 25000), -- J: within security-upgrade band
  ('local-move',                   40000, 110000),
  ('long-distance-move',           80000, 300000),
  ('packing-service',              20000, 40000),
  ('unpacking-service',            15000, 40000),
  ('single-item',                  8000, 30000),
  ('student-move',                 15000, 50000),
  ('furniture-transport',          10000, 40000)  -- J: man-and-van scope between single item and student move
) as v(slug, min_p, max_p)
where s.slug = v.slug;

-- Category cards show a price span; roll it up from the freshly priced SKUs.
update public.service_categories c
set min_price_pence = agg.min_p,
    max_price_pence = agg.max_p
from (
  select sub.category_id, min(k.min_price_pence) as min_p, max(k.max_price_pence) as max_p
  from public.service_skus k
  join public.service_subcategories sub on sub.id = k.subcategory_id
  where k.is_active
  group by sub.category_id
) agg
where agg.category_id = c.id;

-- Mirrors 202608140003: seed's provider_services rows were inserted above with
-- pre-benchmark literals; re-derive their stored price from the repriced SKUs.
update public.provider_services ps
set price_pence = s.min_price_pence
from public.service_skus s
where ps.sku_id = s.id
  and s.is_active
  and ps.price_pence <> s.min_price_pence;
