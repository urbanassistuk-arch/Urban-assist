-- Phase 4: Fix all auth_rls_initplan warnings, consolidate overlapping
-- multiple_permissive_policies per role/command while preserving exact access
-- semantics, and restrict internal RLS helper EXECUTE grants away from anon/PUBLIC.

-- ============================================================================
-- 1. Fix auth_rls_initplan & split FOR ALL overlaps on admin / outbox / audit tables
-- ============================================================================

-- audit.admin_action_logs
drop policy if exists "Admins can read audit logs" on audit.admin_action_logs;
create policy "Admins can read audit logs"
  on audit.admin_action_logs
  for select
  to authenticated
  using (
    (((select auth.jwt()) ->> 'aal') = 'aal2')
    and (select public.is_admin_user((select auth.uid())))
  );

-- public.admin_permissions (replace TO public FOR ALL + SELECT overlap)
drop policy if exists "admin_permissions super manage" on public.admin_permissions;
drop policy if exists "admin_permissions self read" on public.admin_permissions;
create policy "admin_permissions read"
  on public.admin_permissions
  for select
  to authenticated
  using (
    profile_id = (select auth.uid())
    or (
      (((select auth.jwt()) ->> 'aal') = 'aal2')
      and ((select public.user_role()) = 'admin'::public.user_role)
      and exists (
        select 1 from public.admin_permissions ap
        where ap.profile_id = (select auth.uid())
          and ap.can_manage_admins = true
      )
    )
  );
create policy "admin_permissions super insert"
  on public.admin_permissions
  for insert
  to authenticated
  with check (
    (((select auth.jwt()) ->> 'aal') = 'aal2')
    and ((select public.user_role()) = 'admin'::public.user_role)
    and exists (
      select 1 from public.admin_permissions ap
      where ap.profile_id = (select auth.uid())
        and ap.can_manage_admins = true
    )
  );
create policy "admin_permissions super update"
  on public.admin_permissions
  for update
  to authenticated
  using (
    (((select auth.jwt()) ->> 'aal') = 'aal2')
    and ((select public.user_role()) = 'admin'::public.user_role)
    and exists (
      select 1 from public.admin_permissions ap
      where ap.profile_id = (select auth.uid())
        and ap.can_manage_admins = true
    )
  )
  with check (
    (((select auth.jwt()) ->> 'aal') = 'aal2')
    and ((select public.user_role()) = 'admin'::public.user_role)
    and exists (
      select 1 from public.admin_permissions ap
      where ap.profile_id = (select auth.uid())
        and ap.can_manage_admins = true
    )
  );
create policy "admin_permissions super delete"
  on public.admin_permissions
  for delete
  to authenticated
  using (
    (((select auth.jwt()) ->> 'aal') = 'aal2')
    and ((select public.user_role()) = 'admin'::public.user_role)
    and exists (
      select 1 from public.admin_permissions ap
      where ap.profile_id = (select auth.uid())
        and ap.can_manage_admins = true
    )
  );

-- public.admin_roles (replace FOR ALL + SELECT overlap)
drop policy if exists "Super admins manage admin roles" on public.admin_roles;
drop policy if exists "Admins can read admin roles" on public.admin_roles;
create policy "Admins can read admin roles"
  on public.admin_roles
  for select
  to authenticated
  using (
    (((select auth.jwt()) ->> 'aal') = 'aal2')
    and (
      (select public.is_admin_user((select auth.uid())))
      or (select public.has_admin_role((select auth.uid()), 'super_admin'::text))
    )
  );
create policy "Super admins insert admin roles"
  on public.admin_roles
  for insert
  to authenticated
  with check (
    (((select auth.jwt()) ->> 'aal') = 'aal2')
    and (select public.has_admin_role((select auth.uid()), 'super_admin'::text))
  );
create policy "Super admins update admin roles"
  on public.admin_roles
  for update
  to authenticated
  using (
    (((select auth.jwt()) ->> 'aal') = 'aal2')
    and (select public.has_admin_role((select auth.uid()), 'super_admin'::text))
  )
  with check (
    (((select auth.jwt()) ->> 'aal') = 'aal2')
    and (select public.has_admin_role((select auth.uid()), 'super_admin'::text))
  );
