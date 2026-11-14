-- Cash commission receivable.
--
-- A card job keeps commission_bps at payout (claim_booking_payout). A cash job is paid
-- to the provider in hand and the platform recorded nothing: no revenue, no
-- receivable, and "cash collected" was the provider's own tap (20260826121108 notes
-- "there is no cash-commission collection path in this codebase").
--
-- This adds the receivable. Every cash booking that reaches 'completed' accrues what
-- the provider holds beyond their card-equivalent net, whether or not the provider
-- ever taps "cash collected" — completion is the event, not the tap.
--
-- Amount = cash collected − (price − commission), where cash collected is
-- total_pence − wallet_applied_pence. With no wallet credit that is commission + VAT:
-- on a card job the platform keeps both (payouts are on ex-VAT price_pence), so a
-- provider nets exactly the same on cash as on card and has no reason to push cash.
-- Wallet credit the customer spent reduces the cash in the provider's hand, so it
-- reduces the debt; if it exceeds commission + VAT the row is a credit (negative).
--
-- Forward-only by construction: the trigger fires on new transitions to 'completed',
-- so no historical cash job is charged. Collecting the balance is 20261116090100.

-- positive amount = provider owes the platform; negative = debt settled.
create table if not exists public.provider_ledger (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.profiles (id) on delete cascade,
  booking_id uuid references public.bookings (id) on delete set null,
  kind text not null check (kind in ('cash_commission', 'payout_offset', 'settlement', 'adjustment')),
  amount_pence integer not null check (amount_pence <> 0),
  note text,
  actor_user_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

-- One accrual per booking: a booking re-completed (admin reopen → complete) or a
-- replayed status write cannot charge twice.
create unique index if not exists provider_ledger_one_accrual_per_booking
  on public.provider_ledger (booking_id) where kind = 'cash_commission';
create index if not exists provider_ledger_provider_idx
  on public.provider_ledger (provider_id, created_at desc);

alter table public.provider_ledger enable row level security;
-- Service-role only (no policies). Providers read their balance through
-- /api/earnings/balance. Hosted Supabase auto-grants anon/authenticated on new tables.
revoke all on table public.provider_ledger from anon, authenticated;
grant all on table public.provider_ledger to service_role;

create or replace function public.accrue_cash_commission()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  owed integer;
begin
  if new.payment_method <> 'cash' or new.provider_id is null then
    return new;
  end if;
  -- A cash booking the customer ended up paying by card went through the payout
  -- pipeline, which already kept the commission.
  if exists (
    select 1 from public.payments
    where booking_id = new.id and method = 'card' and status = 'succeeded'
  ) then
    return new;
  end if;

  -- Cash in hand minus the card-equivalent net (same rate and rounding as
  -- payout_entitlement_pence on the same ex-VAT price).
  owed := (new.total_pence - coalesce(new.wallet_applied_pence, 0))
    - (new.price_pence - round(new.price_pence * public.commission_bps(new.category_id) / 10000.0)::integer);
  if owed <> 0 then
    insert into public.provider_ledger (provider_id, booking_id, kind, amount_pence)
    values (new.provider_id, new.id, 'cash_commission', owed)
    on conflict (booking_id) where kind = 'cash_commission' do nothing;
  end if;
  return new;
end;
$$;

revoke all on function public.accrue_cash_commission() from public, anon, authenticated;

drop trigger if exists bookings_accrue_cash_commission on public.bookings;
create trigger bookings_accrue_cash_commission
after update of status on public.bookings
for each row
when (old.status is distinct from new.status and new.status = 'completed')
execute function public.accrue_cash_commission();

-- Balance per provider, summed in SQL: a row-level read is capped by PostgREST
-- max-rows and would understate the total without an error.
create or replace function public.provider_ledger_balances(p_provider_id uuid default null)
returns table (provider_id uuid, full_name text, owed_pence bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select l.provider_id, max(p.full_name), sum(l.amount_pence)::bigint
  from public.provider_ledger l
  join public.profiles p on p.id = l.provider_id
  where p_provider_id is null or l.provider_id = p_provider_id
  group by l.provider_id;
$$;

revoke all on function public.provider_ledger_balances(uuid) from public, anon, authenticated;
grant execute on function public.provider_ledger_balances(uuid) to service_role;
