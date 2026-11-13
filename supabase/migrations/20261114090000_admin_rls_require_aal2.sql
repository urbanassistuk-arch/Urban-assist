-- Admin RLS requires a completed second factor (aal2).
--
-- The admin login sets a valid session after the PASSWORD step; TOTP raises it to
-- aal2. The admin app enforces aal2 (middleware requireAal2, requireAdmin*), but the
-- RLS layer only checked role membership — so a stolen admin password alone could
-- call PostgREST/Storage directly and read every provider's ID/DBS documents, or (as
-- super_admin) write admin_user_roles. See memory "aal1 session window".
--
-- Gate is applied at the POLICY level, not inside has_admin_role/is_admin_user:
-- those two are also called with an explicit actor id by the service-role-only
-- admin_* SECURITY DEFINER functions (no user JWT → an aal check there would break
-- every admin action) and by the middleware before MFA. admin_has_permission has no
-- function/app callers (policies only), so the check goes inside it directly.
-- Service-role requests bypass RLS and are unaffected. Own-row branches stay as-is.

-- 1. Split admin_has_permission: the role→permission mapping moves to
--    admin_role_permits (unchanged logic; the TS parity DB test targets it), and
--    admin_has_permission = aal2 AND admin_role_permits. admin_has_permission is
--    called only by policies, so ~14 admin policies inherit the gate
--    (provider_documents + storage docs, bookings, payments, profiles admin branch…).
create or replace function public.admin_role_permits(permission text)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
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
$function$;

-- Reveals only the CALLER's own permissions; authenticated needs it for the parity
-- test. Default ACL grants PUBLIC/anon EXECUTE on new functions — revoke those.
revoke all on function public.admin_role_permits(text) from public, anon, authenticated;
grant execute on function public.admin_role_permits(text) to authenticated, service_role;

create or replace function public.admin_has_permission(permission text)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
     and public.admin_role_permits(permission);
$function$;

-- 2. Policies built on has_admin_role (function unchanged: service-role callers).
drop policy "Admins can read own role memberships" on public.admin_user_roles;
create policy "Admins can read own role memberships" on public.admin_user_roles
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or ((select auth.jwt() ->> 'aal') = 'aal2'
        and public.has_admin_role((select auth.uid()), 'super_admin'))
  );

drop policy "Super admins manage admin user roles" on public.admin_user_roles;
create policy "Super admins manage admin user roles" on public.admin_user_roles
  for all to authenticated
  using ((select auth.jwt() ->> 'aal') = 'aal2' and public.has_admin_role((select auth.uid()), 'super_admin'))
  with check ((select auth.jwt() ->> 'aal') = 'aal2' and public.has_admin_role((select auth.uid()), 'super_admin'));

drop policy "Super admins manage admin roles" on public.admin_roles;
create policy "Super admins manage admin roles" on public.admin_roles
  for all to authenticated
  using ((select auth.jwt() ->> 'aal') = 'aal2' and public.has_admin_role((select auth.uid()), 'super_admin'))
  with check ((select auth.jwt() ->> 'aal') = 'aal2' and public.has_admin_role((select auth.uid()), 'super_admin'));

drop policy "Admins manage provider service areas" on public.provider_service_areas;
create policy "Admins manage provider service areas" on public.provider_service_areas
  for all to authenticated
  using (
    (select auth.jwt() ->> 'aal') = 'aal2'
    and (public.has_admin_role((select auth.uid()), 'super_admin')
         or public.has_admin_role((select auth.uid()), 'ops_admin'))
  )
  with check (
    (select auth.jwt() ->> 'aal') = 'aal2'
    and (public.has_admin_role((select auth.uid()), 'super_admin')
         or public.has_admin_role((select auth.uid()), 'ops_admin'))
  );

drop policy "Provider staff read internal notes" on public.provider_admin_notes;
create policy "Provider staff read internal notes" on public.provider_admin_notes
  for select to authenticated
  using (
    (select auth.jwt() ->> 'aal') = 'aal2'
    and (public.has_admin_role((select auth.uid()), 'super_admin')
         or public.has_admin_role((select auth.uid()), 'ops_admin')
         or public.has_admin_role((select auth.uid()), 'support_agent'))
  );

-- 3. Policies built on is_admin_user (function unchanged: middleware + service-role callers).
drop policy "Admins can read audit logs" on audit.admin_action_logs;
create policy "Admins can read audit logs" on audit.admin_action_logs
  for select to authenticated
  using ((select auth.jwt() ->> 'aal') = 'aal2' and public.is_admin_user((select auth.uid())));

drop policy "Admins can read admin roles" on public.admin_roles;
create policy "Admins can read admin roles" on public.admin_roles
  for select to authenticated
  using ((select auth.jwt() ->> 'aal') = 'aal2' and public.is_admin_user((select auth.uid())));

drop policy "Admins read OTP verification state" on public.otp_verifications;
create policy "Admins read OTP verification state" on public.otp_verifications
  for select to authenticated
  using ((select auth.jwt() ->> 'aal') = 'aal2' and public.is_admin_user((select auth.uid())));

drop policy "Admins read booking integration outbox" on public.booking_integration_outbox;
create policy "Admins read booking integration outbox" on public.booking_integration_outbox
  for select to authenticated
  using ((select auth.jwt() ->> 'aal') = 'aal2' and public.is_admin_user((select auth.uid())));

drop policy "Admins read booking status logs" on public.booking_status_logs;
create policy "Admins read booking status logs" on public.booking_status_logs
  for select to authenticated
  using ((select auth.jwt() ->> 'aal') = 'aal2' and public.is_admin_user((select auth.uid())));

drop policy "Admins read notification delivery outbox" on public.notification_delivery_outbox;
create policy "Admins read notification delivery outbox" on public.notification_delivery_outbox
  for select to authenticated
  using ((select auth.jwt() ->> 'aal') = 'aal2' and public.is_admin_user((select auth.uid())));

-- 4. Policies testing user_role() = 'admin' directly.
drop policy "admin_permissions super manage" on public.admin_permissions;
create policy "admin_permissions super manage" on public.admin_permissions
  for all
  using (
    (select auth.jwt() ->> 'aal') = 'aal2'
    and user_role() = 'admin'::user_role
    and exists (select 1 from admin_permissions ap
                where ap.profile_id = (select auth.uid()) and ap.can_manage_admins = true)
  )
  with check (
    (select auth.jwt() ->> 'aal') = 'aal2'
    and user_role() = 'admin'::user_role
    and exists (select 1 from admin_permissions ap
                where ap.profile_id = (select auth.uid()) and ap.can_manage_admins = true)
  );

drop policy "completion_photos participants read" on storage.objects;
create policy "completion_photos participants read" on storage.objects
  for select
  using (
    bucket_id = 'completion-photos'
    and auth.role() = 'authenticated'
    and (
      exists (select 1 from public.bookings b
              where b.id::text = (storage.foldername(objects.name))[1]
                and (b.customer_id = auth.uid() or b.provider_id = auth.uid()))
      or ((select auth.jwt() ->> 'aal') = 'aal2' and public.user_role() = 'admin'::public.user_role)
    )
  );
