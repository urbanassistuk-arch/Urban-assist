-- Relocate PostGIS and pg_net out of `public` into `extensions`.
--
-- Why (security advisor 0013 rls_disabled_in_public + 0014 extension_in_public,
-- observed live 2026-10-01):
--   * postgis was created in `public` (0001_schema.sql), so its table
--     public.spatial_ref_sys is exposed through PostgREST. RLS cannot be enabled
--     on it (owned by supabase_admin), and the anon/authenticated grants on it were
--     made by supabase_admin, so the revoke in 20260831123324 was a silent no-op:
--     REVOKE by a role that is not the grantor removes nothing and does not error.
--     Verified live: `set role anon; delete from public.spatial_ref_sys` is
--     permitted. Moving the extension takes the table out of the exposed schema,
--     which is the only lever the postgres role has.
--   * pg_net was created in `public` by 0014 / 202607220004 and trips 0014 too.
--
-- Neither extension is relocatable, so this is drop + create. Verified live before
-- writing: no non-member object depends on either extension (pg_depend with
-- deptype <> 'e' is empty), no cron job references net.*, no table has a
-- geometry/geography column, and the only user function calling PostGIS is
-- get_assignment_candidates (public.st_distancesphere, public.st_makepoint).
-- pg_net's own objects live in schema `net` whichever schema the extension is
-- registered in, so invoke_scheduled_edge_function and trigger_support_webhook
-- keep working; its transient request queue is recreated empty.
--
-- Rollback: the same two drop/create pairs with `schema public`, then the
-- replace() below with its arguments swapped.

drop extension if exists postgis;
create extension postgis with schema extensions;

drop extension if exists pg_net;
create extension pg_net with schema extensions;

-- Re-qualify the one caller. Same technique as 20261001023026: re-execute the
-- live definition with the substitution so nothing else about the function
-- changes (owner, grants and search_path='' all survive CREATE OR REPLACE).
do $$
declare
  src text;
begin
  select pg_get_functiondef(p.oid) into strict src
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'get_assignment_candidates';

  src := replace(src, 'public.st_distancesphere(', 'extensions.st_distancesphere(');
  src := replace(src, 'public.st_makepoint(', 'extensions.st_makepoint(');
  execute src;
end $$;

-- Guard: fail the migration rather than ship a half-moved state.
do $$
begin
  if (select extnamespace::regnamespace::text from pg_extension where extname = 'postgis') <> 'extensions'
     or (select extnamespace::regnamespace::text from pg_extension where extname = 'pg_net') <> 'extensions' then
    raise exception 'postgis/pg_net are not registered in the extensions schema';
  end if;
  if to_regclass('public.spatial_ref_sys') is not null then
    raise exception 'public.spatial_ref_sys still exists';
  end if;
  if exists (
    select 1
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'get_assignment_candidates'
      and (p.prosrc like '%public.st\_%' or p.prosrc not like '%extensions.st_distancesphere(%')
  ) then
    raise exception 'get_assignment_candidates still calls public.st_*';
  end if;
end $$;
