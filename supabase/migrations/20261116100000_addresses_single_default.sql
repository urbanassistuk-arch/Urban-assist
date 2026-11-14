-- One default address per profile.
--
-- The address form inserts every new address with is_default = true and nothing ever
-- cleared the previous one, so a customer with two addresses had two "(Default)" rows
-- and checkout pre-selected whichever sorted first. The newest default wins: that is
-- what the form means (the address just added is the one being booked).

-- 1. Existing duplicates: keep the newest default per profile.
update public.addresses a
set is_default = false
where a.is_default
  and exists (
    select 1 from public.addresses b
    where b.profile_id = a.profile_id
      and b.is_default
      and (b.created_at, b.id) > (a.created_at, a.id)
  );

-- 2. Setting a default clears the others. BEFORE, so the unique index below never
--    sees two defaults. The inner update sets is_default = false, which the WHEN
--    clause excludes, so it cannot recurse.
create or replace function public.addresses_single_default()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.addresses
  set is_default = false
  where profile_id = new.profile_id
    and is_default
    and id is distinct from new.id;
  return new;
end;
$$;

revoke all on function public.addresses_single_default() from public, anon, authenticated;

drop trigger if exists addresses_single_default_ins on public.addresses;
create trigger addresses_single_default_ins
before insert on public.addresses
for each row
when (new.is_default)
execute function public.addresses_single_default();

drop trigger if exists addresses_single_default_upd on public.addresses;
create trigger addresses_single_default_upd
before update of is_default on public.addresses
for each row
when (new.is_default and not old.is_default)
execute function public.addresses_single_default();

-- 3. And the database refuses a second one outright.
create unique index if not exists addresses_one_default_per_profile
  on public.addresses (profile_id) where is_default;
