-- Issue #97: Supabase's original default ACL granted anon full DML and blanket
-- SELECT on every table in public. #94 fixed the default for FUTURE tables and
-- fixed profiles; this sweeps the existing ones.
--
-- Not exploitable today — RLS denies it all — but the grant decides how bad the
-- next policy mistake is. Both #94 bugs were a scoped-looking policy sitting on
-- a blanket grant.
--
-- Approach: revoke everything from anon, then re-grant exactly the anon surface
-- the app uses. No anon INSERT policy exists anywhere (all writes require
-- auth.uid() or service_role), so no write grant survives. The anon read
-- surface, from code (createAnonServer callers, pre-auth browse) and the
-- public-read policies:
--
--   catalog:  service_categories, service_subcategories, service_skus,
--             service_attributes
--   browse:   provider_services ("provider services public read"),
--             reviews ("reviews public read")
--   profiles: the #94 column list, re-asserted below because `revoke all`
--             clears column grants too
--
-- provider_location deliberately drops off: its only anon reader was the
-- homepage top-pros join, which moves to service_role in this change — a
-- provider's live lat/lng is not a pre-auth surface.

do $$
declare
  r record;
begin
  for r in
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    left join pg_depend d on d.objid = c.oid and d.deptype = 'e'
    where n.nspname = 'public' and c.relkind = 'r' and d.objid is null
  loop
    execute format('revoke all on public.%I from anon', r.relname);
  end loop;
end;
$$;

-- The anon surface, and nothing else
grant select on public.service_categories,
                public.service_subcategories,
                public.service_skus,
                public.service_attributes,
                public.provider_services,
                public.reviews
  to anon;

-- profiles: re-assert the #94 column allow-list (20260831183444)
grant select (id, role, full_name, avatar_url, rating_avg, rating_count, kyc_status, acceptance_rate)
  on public.profiles to anon;

-- Verification: expect exactly the 7 tables above
--   select c.relname from pg_class c
--   join pg_namespace n on n.oid = c.relnamespace
--   left join pg_depend d on d.objid = c.oid and d.deptype = 'e'
--   where n.nspname='public' and c.relkind='r' and d.objid is null
--     and (has_table_privilege('anon', c.oid, 'SELECT')
--       or has_table_privilege('anon', c.oid, 'INSERT')
--       or has_table_privilege('anon', c.oid, 'UPDATE')
--       or has_table_privilege('anon', c.oid, 'DELETE'))
--   order by 1;
