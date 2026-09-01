-- Issue #98: the `authenticated` half of the profiles PII fix (#94 did anon).
--
-- `read provider public fields` is qual (role='provider') with no column
-- restriction, and RLS filters rows, never columns — so any signed-in user
-- could read every provider's email, phone and stripe_account_id.
--
-- Honest scope (from the issue): phone stays — customers legitimately read
-- their assigned provider's phone (messages, booking detail). stripe_account_id
-- stays — it is an acct_... identifier a provider reads on their own settings
-- page, not a credential. The column that goes is EMAIL.
--
-- Flows that need email now read via service_role behind a session check:
-- customer account page, provider register prefill, both GDPR export routes.
-- Everything else uses OWN_PROFILE_COLUMNS (packages/db/src/profile-columns.ts)
-- because select('*') fails outright on a column-granted table — which is also
-- the regression guard: a new * read breaks loudly in CI, not silently in prod.
--
-- No RLS policy sub-selects profiles as the calling role (all helpers are
-- SECURITY DEFINER), verified against pg_policies before writing this.

revoke select on public.profiles from authenticated;
grant select (
  id, role, full_name, phone, avatar_url, kyc_status,
  rating_avg, rating_count, acceptance_rate, is_online, last_seen_at,
  created_at, stripe_account_id, business_name, years_experience, bio,
  travel_radius_miles, registration_completed, is_blocked, bg_consent,
  notification_prefs
) on public.profiles to authenticated;

-- The column-scoped UPDATE grant from #94 is unaffected (grants are additive
-- per privilege type), but re-assert it so this file states the full contract:
revoke update on public.profiles from authenticated;
grant update (full_name, phone, avatar_url, bio, notification_prefs)
  on public.profiles to authenticated;

-- Verification:
--   set local role authenticated;
--   select email from public.profiles limit 1;   -- expect: permission denied
--   select full_name, phone from public.profiles limit 1;  -- expect: ok
