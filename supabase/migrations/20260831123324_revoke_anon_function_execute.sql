-- Revoke anon/authenticated execute granted by Supabase default ACL
--
-- Bug: ALTER DEFAULT PRIVILEGES on the remote grants every newly created object in
-- `public` to anon and authenticated automatically:
--   grantor=postgres schema=public objtype=f → postgres=X | anon=X | authenticated=X | service_role=X
--   grantor=postgres schema=public objtype=r → postgres=arwdDxtm | anon=arwdDxtm | ... 
-- Verified: select * from pg_default_acl where defaclobjtype in ('f','r')
--
-- Consequence: 43 SECURITY DEFINER functions were executable by anon, bypassing RLS.
-- Round-5 fix (202608170001) used `revoke ... from public` which does NOT remove
-- named-role grants to anon/authenticated, so has_function_privilege('anon', oid, 'EXECUTE') stayed true.
--
-- This migration explicitly revokes from anon, authenticated (named roles) and then
-- fixes the default ACL so future objects do not re-grant.
--
-- KEEP — do not revoke (RLS helpers evaluated as calling role; revoking breaks every query):
--   user_role(), admin_has_permission(text), has_admin_role(uuid,text), is_admin_user(uuid)
--   chef_social_proof() — genuine anon caller (apps/customer/lib/chef-social-proof.ts:26 via createAnonServer)
--   wallet_balance(uuid) — keep authenticated, revoke anon only (customer account + booking flow via getSupabaseServer)
--   booking_customer_name(uuid) — keep authenticated only (already revoked from anon in 20260831045534)
--   PostGIS st_estimatedextent overloads — extension-owned, leave alone
-- All other anon-executable functions are service_role-only or trigger functions (triggers run as owner).

-- ---------------------------------------------------------------------------
-- 1. Dynamic revoke: every anon-executable function in public except the keepers.
--    This is the authoritative list — do not hand-edit argument lists. The loop
--    uses pg_get_function_identity_arguments so signatures stay correct even if
--    defaults change. Explicit revokes below are idempotent documentation only.
-- ---------------------------------------------------------------------------
do $$
declare
  r record;
  v_keeper text[] := array[
    'user_role',
    'admin_has_permission',
    'has_admin_role',
    'is_admin_user',
    'chef_social_proof',
    'wallet_balance',
    'booking_customer_name',
    'st_estimatedextent'
  ];
