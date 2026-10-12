-- PR12 (admin 16-module plan, phase 5 — modules 9 and 5).
--
-- The dashboard's numbers were a one-day Redis blob; nothing kept history, so
-- "this month vs last" and any period report were impossible. daily_metrics
-- is one row per UK calendar day, upserted by compute_daily_metrics(), which
-- the existing daily aggregate cron (and the Sync button) call for yesterday
-- and today-so-far. Definitions match the finance dashboard: commission is
-- price minus the commission-net transfer on completed CARD bookings.

create table if not exists public.daily_metrics (
  day date primary key,
  bookings_created integer not null default 0,
  bookings_completed integer not null default 0,
  bookings_cancelled integer not null default 0,
  gmv_pence bigint not null default 0,
  commission_pence bigint not null default 0,
  refunds_pence bigint not null default 0,
  signups_customer integer not null default 0,
  signups_provider integer not null default 0,
  active_customers integer not null default 0,
  active_providers integer not null default 0,
  tickets_opened integer not null default 0,
  computed_at timestamptz not null default now()
);

alter table public.daily_metrics enable row level security;

revoke all on table public.daily_metrics from anon, authenticated;
grant all on table public.daily_metrics to service_role;

-- A UK calendar day as a [start, end) UTC window. BST/GMT handled by Postgres.
create or replace function public.london_day_bounds(p_day date, out day_start timestamptz, out day_end timestamptz)
language sql
immutable
set search_path = ''
as $$
  select
    (p_day::timestamp) at time zone 'Europe/London',
    ((p_day + 1)::timestamp) at time zone 'Europe/London';
$$;

revoke all on function public.london_day_bounds(date) from public, anon, authenticated;

create or replace function public.compute_daily_metrics(p_day date)
returns public.daily_metrics
language plpgsql
security definer
set search_path = ''
as $$
declare
  b record;
  row public.daily_metrics;
begin
  select * into b from public.london_day_bounds(p_day);

  insert into public.daily_metrics as m (
    day, bookings_created, bookings_completed, bookings_cancelled, gmv_pence, commission_pence,
    refunds_pence, signups_customer, signups_provider, active_customers, active_providers,
    tickets_opened, computed_at
  )
  select
    p_day,
    (select count(*) from public.bookings where created_at >= b.day_start and created_at < b.day_end),
    (select count(*) from public.bookings where status = 'completed' and completed_at >= b.day_start and completed_at < b.day_end),
    (select count(*) from public.bookings where status in ('cancelled', 'unmatched') and cancelled_at >= b.day_start and cancelled_at < b.day_end),
    (select coalesce(sum(total_pence), 0) from public.bookings
       where status = 'completed' and completed_at >= b.day_start and completed_at < b.day_end),
    (select coalesce(sum(price_pence - (price_pence - round(price_pence * public.commission_bps(category_id) / 10000.0)::integer)), 0)
       from public.bookings
       where status = 'completed' and payment_method = 'card'
         and completed_at >= b.day_start and completed_at < b.day_end),
    (select coalesce(sum(amount_pence), 0) from public.refunds where created_at >= b.day_start and created_at < b.day_end),
    (select count(*) from public.profiles where role = 'customer' and created_at >= b.day_start and created_at < b.day_end),
    (select count(*) from public.profiles where role = 'provider' and created_at >= b.day_start and created_at < b.day_end),
    (select count(distinct customer_id) from public.bookings where created_at >= b.day_start and created_at < b.day_end),
    (select count(distinct provider_id) from public.bookings
       where provider_id is not null and status = 'completed' and completed_at >= b.day_start and completed_at < b.day_end),
    (select count(*) from public.support_tickets where created_at >= b.day_start and created_at < b.day_end),
    now()
  on conflict (day) do update set
    bookings_created = excluded.bookings_created,
    bookings_completed = excluded.bookings_completed,
    bookings_cancelled = excluded.bookings_cancelled,
    gmv_pence = excluded.gmv_pence,
    commission_pence = excluded.commission_pence,
    refunds_pence = excluded.refunds_pence,
    signups_customer = excluded.signups_customer,
    signups_provider = excluded.signups_provider,
    active_customers = excluded.active_customers,
    active_providers = excluded.active_providers,
    tickets_opened = excluded.tickets_opened,
    computed_at = excluded.computed_at
  returning m.* into row;

  return row;
end;
$$;

revoke all on function public.compute_daily_metrics(date) from public, anon, authenticated;
grant execute on function public.compute_daily_metrics(date) to service_role;

create or replace function public.get_daily_metrics(p_from date, p_to date)
returns setof public.daily_metrics
language sql
stable
security definer
set search_path = ''
as $$
  select * from public.daily_metrics
  where day >= p_from and day <= p_to
  order by day;
$$;

revoke all on function public.get_daily_metrics(date, date) from public, anon, authenticated;
grant execute on function public.get_daily_metrics(date, date) to service_role;
