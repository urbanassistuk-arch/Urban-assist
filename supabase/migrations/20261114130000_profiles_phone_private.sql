-- Step 1 of 2 for audit #9 (provider phone numbers readable by every signed-in user).
-- Additive and safe to apply BEFORE the app code ships.
--
-- my_profile_phone(): the caller's OWN phone, for the account screens, once phone
-- leaves the authenticated grant in step 2 (20261114130500). SECURITY DEFINER,
-- auth.uid() only, authenticated-only.

create or replace function public.my_profile_phone()
returns text
language sql
stable
security definer
set search_path to ''
as $$
  select phone from public.profiles where id = auth.uid();
$$;

revoke all on function public.my_profile_phone() from public, anon, authenticated;
grant execute on function public.my_profile_phone() to authenticated;
