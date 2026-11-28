-- admin_permissions: every policy checked "is the caller a manager?" with
-- EXISTS (SELECT ... FROM admin_permissions ...) inside admin_permissions' own
-- policies, so any non-service-role read or write failed with 42P17 (infinite
-- recursion) — including a user reading their own row.
--
-- The table is legacy (authority moved to admin_user_roles in 202608170005; only
-- scripts/seed-admin.* write it, via service role). The app defines
-- can_manage_admins as super_admin (apps/admin/lib/admin-policy.ts), so check that
-- through has_admin_role(), a SECURITY DEFINER helper that does not re-enter this
-- table's RLS. The aal2 gate stays.

drop policy if exists "admin_permissions read" on public.admin_permissions;
drop policy if exists "admin_permissions super insert" on public.admin_permissions;
drop policy if exists "admin_permissions super update" on public.admin_permissions;
drop policy if exists "admin_permissions super delete" on public.admin_permissions;

create policy "admin_permissions read"
  on public.admin_permissions
  for select
  to authenticated
  using (
    profile_id = (select auth.uid())
    or (
      (((select auth.jwt()) ->> 'aal') = 'aal2')
      and (select public.has_admin_role((select auth.uid()), 'super_admin'::text))
    )
  );

create policy "admin_permissions super insert"
  on public.admin_permissions
  for insert
  to authenticated
  with check (
    (((select auth.jwt()) ->> 'aal') = 'aal2')
    and (select public.has_admin_role((select auth.uid()), 'super_admin'::text))
  );

create policy "admin_permissions super update"
  on public.admin_permissions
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

create policy "admin_permissions super delete"
  on public.admin_permissions
  for delete
  to authenticated
  using (
    (((select auth.jwt()) ->> 'aal') = 'aal2')
    and (select public.has_admin_role((select auth.uid()), 'super_admin'::text))
  );
