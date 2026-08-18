-- 202608170001 installed trg_guard_profile_protected_columns (BEFORE INSERT OR UPDATE)
-- but only dropped a trigger of that new name, leaving the original
-- guard_profile_protected_columns (BEFORE UPDATE OF ...) from 202607220001 in place.
-- Both fire the same function, and the seed only disables one of them by name, so
-- `supabase db reset` died on cannot_change_kyc_status_directly.
-- The new trigger is a strict superset of the old one; drop the stale duplicate.
drop trigger if exists guard_profile_protected_columns on public.profiles;
