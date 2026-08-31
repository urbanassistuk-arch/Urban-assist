-- Restrict anon to the provider columns the public pages actually read.
--
-- The policy `read provider public fields` on public.profiles is
--   qual: (role = 'provider')
-- with no column restriction. RLS filters ROWS, never COLUMNS, so despite the
-- name it exposes every column of every provider row to `anon` — which is
-- anyone holding the publishable key, and that key ships in the browser bundle.
--
-- Verified as `anon` before this migration (set local role anon; select ...):
--   rows=3 | non-null: email=2 phone=3 stripe_account_id=2
--                      nino=0 utr_number=0 bank_sort_code=0 bank_account_number=0
-- So provider full_name, email, phone and stripe_account_id were readable today.
-- nino / utr_number / bank_sort_code / bank_account_number / date_of_birth read
-- as empty only because that data currently lives in provider_sensitive_details;
-- the grant was already in place, so the first write to those columns would have
-- published them. This closes the column grant, not just the current contents.
--
-- Column-level grants are the only lever here. This is the same shape as week-1
-- audit #71, one role further out.
--
-- Scope of the allow-list — every anon-reachable read of profiles in the app:
--   apps/customer/app/(dashboard)/providers/[id]/page.tsx:15
--     select id, full_name, avatar_url, rating_avg, rating_count, kyc_status,
--            acceptance_rate  ... .eq('role','provider')
--   apps/customer/app/(dashboard)/providers/[id]/page.tsx:40
--     author:profiles!reviews_author_id_fkey(full_name)   -- review authors
--   apps/customer/lib/homepage-data.ts:242  (createAnonServer)
--     select id, full_name, avatar_url, rating_avg, rating_count
--            ... .eq('role','provider').eq('kyc_status','approved').gt('rating_count',0)
-- PostgREST needs SELECT on any column used in a filter, so `role`,
-- `kyc_status` and `rating_count` are in the list even where only filtered on.
--
-- The admin app runs on service_role and is unaffected. Every other customer-app
-- read of profiles sits behind PROTECTED_PREFIXES in apps/customer/middleware.ts
-- (/account, /book, /bookings, /messages, /reviews, /referrals) and so runs as
-- `authenticated`, which this migration does not touch.

revoke select on public.profiles from anon;

grant select (
  id,
  role,
  full_name,
  avatar_url,
  rating_avg,
  rating_count,
  kyc_status,
  acceptance_rate
) on public.profiles to anon;

-- NOT granted to anon, deliberately: email, phone, stripe_account_id,
-- date_of_birth, nino, utr_number, business_name, bio, bank_account_holder_name,
-- bank_sort_code, bank_account_number, travel_radius_miles, last_seen_at,
-- is_online, created_at, registration_completed, is_blocked, bg_consent,
-- notification_prefs.
-- Adding a public page that needs one of these means adding it here in the same
-- commit — a missing column surfaces as a PostgREST 42501 on a public page, not
-- as a caught error.

-- Verification (run as anon; the first must succeed, the second must fail):
--   set local role anon;
--   select id, full_name, rating_avg from public.profiles where role='provider';
--   select email, phone from public.profiles;   -- expect: permission denied
--   reset role;

-- STILL OPEN after this migration: `authenticated` retains SELECT on every
-- column, so any signed-in user can read the same provider fields including the
-- financial ones. Closing that needs an app change first — the account page uses
-- select('*') on profiles (apps/customer/app/(dashboard)/account/page.tsx:17 and
-- account-client.tsx:155), and column grants are per-role, not per-policy, so
-- revoking a column from `authenticated` breaks a user reading their OWN row
-- until those two call sites name their columns explicitly.
