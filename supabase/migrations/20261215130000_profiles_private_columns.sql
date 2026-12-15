-- Aikido 20: the "provider rows readable by every signed-in user" policy plus column
-- grants meant any authenticated user could read every provider's stripe_account_id,
-- is_blocked, kyc_decided_at, notification_prefs, bg_consent and last_seen_at.
-- RLS cannot filter columns, so the columns leave the session grant and the owner reads
-- them through my_profile_private(), the same pattern as my_profile_phone()
-- (20261114130000). Server code that needs them for other users already uses service_role.
-- Verified before writing: no policy, view or SECURITY INVOKER function reads these
-- columns, so revoking them breaks no RLS evaluation.

create or replace function public.my_profile_private()
returns table (
  id uuid,
  stripe_account_id text,
  is_blocked boolean,
  kyc_decided_at timestamptz,
  notification_prefs jsonb,
  bg_consent boolean,
  last_seen_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.stripe_account_id, p.is_blocked, p.kyc_decided_at, p.notification_prefs, p.bg_consent, p.last_seen_at
  from public.profiles p
  where p.id = auth.uid();
$$;

revoke execute on function public.my_profile_private() from public, anon;
grant execute on function public.my_profile_private() to authenticated;

revoke select (stripe_account_id, is_blocked, kyc_decided_at, notification_prefs, bg_consent, last_seen_at)
  on public.profiles from anon, authenticated;