create policy "Super admins delete admin roles"
  on public.admin_roles
  for delete
  to authenticated
  using (
    (((select auth.jwt()) ->> 'aal') = 'aal2')
    and (select public.has_admin_role((select auth.uid()), 'super_admin'::text))
  );

-- public.admin_user_roles (replace FOR ALL + SELECT overlap)
drop policy if exists "Super admins manage admin user roles" on public.admin_user_roles;
drop policy if exists "Admins can read own role memberships" on public.admin_user_roles;
create policy "Admins can read own role memberships"
  on public.admin_user_roles
  for select
  to authenticated
  using (
    user_id = (select auth.uid())
    or (
      (((select auth.jwt()) ->> 'aal') = 'aal2')
      and (select public.has_admin_role((select auth.uid()), 'super_admin'::text))
    )
  );
create policy "Super admins insert admin user roles"
  on public.admin_user_roles
  for insert
  to authenticated
  with check (
    (((select auth.jwt()) ->> 'aal') = 'aal2')
    and (select public.has_admin_role((select auth.uid()), 'super_admin'::text))
  );
create policy "Super admins update admin user roles"
  on public.admin_user_roles
  for update
  to authenticated
  using (
    (((select auth.jwt()) ->> 'aal') = 'aal2')
    and (select public.has_admin_role((select auth.uid()), 'super_admin'::text))
  )
  with check (
    (((select auth.jwt()) ->> 'aal') = 'aal2')
    and (select public.has_admin_role((select auth.uid()), 'super_admin'::text))
  );
create policy "Super admins delete admin user roles"
  on public.admin_user_roles
  for delete
  to authenticated
  using (
    (((select auth.jwt()) ->> 'aal') = 'aal2')
    and (select public.has_admin_role((select auth.uid()), 'super_admin'::text))
  );

-- public.booking_integration_outbox
drop policy if exists "Admins read booking integration outbox" on public.booking_integration_outbox;
create policy "Admins read booking integration outbox"
  on public.booking_integration_outbox
  for select
  to authenticated
  using (
    (((select auth.jwt()) ->> 'aal') = 'aal2')
    and (select public.is_admin_user((select auth.uid())))
  );

-- public.booking_status_logs
drop policy if exists "Admins read booking status logs" on public.booking_status_logs;
create policy "Admins read booking status logs"
  on public.booking_status_logs
  for select
  to authenticated
  using (
    (((select auth.jwt()) ->> 'aal') = 'aal2')
    and (select public.is_admin_user((select auth.uid())))
  );

-- public.notification_delivery_outbox
drop policy if exists "Admins read notification delivery outbox" on public.notification_delivery_outbox;
create policy "Admins read notification delivery outbox"
  on public.notification_delivery_outbox
  for select
  to authenticated
  using (
    (((select auth.jwt()) ->> 'aal') = 'aal2')
    and (select public.is_admin_user((select auth.uid())))
  );

-- public.otp_verifications
drop policy if exists "Admins read OTP verification state" on public.otp_verifications;
create policy "Admins read OTP verification state"
  on public.otp_verifications
  for select
  to authenticated
  using (
    (((select auth.jwt()) ->> 'aal') = 'aal2')
    and (select public.is_admin_user((select auth.uid())))
  );

-- public.provider_admin_notes
drop policy if exists "Provider staff read internal notes" on public.provider_admin_notes;
create policy "Provider staff read internal notes"
  on public.provider_admin_notes
  for select
  to authenticated
  using (
    (((select auth.jwt()) ->> 'aal') = 'aal2')
    and (
      (select public.has_admin_role((select auth.uid()), 'super_admin'::text))
      or (select public.has_admin_role((select auth.uid()), 'ops_admin'::text))
      or (select public.has_admin_role((select auth.uid()), 'support_agent'::text))
    )
  );

-- ============================================================================
-- 2. Narrow TO public -> TO authenticated & consolidate operational tables
-- ============================================================================

-- public.addresses (replace FOR ALL TO public + SELECT TO authenticated)
drop policy if exists "owner addresses" on public.addresses;
drop policy if exists "addresses booking provider read" on public.addresses;
create policy "addresses read"
  on public.addresses
  for select
  to authenticated
  using (
    profile_id = (select auth.uid())
    or public.user_serves_address(id)
  );
