-- Make admin_user_roles the single source of truth for admin authorization.
--
-- Until now two systems answered the same question differently. The app layer
-- (requireAdminRole -> apps/admin/lib/admin-policy.ts) reads admin_user_roles and
-- maps role codes to permissions. RLS read admin_permissions' can_* booleans. The
-- live admin holds all five role codes while every boolean is false, so pages
-- rendered but their queries returned nothing: a provider's KYC documents were
-- invisible to an admin the app considered a super_admin.
--
-- This rewrites admin_has_permission to read the same table the app does. The
-- mapping below is transcribed from permissionsFromRoles() in admin-policy.ts and
-- must stay in step with it -- that function is the policy, this is its
-- projection into RLS:
--
--     can_manage_bookings   ops      = super_admin | ops_admin
--     can_manage_providers  ops
--     can_manage_kyc        ops
--     can_manage_users      support  = super_admin | support_agent
--     can_manage_tickets    support
--     can_manage_payments   finance  = super_admin | finance_admin
--     can_manage_promo_codes finance
--     can_view_audit_log    any admin role
--     can_manage_admins     super_admin
--
-- Callers pass the short name ('manage_kyc'), matching the eight values the
-- existing policies use across provider_documents, profiles, bookings, payments,
-- audit_log, support_tickets, analytics_events and provider_sensitive_details.
-- An unrecognised permission still returns false.
--
-- SECURITY DEFINER and search_path=public are preserved from the original: the
-- function must read admin_user_roles without being filtered by the policies that
-- call it.
--
-- admin_permissions is left in place but no longer decides anything. Dropping it
-- is a separate cleanup -- 0007's trigger and its own RLS policies still
-- reference it, and keeping the table means this migration is reversible by
-- restoring the previous function body alone.

create or replace function public.admin_has_permission(permission text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
      from admin_user_roles aur
      join admin_roles r on r.id = aur.role_id
     where aur.user_id = auth.uid()
       and r.code = any (
         case permission
           when 'manage_bookings'    then array['super_admin', 'ops_admin']
           when 'manage_providers'   then array['super_admin', 'ops_admin']
           when 'manage_kyc'         then array['super_admin', 'ops_admin']
           when 'manage_users'       then array['super_admin', 'support_agent']
           when 'manage_tickets'     then array['super_admin', 'support_agent']
           when 'manage_payments'    then array['super_admin', 'finance_admin']
           when 'manage_promo_codes' then array['super_admin', 'finance_admin']
           when 'manage_admins'      then array['super_admin']
           when 'view_audit_log'     then array['super_admin', 'ops_admin',
                                                'finance_admin', 'support_agent',
                                                'analyst']
           else array[]::text[]
         end
       )
  );
$$;

-- Grants are deliberately untouched. `create or replace` preserves the existing
-- ACL (=X/postgres, anon, authenticated, service_role), and that breadth is
-- required, not an oversight: policies on bookings, profiles and analytics_events
-- call this function, and those tables are reachable by anon. Revoking anon's
-- EXECUTE would turn policy evaluation into "permission denied for function"
-- for logged-out users instead of a clean false. The function is SECURITY
-- DEFINER and returns false for anyone holding no admin role, so a broad
-- EXECUTE grant leaks nothing.