begin
  for r in
    select
      p.oid,
      p.proname,
      pg_get_function_identity_arguments(p.oid) as args,
      p.prosecdef
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    -- PostGIS and pg_net are installed IN public, so 718 of their functions are
    -- anon-executable too. Revoking those breaks every geometry query under a user
    -- session (permission denied for function st_*) and the operators backing index
    -- scans. deptype='e' marks extension-owned objects; excluding them leaves the 37
    -- application functions this migration is actually for.
    left join pg_depend d on d.objid = p.oid and d.deptype = 'e'
    where n.nspname = 'public'
      and d.objid is null
      and p.prokind in ('f','p') -- functions + procedures; aggregates are not in this schema
      and not p.proname = any(v_keeper)
      and has_function_privilege('anon', p.oid, 'EXECUTE')
  loop
    -- SECURITY DEFINER functions are the critical case, but revoke all anon-executable
    -- to close the default-ACL hole completely; keepers are already excluded.
    execute format('revoke execute on function public.%I(%s) from anon, authenticated', r.proname, r.args);
    raise notice 'revoked anon/authenticated from public.%(%) secdef=%', r.proname, r.args, r.prosecdef;
  end loop;

  -- wallet_balance: keep authenticated, drop anon (customer flow uses user session)
  if exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'wallet_balance'
      and has_function_privilege('anon', p.oid, 'EXECUTE')
  ) then
    -- single overload wallet_balance(uuid)
    execute 'revoke execute on function public.wallet_balance(uuid) from anon';
    raise notice 'revoked anon from public.wallet_balance(uuid) — authenticated retained';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Explicit idempotent revokes for the highest-risk functions (documentation +
--    ensures the migration is readable without expanding the DO block).
--    Signatures below match the latest defining migration for each function.
--    If a signature drifts, the DO block above already handled it; these are
--    wrapped per-statement so one missing signature does not abort the rest.
-- ---------------------------------------------------------------------------
do $$
declare
  stmts text[] := array[
    -- Admin RPCs (internally guarded; defence in depth)
    'revoke execute on function public.admin_add_provider_note(uuid, text, uuid, inet, text) from anon, authenticated',
    'revoke execute on function public.admin_configure_provider(uuid, uuid[], jsonb, uuid, inet, text) from anon, authenticated',
    'revoke execute on function public.admin_set_customer_blocked(uuid, boolean, text, uuid, inet, text) from anon, authenticated',
    'revoke execute on function public.admin_set_provider_blocked(uuid, boolean, text, uuid, inet, text) from anon, authenticated',
    'revoke execute on function public.admin_set_provider_vetting(uuid, text, text, uuid, inet, text) from anon, authenticated',
    'revoke execute on function public.set_admin_user_roles(uuid, text[], uuid) from anon, authenticated',
    'revoke execute on function public.admin_assign_booking(uuid, uuid, uuid, text, text, boolean, inet, text) from anon, authenticated',
    -- Unguarded, highest priority
    'revoke execute on function public.get_assignment_candidates(uuid) from anon, authenticated',
    'revoke execute on function public.get_admin_analytics() from anon, authenticated',
    'revoke execute on function public.get_admin_action_logs(uuid, text, text, uuid, timestamptz, timestamptz, integer, integer) from anon, authenticated',
    'revoke execute on function public.get_admin_financial_dashboard() from anon, authenticated',
    'revoke execute on function public.apply_wallet_credit(uuid, integer, uuid) from anon, authenticated',
    'revoke execute on function public.clear_booking_payout_hold(uuid, text) from anon, authenticated',
    'revoke execute on function public.set_booking_payout_hold(uuid, text) from anon, authenticated',
    'revoke execute on function public.redeem_promo_code(text) from anon, authenticated',
    'revoke execute on function public.release_promo_code(uuid) from anon, authenticated',
    'revoke execute on function public.claim_booking_for_provider(uuid, uuid) from anon, authenticated',
    'revoke execute on function public.claim_booking_payout(uuid) from anon, authenticated',
    'revoke execute on function public.append_admin_action_log(uuid, text, text, text, uuid, jsonb, inet, text) from anon, authenticated',
    'revoke execute on function public.record_booking_status_sync(uuid, uuid, text, text) from anon, authenticated',
    'revoke execute on function public.refresh_provider_training_eligibility(uuid) from anon, authenticated',
    'revoke execute on function public.booking_customer_name(uuid) from anon, authenticated'
  ];
  s text;
begin
  foreach s in array stmts loop
    begin
      execute s;
    exception when others then
      raise warning 'explicit revoke failed for %: %', s, sqlerrm;
    end;
  end loop;
end;
$$;

-- booking_customer_name should keep authenticated (masked name, provider must own booking).
-- The explicit revoke above removed both; re-grant authenticated.
do $$
begin
  execute 'grant execute on function public.booking_customer_name(uuid) to authenticated';
exception when others then
  raise warning 're-grant booking_customer_name: %', sqlerrm;
end;
$$;

do $$
declare
  stmts text[] := array[
    'revoke execute on function public.handle_new_user() from anon, authenticated',
    'revoke execute on function public.handle_new_admin() from anon, authenticated',
    'revoke execute on function public.guard_profile_protected_columns() from anon, authenticated',
    'revoke execute on function public.guard_provider_service_training() from anon, authenticated',
    'revoke execute on function public.log_booking_status_change() from anon, authenticated',
    'revoke execute on function public.log_kyc_change() from anon, authenticated',
    'revoke execute on function public.log_payment_status_change() from anon, authenticated',
    'revoke execute on function public.log_profile_role_change() from anon, authenticated',
    'revoke execute on function public.recompute_acceptance() from anon, authenticated',
    'revoke execute on function public.recompute_rating() from anon, authenticated',
    'revoke execute on function public.bookings_fill_duration() from anon, authenticated',
    'revoke execute on function public.trigger_support_webhook() from anon, authenticated',
    'revoke execute on function public.credit_referrer_on_first_completion() from anon, authenticated',
    'revoke execute on function public.validate_review_participants() from anon, authenticated',
    'revoke execute on function public.set_provider_service_price() from anon, authenticated',
    'revoke execute on function public.touch_training_completion_updated_at() from anon, authenticated',
    'revoke execute on function public.touch_chef_enquiries_updated_at() from anon, authenticated',
    'revoke execute on function public.generate_booking_start_code() from anon, authenticated',
    'revoke execute on function public.create_booking_start_code() from anon, authenticated',
    'revoke execute on function public.extend_booking_start_code_expiry() from anon, authenticated',
    'revoke execute on function public.verify_booking_start_code(uuid, uuid, text) from anon, authenticated'
  ];
  s text;
