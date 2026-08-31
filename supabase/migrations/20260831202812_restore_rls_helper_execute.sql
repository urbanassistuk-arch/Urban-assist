-- 20260831123324 revoked EXECUTE from `authenticated` on every helper in its explicit
-- list, including two that RLS policy expressions call. Policy expressions are evaluated
-- as the CALLING role, so revoking them turns every authenticated read of the tables that
-- use them into "permission denied for function":
--
--   bookings  "booking offered provider read"   -> user_has_offer_on_booking(uuid)
--   addresses "addresses booking provider read" -> user_serves_address(uuid)
--
-- And transitively anything whose policy sub-selects those tables — that is how it was
-- caught: `payments provider read` is EXISTS(select 1 from bookings ...), so a provider
-- reading their own payment row got nothing back (packages/db/src/rls.db.test.ts).
--
-- Both are SECURITY DEFINER and were already revoked from public + anon by
-- 202608050002_fix_offer_policy_recursion; authenticated-only is the intended state and
-- is what the live project still has. This restores it in the migration path.
--
-- The complete set of functions any policy calls is exactly six — the four keepers in
-- 20260831123324 plus these two:
--   select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--   join pg_policy pol on pg_get_expr(pol.polqual, pol.polrelid) like '%'||p.proname||'(%'
--   where n.nspname = 'public' group by 1;

grant execute on function public.user_has_offer_on_booking(uuid) to authenticated;
grant execute on function public.user_serves_address(uuid) to authenticated;

-- anon must stay out: these leak whether a booking/address exists to an unauthenticated caller.
revoke execute on function public.user_has_offer_on_booking(uuid) from public, anon;
revoke execute on function public.user_serves_address(uuid) from public, anon;
