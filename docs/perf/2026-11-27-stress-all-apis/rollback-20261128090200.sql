-- Rollback for supabase/migrations/20261128090200_rls_initplan_policy_consolidation.sql
-- Snapshot of LIVE pg_policies + helper ACLs taken 2026-11-28 before applying it.
-- Run as postgres in one transaction. Drops EVERY policy on the 33 tables, then
-- recreates the pre-090200 set verbatim.
set search_path = public;
begin;
set local lock_timeout = '5s';

do $d$
declare r record;
begin
  for r in
    select schemaname, tablename, policyname from pg_policies
    where (schemaname, tablename) in (
      ('audit','admin_action_logs'),('public','admin_permissions'),('public','admin_roles'),
      ('public','admin_user_roles'),('public','booking_integration_outbox'),('public','booking_status_logs'),
      ('public','notification_delivery_outbox'),('public','otp_verifications'),('public','provider_admin_notes'),
      ('public','addresses'),('public','analytics_events'),('public','audit_log'),('public','availability_slots'),
      ('public','booking_offers'),('public','booking_start_codes'),('public','bookings'),('public','chef_bookings'),
      ('public','chef_reviews'),('public','favorites'),('public','fcm_tokens'),('public','referrals'),
      ('public','time_off'),('public','payouts'),('public','payments'),('public','profiles'),
      ('public','provider_documents'),('public','provider_location'),('public','provider_sensitive_details'),
      ('public','provider_service_areas'),('public','provider_services'),('public','reviews'),
      ('public','service_categories'),('public','support_tickets'))
  loop
    execute format('drop policy %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  end loop;
end $d$;

create policy "Admins can read audit logs" on audit.admin_action_logs as PERMISSIVE for SELECT to authenticated
  using (((( SELECT (auth.jwt() ->> 'aal'::text)) = 'aal2'::text) AND is_admin_user(( SELECT auth.uid() AS uid))));
create policy "admin_permissions self read" on public.admin_permissions as PERMISSIVE for SELECT to public
  using ((profile_id = ( SELECT auth.uid() AS uid)));
create policy "admin_permissions super manage" on public.admin_permissions as PERMISSIVE for ALL to public
  using (((( SELECT (auth.jwt() ->> 'aal'::text)) = 'aal2'::text) AND (user_role() = 'admin'::user_role) AND (EXISTS ( SELECT 1
   FROM admin_permissions ap
  WHERE ((ap.profile_id = ( SELECT auth.uid() AS uid)) AND (ap.can_manage_admins = true))))))
  with check (((( SELECT (auth.jwt() ->> 'aal'::text)) = 'aal2'::text) AND (user_role() = 'admin'::user_role) AND (EXISTS ( SELECT 1
   FROM admin_permissions ap
  WHERE ((ap.profile_id = ( SELECT auth.uid() AS uid)) AND (ap.can_manage_admins = true))))));
create policy "Admins can read admin roles" on public.admin_roles as PERMISSIVE for SELECT to authenticated
  using (((( SELECT (auth.jwt() ->> 'aal'::text)) = 'aal2'::text) AND is_admin_user(( SELECT auth.uid() AS uid))));
create policy "Super admins manage admin roles" on public.admin_roles as PERMISSIVE for ALL to authenticated
  using (((( SELECT (auth.jwt() ->> 'aal'::text)) = 'aal2'::text) AND has_admin_role(( SELECT auth.uid() AS uid), 'super_admin'::text)))
  with check (((( SELECT (auth.jwt() ->> 'aal'::text)) = 'aal2'::text) AND has_admin_role(( SELECT auth.uid() AS uid), 'super_admin'::text)));
create policy "Admins can read own role memberships" on public.admin_user_roles as PERMISSIVE for SELECT to authenticated
  using (((user_id = ( SELECT auth.uid() AS uid)) OR ((( SELECT (auth.jwt() ->> 'aal'::text)) = 'aal2'::text) AND has_admin_role(( SELECT auth.uid() AS uid), 'super_admin'::text))));
create policy "Super admins manage admin user roles" on public.admin_user_roles as PERMISSIVE for ALL to authenticated
  using (((( SELECT (auth.jwt() ->> 'aal'::text)) = 'aal2'::text) AND has_admin_role(( SELECT auth.uid() AS uid), 'super_admin'::text)))
  with check (((( SELECT (auth.jwt() ->> 'aal'::text)) = 'aal2'::text) AND has_admin_role(( SELECT auth.uid() AS uid), 'super_admin'::text)));
create policy "Admins read booking integration outbox" on public.booking_integration_outbox as PERMISSIVE for SELECT to authenticated
  using (((( SELECT (auth.jwt() ->> 'aal'::text)) = 'aal2'::text) AND is_admin_user(( SELECT auth.uid() AS uid))));
create policy "Admins read booking status logs" on public.booking_status_logs as PERMISSIVE for SELECT to authenticated
  using (((( SELECT (auth.jwt() ->> 'aal'::text)) = 'aal2'::text) AND is_admin_user(( SELECT auth.uid() AS uid))));
create policy "Admins read notification delivery outbox" on public.notification_delivery_outbox as PERMISSIVE for SELECT to authenticated
  using (((( SELECT (auth.jwt() ->> 'aal'::text)) = 'aal2'::text) AND is_admin_user(( SELECT auth.uid() AS uid))));
create policy "Admins read OTP verification state" on public.otp_verifications as PERMISSIVE for SELECT to authenticated
  using (((( SELECT (auth.jwt() ->> 'aal'::text)) = 'aal2'::text) AND is_admin_user(( SELECT auth.uid() AS uid))));
create policy "Provider staff read internal notes" on public.provider_admin_notes as PERMISSIVE for SELECT to authenticated
  using (((( SELECT (auth.jwt() ->> 'aal'::text)) = 'aal2'::text) AND (has_admin_role(( SELECT auth.uid() AS uid), 'super_admin'::text) OR has_admin_role(( SELECT auth.uid() AS uid), 'ops_admin'::text) OR has_admin_role(( SELECT auth.uid() AS uid), 'support_agent'::text))));
create policy "addresses booking provider read" on public.addresses as PERMISSIVE for SELECT to authenticated
  using (user_serves_address(id));
create policy "owner addresses" on public.addresses as PERMISSIVE for ALL to public
  using ((profile_id = ( SELECT auth.uid() AS uid)))
  with check ((profile_id = ( SELECT auth.uid() AS uid)));
create policy "analytics admin read" on public.analytics_events as PERMISSIVE for SELECT to public
  using (((user_role() = 'admin'::user_role) AND admin_has_permission('view_audit_log'::text)));
create policy "analytics insert any auth" on public.analytics_events as PERMISSIVE for INSERT to public
  with check ((( SELECT auth.uid() AS uid) IS NOT NULL));
create policy "audit_log admin read" on public.audit_log as PERMISSIVE for SELECT to public
  using (((user_role() = 'admin'::user_role) AND admin_has_permission('view_audit_log'::text)));
create policy "audit_log service_insert" on public.audit_log as PERMISSIVE for INSERT to public
  with check ((( SELECT auth.role() AS role) = 'service_role'::text));
create policy "availability owner" on public.availability_slots as PERMISSIVE for ALL to public
  using ((provider_id = ( SELECT auth.uid() AS uid)))
  with check ((provider_id = ( SELECT auth.uid() AS uid)));
create policy "offers customer read" on public.booking_offers as PERMISSIVE for SELECT to public
  using ((EXISTS ( SELECT 1
   FROM bookings b
  WHERE ((b.id = booking_offers.booking_id) AND (b.customer_id = ( SELECT auth.uid() AS uid))))));
create policy "offers provider read" on public.booking_offers as PERMISSIVE for SELECT to public
  using ((provider_id = ( SELECT auth.uid() AS uid)));
create policy "start code customer read" on public.booking_start_codes as PERMISSIVE for SELECT to public
  using ((customer_id = ( SELECT auth.uid() AS uid)));
create policy "booking admin read" on public.bookings as PERMISSIVE for SELECT to public
  using (((user_role() = 'admin'::user_role) AND admin_has_permission('manage_bookings'::text)));
create policy "booking customer read" on public.bookings as PERMISSIVE for SELECT to public
  using ((customer_id = ( SELECT auth.uid() AS uid)));
create policy "booking customer update" on public.bookings as PERMISSIVE for UPDATE to public
  using ((customer_id = ( SELECT auth.uid() AS uid)));
create policy "booking offered provider read" on public.bookings as PERMISSIVE for SELECT to authenticated
  using (user_has_offer_on_booking(id));
create policy "booking provider read" on public.bookings as PERMISSIVE for SELECT to public
  using ((provider_id = ( SELECT auth.uid() AS uid)));
create policy "booking provider update" on public.bookings as PERMISSIVE for UPDATE to public
  using ((provider_id = ( SELECT auth.uid() AS uid)));
create policy "chef_bookings admin read" on public.chef_bookings as PERMISSIVE for SELECT to public
  using (((user_role() = 'admin'::user_role) AND admin_has_permission('manage_bookings'::text)));
create policy "chef_bookings admin update" on public.chef_bookings as PERMISSIVE for UPDATE to public
  using (((user_role() = 'admin'::user_role) AND admin_has_permission('manage_bookings'::text)))
  with check (((user_role() = 'admin'::user_role) AND admin_has_permission('manage_bookings'::text)));
create policy "chef_bookings customer insert" on public.chef_bookings as PERMISSIVE for INSERT to public
  with check ((customer_id = ( SELECT auth.uid() AS uid)));
create policy "chef_bookings customer read" on public.chef_bookings as PERMISSIVE for SELECT to public
  using ((customer_id = ( SELECT auth.uid() AS uid)));
create policy "chef_bookings customer respond" on public.chef_bookings as PERMISSIVE for UPDATE to public
  using (((customer_id = ( SELECT auth.uid() AS uid)) AND (status = ANY (ARRAY['requested'::text, 'quoted'::text]))))
  with check (((customer_id = ( SELECT auth.uid() AS uid)) AND (status = ANY (ARRAY['requested'::text, 'quoted'::text, 'confirmed'::text, 'cancelled'::text]))));
create policy "chef_reviews admin read" on public.chef_reviews as PERMISSIVE for SELECT to public
  using (((user_role() = 'admin'::user_role) AND admin_has_permission('manage_bookings'::text)));
create policy "chef_reviews author read" on public.chef_reviews as PERMISSIVE for SELECT to public
  using ((author_id = auth.uid()));
create policy "favorites owner" on public.favorites as PERMISSIVE for ALL to public
  using ((customer_id = ( SELECT auth.uid() AS uid)))
  with check ((customer_id = ( SELECT auth.uid() AS uid)));
create policy "fcm tokens owner" on public.fcm_tokens as PERMISSIVE for ALL to public
  using ((profile_id = ( SELECT auth.uid() AS uid)))
  with check ((profile_id = ( SELECT auth.uid() AS uid)));
create policy "referrals owner read" on public.referrals as PERMISSIVE for SELECT to public
  using ((owner_id = ( SELECT auth.uid() AS uid)));
create policy "time_off owner" on public.time_off as PERMISSIVE for ALL to public
  using ((provider_id = ( SELECT auth.uid() AS uid)))
  with check ((provider_id = ( SELECT auth.uid() AS uid)));
create policy "payouts provider read" on public.payouts as PERMISSIVE for SELECT to public
  using ((provider_id = ( SELECT auth.uid() AS uid)));
create policy "payments admin read" on public.payments as PERMISSIVE for SELECT to public
  using (((user_role() = 'admin'::user_role) AND admin_has_permission('manage_payments'::text)));
create policy "payments customer read" on public.payments as PERMISSIVE for SELECT to public
  using ((EXISTS ( SELECT 1
   FROM bookings b
  WHERE ((b.id = payments.booking_id) AND (b.customer_id = ( SELECT auth.uid() AS uid))))));
create policy "payments provider read" on public.payments as PERMISSIVE for SELECT to public
  using ((EXISTS ( SELECT 1
   FROM bookings b
  WHERE ((b.id = payments.booking_id) AND (b.provider_id = ( SELECT auth.uid() AS uid))))));
create policy "insert own profile" on public.profiles as PERMISSIVE for INSERT to public
  with check ((id = ( SELECT auth.uid() AS uid)));
create policy "read own profile" on public.profiles as PERMISSIVE for SELECT to public
  using (((id = ( SELECT auth.uid() AS uid)) OR ((user_role() = 'admin'::user_role) AND (admin_has_permission('manage_users'::text) OR admin_has_permission('manage_providers'::text) OR admin_has_permission('manage_kyc'::text) OR admin_has_permission('manage_admins'::text)))));
create policy "read provider public fields" on public.profiles as PERMISSIVE for SELECT to public
  using ((role = 'provider'::user_role));
create policy "update own profile" on public.profiles as PERMISSIVE for UPDATE to public
  using ((id = ( SELECT auth.uid() AS uid)));
create policy "kyc docs admin read" on public.provider_documents as PERMISSIVE for SELECT to public
  using (((user_role() = 'admin'::user_role) AND admin_has_permission('manage_kyc'::text)));
create policy "kyc docs owner" on public.provider_documents as PERMISSIVE for ALL to public
  using ((provider_id = ( SELECT auth.uid() AS uid)))
  with check ((provider_id = ( SELECT auth.uid() AS uid)));
create policy "provider location matched customer" on public.provider_location as PERMISSIVE for SELECT to public
  using ((EXISTS ( SELECT 1
   FROM bookings b
  WHERE ((b.provider_id = provider_location.provider_id) AND (b.customer_id = ( SELECT auth.uid() AS uid)) AND (b.status = ANY (ARRAY['assigned'::booking_status, 'on_the_way'::booking_status, 'arrived'::booking_status, 'in_progress'::booking_status]))))));
create policy "provider location self" on public.provider_location as PERMISSIVE for ALL to public
  using ((provider_id = ( SELECT auth.uid() AS uid)))
  with check ((provider_id = ( SELECT auth.uid() AS uid)));
create policy "provider sensitive details owner read" on public.provider_sensitive_details as PERMISSIVE for SELECT to public
  using (((provider_id = ( SELECT auth.uid() AS uid)) OR ((user_role() = 'admin'::user_role) AND (admin_has_permission('manage_kyc'::text) OR admin_has_permission('manage_providers'::text) OR admin_has_permission('manage_payments'::text)))));
create policy "provider sensitive details owner update" on public.provider_sensitive_details as PERMISSIVE for UPDATE to public
  using ((provider_id = ( SELECT auth.uid() AS uid)));
create policy "Admins manage provider service areas" on public.provider_service_areas as PERMISSIVE for ALL to authenticated
  using (((( SELECT (auth.jwt() ->> 'aal'::text)) = 'aal2'::text) AND (has_admin_role(( SELECT auth.uid() AS uid), 'super_admin'::text) OR has_admin_role(( SELECT auth.uid() AS uid), 'ops_admin'::text))))
  with check (((( SELECT (auth.jwt() ->> 'aal'::text)) = 'aal2'::text) AND (has_admin_role(( SELECT auth.uid() AS uid), 'super_admin'::text) OR has_admin_role(( SELECT auth.uid() AS uid), 'ops_admin'::text))));
create policy "Providers read own service areas" on public.provider_service_areas as PERMISSIVE for SELECT to authenticated
  using ((provider_id = ( SELECT auth.uid() AS uid)));
create policy "provider services owner manage" on public.provider_services as PERMISSIVE for ALL to public
  using ((provider_id = ( SELECT auth.uid() AS uid)))
  with check ((provider_id = ( SELECT auth.uid() AS uid)));
create policy "provider services public read" on public.provider_services as PERMISSIVE for SELECT to public
  using ((is_active = true));
create policy "reviews author read own" on public.reviews as PERMISSIVE for SELECT to authenticated
  using ((author_id = ( SELECT auth.uid() AS uid)));
create policy "reviews public read" on public.reviews as PERMISSIVE for SELECT to public
  using ((hidden_at IS NULL));
create policy "categories public read" on public.service_categories as PERMISSIVE for SELECT to public
  using (true);
create policy "tickets admin read" on public.support_tickets as PERMISSIVE for SELECT to public
  using (((user_role() = 'admin'::user_role) AND admin_has_permission('manage_tickets'::text)));
create policy "tickets admin update" on public.support_tickets as PERMISSIVE for UPDATE to public
  using (((user_role() = 'admin'::user_role) AND admin_has_permission('manage_tickets'::text)));
create policy "tickets owner" on public.support_tickets as PERMISSIVE for ALL to public
  using ((raised_by = ( SELECT auth.uid() AS uid)))
  with check ((raised_by = ( SELECT auth.uid() AS uid)));

grant execute on function public.admin_has_permission(text) to public, anon, authenticated, service_role;
grant execute on function public.user_role() to public, anon, authenticated, service_role;
grant execute on function public.has_admin_role(uuid, text) to anon, authenticated, service_role;
grant execute on function public.is_admin_user(uuid) to anon, authenticated, service_role;

commit;