create policy "addresses owner insert"
  on public.addresses
  for insert
  to authenticated
  with check (profile_id = (select auth.uid()));
create policy "addresses owner update"
  on public.addresses
  for update
  to authenticated
  using (profile_id = (select auth.uid()))
  with check (profile_id = (select auth.uid()));
create policy "addresses owner delete"
  on public.addresses
  for delete
  to authenticated
  using (profile_id = (select auth.uid()));

-- public.analytics_events
drop policy if exists "analytics insert any auth" on public.analytics_events;
drop policy if exists "analytics admin read" on public.analytics_events;
create policy "analytics insert any auth"
  on public.analytics_events
  for insert
  to authenticated
  with check ((select auth.uid()) is not null);
create policy "analytics admin read"
  on public.analytics_events
  for select
  to authenticated
  using (
    ((select public.user_role()) = 'admin'::public.user_role)
    and (select public.admin_has_permission('view_audit_log'::text))
  );

-- public.audit_log
drop policy if exists "audit_log service_insert" on public.audit_log;
drop policy if exists "audit_log admin read" on public.audit_log;
create policy "audit_log service_insert"
  on public.audit_log
  for insert
  to service_role
  with check ((select auth.role()) = 'service_role'::text);
create policy "audit_log admin read"
  on public.audit_log
  for select
  to authenticated
  using (
    ((select public.user_role()) = 'admin'::public.user_role)
    and (select public.admin_has_permission('view_audit_log'::text))
  );

-- public.availability_slots
drop policy if exists "availability owner" on public.availability_slots;
create policy "availability owner"
  on public.availability_slots
  for all
  to authenticated
  using (provider_id = (select auth.uid()))
  with check (provider_id = (select auth.uid()));

-- public.booking_offers (consolidate customer + provider SELECT)
drop policy if exists "offers customer read" on public.booking_offers;
drop policy if exists "offers provider read" on public.booking_offers;
create policy "booking_offers participant read"
  on public.booking_offers
  for select
  to authenticated
  using (
    provider_id = (select auth.uid())
    or exists (
      select 1 from public.bookings b
      where b.id = booking_offers.booking_id
        and b.customer_id = (select auth.uid())
    )
  );

-- public.booking_start_codes
drop policy if exists "start code customer read" on public.booking_start_codes;
create policy "start code customer read"
  on public.booking_start_codes
  for select
  to authenticated
  using (customer_id = (select auth.uid()));

-- public.bookings (consolidate 4 SELECT policies & 2 UPDATE policies)
drop policy if exists "booking admin read" on public.bookings;
drop policy if exists "booking customer read" on public.bookings;
drop policy if exists "booking offered provider read" on public.bookings;
drop policy if exists "booking provider read" on public.bookings;
drop policy if exists "booking customer update" on public.bookings;
drop policy if exists "booking provider update" on public.bookings;
create policy "bookings read"
  on public.bookings
  for select
  to authenticated
  using (
    customer_id = (select auth.uid())
    or provider_id = (select auth.uid())
    or public.user_has_offer_on_booking(id)
    or (
      ((select public.user_role()) = 'admin'::public.user_role)
      and (select public.admin_has_permission('manage_bookings'::text))
    )
  );
create policy "bookings participant update"
  on public.bookings
  for update
  to authenticated
  using (
    customer_id = (select auth.uid())
    or provider_id = (select auth.uid())
  );

-- public.chef_bookings (consolidate INSERT, SELECT, UPDATE)
drop policy if exists "chef_bookings customer insert" on public.chef_bookings;
drop policy if exists "chef_bookings admin read" on public.chef_bookings;
drop policy if exists "chef_bookings customer read" on public.chef_bookings;
drop policy if exists "chef_bookings admin update" on public.chef_bookings;
drop policy if exists "chef_bookings customer respond" on public.chef_bookings;
create policy "chef_bookings customer insert"
  on public.chef_bookings
  for insert
  to authenticated
  with check (customer_id = (select auth.uid()));
create policy "chef_bookings read"
  on public.chef_bookings
  for select
  to authenticated
  using (
    customer_id = (select auth.uid())
    or (
      ((select public.user_role()) = 'admin'::public.user_role)
      and (select public.admin_has_permission('manage_bookings'::text))
    )
  );
