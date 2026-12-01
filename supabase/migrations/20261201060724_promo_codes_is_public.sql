-- Separate public listing on customer /account from general is_active checkout
-- eligibility so targeted/VIP/referral codes cannot be enumerated by all signed-in users.
alter table public.promo_codes
  add column if not exists is_public boolean not null default false;

-- Backfill promos intentionally showcased on the home banner as public.
update public.promo_codes
set is_public = true
where show_on_home = true
  and is_public = false;

create index if not exists promo_codes_public_active_idx
  on public.promo_codes (created_at desc)
  where is_active = true
    and is_public = true;
