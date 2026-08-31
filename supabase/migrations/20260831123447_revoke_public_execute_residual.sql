-- Follow-up to 20260831123324_revoke_anon_function_execute.
--
-- That migration revoked the NAMED grants (anon, authenticated) that Supabase's
-- ALTER DEFAULT PRIVILEGES creates. It did not touch PUBLIC, and Postgres itself
-- grants EXECUTE to PUBLIC on every newly created function. So 16 functions still
-- read has_function_privilege('anon', ...) = true afterwards, via PUBLIC, with an
-- ACL of "=X/postgres".
--
-- The two sources are independent and BOTH must be revoked:
--   202608170001                  revoked PUBLIC but not the named roles -> no-op for anon
--   20260831123324                revoked the named roles but not PUBLIC -> PUBLIC survived
--
-- Any future revoke must name all three: `from public, anon, authenticated`.
--
-- All 16 residuals were trigger functions, which cannot do anything useful when
-- called directly (Postgres rejects a trigger function invoked outside a trigger),
-- so this is hygiene rather than an open hole. Closed anyway so the audit query
-- reads clean and the next reviewer does not re-derive this.

do $$
declare
  r record;
  v_keeper text[] := array[
    -- RLS policy expressions evaluate as the CALLING role. Revoking these breaks
    -- every query on bookings/payments/profiles with "permission denied for function".
    'user_role','admin_has_permission','has_admin_role','is_admin_user',
    -- Intentional public RPC (apps/customer/lib/chef-social-proof.ts via createAnonServer)
    'chef_social_proof',
    -- authenticated-only, revoked from anon in the previous migration
    'wallet_balance','booking_customer_name',
    'st_estimatedextent'
  ];
begin
  for r in
    select p.proname, pg_get_function_identity_arguments(p.oid) as args
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    left join pg_depend d on d.objid = p.oid and d.deptype = 'e'
    where n.nspname = 'public'
      and d.objid is null                    -- never touch PostGIS / pg_net (718 fns in public)
      and p.prokind in ('f','p')
      and not p.proname = any(v_keeper)
      and has_function_privilege('anon', p.oid, 'EXECUTE')
  loop
    execute format('revoke execute on function public.%I(%s) from public, anon, authenticated',
                   r.proname, r.args);
    raise notice 'revoked PUBLIC from public.%(%)', r.proname, r.args;
  end loop;
end;
$$;

-- Stop PUBLIC being re-granted on future functions, the same way the previous
-- migration stopped anon/authenticated.
alter default privileges in schema public revoke execute on functions from public;

-- Verification (expect exactly 5: user_role, admin_has_permission, has_admin_role,
-- is_admin_user, chef_social_proof):
--   select p.proname from pg_proc p
--   join pg_namespace n on n.oid=p.pronamespace
--   left join pg_depend d on d.objid=p.oid and d.deptype='e'
--   where n.nspname='public' and d.objid is null
--     and has_function_privilege('anon', p.oid,'EXECUTE');