create policy "chef_bookings update"
  on public.chef_bookings
  for update
  to authenticated
  using (
    (
      ((select public.user_role()) = 'admin'::public.user_role)
      and (select public.admin_has_permission('manage_bookings'::text))
    )
    or (
      customer_id = (select auth.uid())
      and status = any (array['requested'::text, 'quoted'::text])
    )
  )
  with check (
    (
      ((select public.user_role()) = 'admin'::public.user_role)
      and (select public.admin_has_permission('manage_bookings'::text))
    )
    or (
      customer_id = (select auth.uid())
      and status = any (array['requested'::text, 'quoted'::text, 'confirmed'::text, 'cancelled'::text])
    )
  );

-- public.chef_reviews (fix bare auth.uid() & consolidate SELECT)
drop policy if exists "chef_reviews admin read" on public.chef_reviews;
drop policy if exists "chef_reviews author read" on public.chef_reviews;
create policy "chef_reviews read"
  on public.chef_reviews
  for select
  to authenticated
  using (
    author_id = (select auth.uid())
    or (
      ((select public.user_role()) = 'admin'::public.user_role)
      and (select public.admin_has_permission('manage_bookings'::text))
    )
  );

-- public.favorites, fcm_tokens, referrals, time_off, payouts
drop policy if exists "favorites owner" on public.favorites;
create policy "favorites owner"
  on public.favorites
  for all
  to authenticated
  using (customer_id = (select auth.uid()))
  with check (customer_id = (select auth.uid()));

drop policy if exists "fcm tokens owner" on public.fcm_tokens;
create policy "fcm tokens owner"
  on public.fcm_tokens
  for all
  to authenticated
  using (profile_id = (select auth.uid()))
  with check (profile_id = (select auth.uid()));

drop policy if exists "referrals owner read" on public.referrals;
create policy "referrals owner read"
  on public.referrals
  for select
  to authenticated
  using (owner_id = (select auth.uid()));

drop policy if exists "time_off owner" on public.time_off;
create policy "time_off owner"
  on public.time_off
  for all
  to authenticated
  using (provider_id = (select auth.uid()))
  with check (provider_id = (select auth.uid()));

drop policy if exists "payouts provider read" on public.payouts;
create policy "payouts provider read"
  on public.payouts
  for select
  to authenticated
  using (provider_id = (select auth.uid()));

-- public.payments (consolidate 3 SELECT policies)
drop policy if exists "payments admin read" on public.payments;
drop policy if exists "payments customer read" on public.payments;
drop policy if exists "payments provider read" on public.payments;
create policy "payments read"
  on public.payments
  for select
  to authenticated
  using (
    exists (
      select 1 from public.bookings b
      where b.id = payments.booking_id
        and (
          b.customer_id = (select auth.uid())
          or b.provider_id = (select auth.uid())
        )
    )
    or (
      ((select public.user_role()) = 'admin'::public.user_role)
      and (select public.admin_has_permission('manage_payments'::text))
    )
  );

-- public.profiles (split clean anon provider read vs single authenticated SELECT)
drop policy if exists "insert own profile" on public.profiles;
drop policy if exists "read own profile" on public.profiles;
drop policy if exists "read provider public fields" on public.profiles;
drop policy if exists "update own profile" on public.profiles;
create policy "insert own profile"
  on public.profiles
  for insert
  to authenticated
  with check (id = (select auth.uid()));
create policy "profiles anon public read"
  on public.profiles
  for select
  to anon
  using (role = 'provider'::public.user_role);
create policy "profiles authenticated read"
  on public.profiles
  for select
  to authenticated
  using (
    role = 'provider'::public.user_role
    or id = (select auth.uid())
    or (
      ((select public.user_role()) = 'admin'::public.user_role)
      and (
        (select public.admin_has_permission('manage_users'::text))
        or (select public.admin_has_permission('manage_providers'::text))
        or (select public.admin_has_permission('manage_kyc'::text))
        or (select public.admin_has_permission('manage_admins'::text))
      )
    )
  );
create policy "update own profile"
  on public.profiles
  for update
  to authenticated
  using (id = (select auth.uid()));

