-- Applied to the live project 2026-10-01 via the Supabase MCP (version 20261001023026).
-- Fix admin_assign_booking: pgcrypto lives in the `extensions` schema on
-- Supabase (local and hosted), so `public.digest(...)` under search_path=''
-- raises `function public.digest(text, unknown) does not exist` on every admin
-- assignment that generates a job-start OTP (p_generate_otp defaults to true).
-- Redefine the function from its LIVE source with that single substitution so
-- no other behaviour changes; ownership and grants survive CREATE OR REPLACE.
do $$
declare
  src text;
begin
  select pg_get_functiondef(p.oid) into strict src
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'admin_assign_booking';

  if position('public.digest(' in src) = 0 then
    raise notice 'admin_assign_booking already schema-qualifies digest; nothing to do';
    return;
  end if;

  src := replace(src, 'public.digest(', 'extensions.digest(');
  execute src;
end $$;

-- Guard: the live body must now reference extensions.digest and nothing else.
do $$
begin
  if not exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'admin_assign_booking'
      and p.prosrc like '%extensions.digest(%'
      and p.prosrc not like '%public.digest(%'
  ) then
    raise exception 'admin_assign_booking still does not call extensions.digest';
  end if;
end $$;
