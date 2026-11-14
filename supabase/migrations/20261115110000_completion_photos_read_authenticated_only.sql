-- Scope "completion_photos participants read" back to authenticated (regression from
-- 20261114090000).
--
-- 0017 created this policy `for select to authenticated`; by the time 20261114090000
-- rewrote it (to require aal2 for the admin branch) the live policy applied to `public`,
-- and the rewrite kept that. Every SELECT policy on storage.objects is OR-ed for the
-- caller's role, so anon now evaluated this one too, including its subquery on
-- public.bookings, which anon cannot read: anon storage listing of the PUBLIC avatars
-- bucket failed with "permission denied for table bookings" (storage.db.test.ts).
-- Postgres does not promise to short-circuit `auth.role() = 'authenticated'` first.

alter policy "completion_photos participants read" on storage.objects to authenticated;

-- Same shape: an admin-only SELECT policy open to `public` makes every anon listing run
-- user_role()/admin_has_permission(). Admins are always authenticated.
alter policy "provider_documents admin read" on storage.objects to authenticated;