-- public.provider_documents (replace FOR ALL TO public + SELECT overlap)
drop policy if exists "kyc docs owner" on public.provider_documents;
drop policy if exists "kyc docs admin read" on public.provider_documents;
create policy "kyc docs read"
  on public.provider_documents
  for select
  to authenticated
  using (
    provider_id = (select auth.uid())
    or (
      ((select public.user_role()) = 'admin'::public.user_role)
      and (select public.admin_has_permission('manage_kyc'::text))
    )
  );
create policy "kyc docs owner insert"
  on public.provider_documents
  for insert
  to authenticated
  with check (provider_id = (select auth.uid()));
create policy "kyc docs owner update"
  on public.provider_documents
  for update
  to authenticated
  using (provider_id = (select auth.uid()))
  with check (provider_id = (select auth.uid()));
create policy "kyc docs owner delete"
  on public.provider_documents
  for delete
  to authenticated
  using (provider_id = (select auth.uid()));

-- public.provider_location (replace FOR ALL TO public + SELECT overlap)
drop policy if exists "provider location self" on public.provider_location;
drop policy if exists "provider location matched customer" on public.provider_location;
create policy "provider location read"
  on public.provider_location
  for select
  to authenticated
  using (
    provider_id = (select auth.uid())
    or exists (
      select 1 from public.bookings b
      where b.provider_id = provider_location.provider_id
        and b.customer_id = (select auth.uid())
        and b.status = any (array[
          'assigned'::public.booking_status,
          'on_the_way'::public.booking_status,
          'arrived'::public.booking_status,
          'in_progress'::public.booking_status
        ])
    )
  );
create policy "provider location self insert"
  on public.provider_location
  for insert
  to authenticated
  with check (provider_id = (select auth.uid()));
create policy "provider location self update"
  on public.provider_location
  for update
  to authenticated
  using (provider_id = (select auth.uid()))
  with check (provider_id = (select auth.uid()));
create policy "provider location self delete"
  on public.provider_location
  for delete
  to authenticated
  using (provider_id = (select auth.uid()));

-- public.provider_sensitive_details
drop policy if exists "provider sensitive details owner read" on public.provider_sensitive_details;
drop policy if exists "provider sensitive details owner update" on public.provider_sensitive_details;
create policy "provider sensitive details owner read"
  on public.provider_sensitive_details
  for select
  to authenticated
  using (
    provider_id = (select auth.uid())
    or (
      ((select public.user_role()) = 'admin'::public.user_role)
      and (
        (select public.admin_has_permission('manage_kyc'::text))
        or (select public.admin_has_permission('manage_providers'::text))
        or (select public.admin_has_permission('manage_payments'::text))
      )
    )
  );
create policy "provider sensitive details owner update"
  on public.provider_sensitive_details
  for update
  to authenticated
  using (provider_id = (select auth.uid()));

-- public.provider_service_areas (split admin FOR ALL + provider SELECT)
drop policy if exists "Admins manage provider service areas" on public.provider_service_areas;
drop policy if exists "Providers read own service areas" on public.provider_service_areas;
create policy "provider service areas read"
  on public.provider_service_areas
  for select
  to authenticated
  using (
    provider_id = (select auth.uid())
    or (
      (((select auth.jwt()) ->> 'aal') = 'aal2')
      and (
        (select public.has_admin_role((select auth.uid()), 'super_admin'::text))
        or (select public.has_admin_role((select auth.uid()), 'ops_admin'::text))
      )
    )
  );
create policy "Admins insert provider service areas"
  on public.provider_service_areas
  for insert
  to authenticated
  with check (
    (((select auth.jwt()) ->> 'aal') = 'aal2')
    and (
      (select public.has_admin_role((select auth.uid()), 'super_admin'::text))
      or (select public.has_admin_role((select auth.uid()), 'ops_admin'::text))
    )
  );
create policy "Admins update provider service areas"
  on public.provider_service_areas
  for update
  to authenticated
  using (
    (((select auth.jwt()) ->> 'aal') = 'aal2')
    and (
      (select public.has_admin_role((select auth.uid()), 'super_admin'::text))
      or (select public.has_admin_role((select auth.uid()), 'ops_admin'::text))
    )
  )
  with check (
    (((select auth.jwt()) ->> 'aal') = 'aal2')
    and (
      (select public.has_admin_role((select auth.uid()), 'super_admin'::text))
      or (select public.has_admin_role((select auth.uid()), 'ops_admin'::text))
    )
  );
