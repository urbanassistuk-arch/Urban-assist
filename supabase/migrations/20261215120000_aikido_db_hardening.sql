-- Aikido scan 2026-12-15 — DB-level fixes verified against the live project.
--
-- 1. TRUNCATE ignores RLS. Supabase's default ACL left it granted to `authenticated`
--    on 28 public tables (payments, payouts, admin_user_roles, ...). No client role
--    ever needs it. Mirrored in seed.sql.
-- 2. Aikido 9.4: customers hold UPDATE(status) on chef_bookings and RLS WITH CHECK
--    admits status in (requested, quoted, confirmed, cancelled), so a direct
--    PostgREST call could move requested -> confirmed with no quote. The respond
--    route enforces the right transitions; this makes the DB enforce them too.
-- 3. Aikido 15: any authenticated user (customers too) could upload into the
--    provider_documents bucket. Restrict uploads to providers.

-- 1 ---------------------------------------------------------------------------
revoke truncate on all tables in schema public from anon, authenticated;

-- 2 ---------------------------------------------------------------------------
create or replace function public.guard_chef_booking_customer_transition()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- service_role (server routes, triage, admin service client) and admins are unrestricted.
  if coalesce(auth.role(), '') <> 'authenticated'
     or public.user_role() = 'admin'::public.user_role then
    return new;
  end if;

  if new.status is distinct from old.status then
    if not (
      (old.status = 'quoted' and new.status = 'confirmed' and old.quoted_price_pence is not null)
      or (old.status in ('requested', 'quoted') and new.status = 'cancelled')
    ) then
      raise exception 'chef booking transition % -> % not allowed', old.status, new.status
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

revoke execute on function public.guard_chef_booking_customer_transition() from public, anon, authenticated;

drop trigger if exists trg_guard_chef_booking_customer_transition on public.chef_bookings;
create trigger trg_guard_chef_booking_customer_transition
  before update on public.chef_bookings
  for each row execute function public.guard_chef_booking_customer_transition();

-- 3 ---------------------------------------------------------------------------
drop policy if exists "provider_documents provider upload" on storage.objects;
create policy "provider_documents provider upload" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'provider_documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.user_role()) = 'provider'::public.user_role
  );