begin
  foreach s in array stmts loop
    begin execute s; exception when others then raise warning 'trigger revoke failed %: %', s, sqlerrm; end;
  end loop;
end;
$$;

do $$
declare
  stmts text[] := array[
    'revoke execute on function public.commission_bps(uuid) from anon, authenticated',
    'revoke execute on function public.provider_has_conflicting_booking(uuid, timestamptz, timestamptz, uuid) from anon, authenticated',
    'revoke execute on function public.provider_has_conflicting_booking(uuid, timestamptz, uuid) from anon, authenticated',
    'revoke execute on function public.provider_is_training_eligible(uuid, uuid) from anon, authenticated',
    'revoke execute on function public.role_for_phone(text) from anon, authenticated',
    'revoke execute on function public.user_has_offer_on_booking(uuid) from anon, authenticated',
    'revoke execute on function public.user_serves_address(uuid) from anon, authenticated',
    'revoke execute on function public.is_system_decline_reason(text) from anon, authenticated',
    'revoke execute on function public.prune_stripe_webhook_events() from anon, authenticated',
    'revoke execute on function public.invoke_scheduled_edge_function(text) from anon, authenticated'
  ];
  s text;
begin
  foreach s in array stmts loop
    begin execute s; exception when others then raise warning 'helper revoke failed %: %', s, sqlerrm; end;
  end loop;
end;
$$;

-- wallet_balance: keep authenticated, drop anon (explicit, idempotent)
revoke execute on function public.wallet_balance(uuid) from anon;
-- Ensure authenticated still has it (re-assert after the dynamic loop excluded it)
grant execute on function public.wallet_balance(uuid) to authenticated, service_role;

-- Re-assert keeper grants so the default-ACL fix below does not break RLS helpers.
-- These are the only functions that RLS policies evaluate as the calling role.
grant execute on function public.user_role() to anon, authenticated, service_role;
grant execute on function public.is_admin_user(uuid) to anon, authenticated, service_role;
grant execute on function public.has_admin_role(uuid, text) to anon, authenticated, service_role;
grant execute on function public.admin_has_permission(text) to anon, authenticated, service_role;
-- chef_social_proof is intentionally public (anon landing page)
grant execute on function public.chef_social_proof() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Table: the one anon-writable table with no RLS (PostGIS reference data)
-- ---------------------------------------------------------------------------
revoke insert, update, delete on public.spatial_ref_sys from anon, authenticated;
-- spatial_ref_sys is PostGIS-owned; its SELECT remains via default, but writes are now blocked.
-- If PostGIS internals need writes, they run as postgres/service_role which bypass this.

-- ---------------------------------------------------------------------------
-- 4. Stop the bleeding — fix the default ACL so future objects do not re-grant.
--    Must be run as the grantor role (postgres) — migrations run as postgres.
-- ---------------------------------------------------------------------------
alter default privileges in schema public revoke execute on functions from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
-- Sequences: keep default (service_role needs nextval), no anon grant is expected there.
-- Types: not relevant.

-- Consequence: every future table then starts with no anon/authenticated grants, so
-- new tables need an explicit `grant select on <table> to authenticated;` (and
-- anon if public read) to be readable by PostgREST. RLS alone will not be enough.
-- If the team does not want that discipline, remove the two ALTER DEFAULT PRIVILEGES
-- lines above and accept that the revokes in sections 1-3 must be re-run after every
-- migration that creates a function or table.

-- ---------------------------------------------------------------------------
-- Verification queries (run after push, diff against Phase 0 snapshot):
--   select p.proname, p.pronargs,
--          has_function_privilege('anon', p.oid,'EXECUTE') as anon_x,
--          has_function_privilege('authenticated', p.oid,'EXECUTE') as auth_x
--   from pg_proc p join pg_namespace n on n.oid=p.pronamespace
--   where n.nspname='public' order by 1,2;
-- Expect anon_x = false everywhere except the keepers above (user_role, admin_has_permission,
-- has_admin_role, is_admin_user, chef_social_proof) and st_estimatedextent.
-- wallet_balance should be anon_x=false, auth_x=true.
--   select c.relname, c.relrowsecurity,
--          has_table_privilege('anon',c.oid,'SELECT') as anon_sel,
--          has_table_privilege('anon',c.oid,'INSERT') as anon_ins
--   from pg_class c join pg_namespace n on n.oid=c.relnamespace
--   where n.nspname='public' and c.relkind='r' order by 1;
-- ---------------------------------------------------------------------------