create policy "Admins delete provider service areas"
  on public.provider_service_areas
  for delete
  to authenticated
  using (
    (((select auth.jwt()) ->> 'aal') = 'aal2')
    and (
      (select public.has_admin_role((select auth.uid()), 'super_admin'::text))
      or (select public.has_admin_role((select auth.uid()), 'ops_admin'::text))
    )
  );

-- public.provider_services (anon active read + single authenticated SELECT + owner writes)
drop policy if exists "provider services owner manage" on public.provider_services;
drop policy if exists "provider services public read" on public.provider_services;
create policy "provider services anon read"
  on public.provider_services
  for select
  to anon
  using (is_active = true);
create policy "provider services authenticated read"
  on public.provider_services
  for select
  to authenticated
  using (
    is_active = true
    or provider_id = (select auth.uid())
  );
create policy "provider services owner insert"
  on public.provider_services
  for insert
  to authenticated
  with check (provider_id = (select auth.uid()));
create policy "provider services owner update"
  on public.provider_services
  for update
  to authenticated
  using (provider_id = (select auth.uid()))
  with check (provider_id = (select auth.uid()));
create policy "provider services owner delete"
  on public.provider_services
  for delete
  to authenticated
  using (provider_id = (select auth.uid()));

-- public.reviews (anon visible read + single authenticated SELECT)
drop policy if exists "reviews author read own" on public.reviews;
drop policy if exists "reviews public read" on public.reviews;
create policy "reviews anon read"
  on public.reviews
  for select
  to anon
  using (hidden_at is null);
create policy "reviews authenticated read"
  on public.reviews
  for select
  to authenticated
  using (
    hidden_at is null
    or author_id = (select auth.uid())
  );

-- public.service_categories
drop policy if exists "categories public read" on public.service_categories;
create policy "categories public read"
  on public.service_categories
  for select
  to anon, authenticated
  using (true);

-- public.support_tickets (split owner FOR ALL + consolidate admin policies)
drop policy if exists "tickets owner" on public.support_tickets;
drop policy if exists "tickets admin read" on public.support_tickets;
drop policy if exists "tickets admin update" on public.support_tickets;
create policy "tickets read"
  on public.support_tickets
  for select
  to authenticated
  using (
    raised_by = (select auth.uid())
    or (
      ((select public.user_role()) = 'admin'::public.user_role)
      and (select public.admin_has_permission('manage_tickets'::text))
    )
  );
create policy "tickets owner insert"
  on public.support_tickets
  for insert
  to authenticated
  with check (raised_by = (select auth.uid()));
create policy "tickets update"
  on public.support_tickets
  for update
  to authenticated
  using (
    raised_by = (select auth.uid())
    or (
      ((select public.user_role()) = 'admin'::public.user_role)
      and (select public.admin_has_permission('manage_tickets'::text))
    )
  )
  with check (
    raised_by = (select auth.uid())
    or (
      ((select public.user_role()) = 'admin'::public.user_role)
      and (select public.admin_has_permission('manage_tickets'::text))
    )
  );
create policy "tickets owner delete"
  on public.support_tickets
  for delete
  to authenticated
  using (raised_by = (select auth.uid()));

-- ============================================================================
-- 3. Restrict internal SECURITY DEFINER RLS helpers away from PUBLIC and anon
--    while keeping authenticated (and service_role) intact for RLS & middleware.
-- ============================================================================
revoke execute on function public.admin_has_permission(text) from public, anon;
grant execute on function public.admin_has_permission(text) to authenticated, service_role;

revoke execute on function public.has_admin_role(uuid, text) from public, anon;
grant execute on function public.has_admin_role(uuid, text) to authenticated, service_role;

revoke execute on function public.is_admin_user(uuid) from public, anon;
grant execute on function public.is_admin_user(uuid) to authenticated, service_role;

revoke execute on function public.user_role() from public, anon;
grant execute on function public.user_role() to authenticated, service_role;
