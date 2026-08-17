-- admin_permissions has no uniqueness on profile_id, and the live table holds two
-- byte-identical rows for the same admin (a63e224d…, inserted 2026-07-20 07:12:47
-- and 07:14:57 — the seed run twice). That is not merely redundant: it breaks
-- authorization outright.
--
-- admin_has_permission() reads each flag with a scalar subquery:
--
--     when permission = 'manage_kyc'
--       then (select can_manage_kyc from admin_permissions where profile_id = auth.uid())
--
-- With two matching rows that raises 21000, "more than one row returned by a
-- subquery used as an expression". The failure is not a denial — it aborts the
-- whole statement, and it does so inside every RLS policy that calls the
-- function: provider_documents, profiles, bookings, payments, audit_log,
-- support_tickets, analytics_events, provider_sensitive_details.
--
-- Reproduced as that admin:
--   set local role authenticated;
--   set local request.jwt.claims = '{"sub":"a63e224d-…","role":"authenticated"}';
--   select count(*) from public.provider_documents;
--   -- ERROR: 21000 ... CONTEXT: SQL function "admin_has_permission" statement 1
--
-- Visible symptom: the admin KYC screen showed no documents for a provider who
-- had uploaded them, because getProviderKyc discarded the error (fixed alongside
-- this migration).
--
-- Dedup keeps the oldest row per profile. Verified before writing this: the two
-- live rows are identical across all nine can_* columns, so the choice cannot
-- change anyone's privileges. The unique constraint is the part that matters —
-- it stops the seed, or any future upsert, from reintroducing the fault.
--
-- NOTE: this migration deliberately does not change any can_* value. The live
-- admin has every role in admin_user_roles but every flag false here; that
-- disagreement is a separate decision, not a data repair.

delete from public.admin_permissions a
where exists (
  select 1
    from public.admin_permissions b
   where b.profile_id = a.profile_id
     and (b.created_at, b.id) < (a.created_at, a.id)
);

alter table public.admin_permissions
  add constraint admin_permissions_profile_id_key unique (profile_id);

-- The duplicate's actual source. handle_new_admin (0007) fires on
-- `after insert or update of role on profiles` and guards its insert with
-- `on conflict (id) do nothing` — but `id` is the primary key, defaulted to a
-- fresh uuid on every call, so the guard can never fire. Re-running the seed, or
-- re-setting an existing admin's role, appends another row instead of doing
-- nothing. That is how a63e224d… ended up with two, two minutes apart.
--
-- This must land in the same migration as the constraint above: with the
-- constraint but the old guard, the trigger stops silently duplicating and
-- starts raising a unique violation, which would block every
-- `update profiles set role = 'admin'`. Re-point the guard at profile_id, the
-- column the uniqueness is actually about.
create or replace function public.handle_new_admin()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.role = 'admin' then
    insert into admin_permissions (profile_id, can_manage_admins)
    values (
      new.id,
      not exists (select 1 from profiles where role = 'admin' and id != new.id)
    )
    on conflict (profile_id) do nothing;
  end if;
  return new;
end;
$$;
