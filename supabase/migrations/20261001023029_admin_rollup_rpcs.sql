-- Applied to the live project 2026-10-01 via the Supabase MCP (version 20261001023029). Phase 2, Agent D.
-- Admin dashboard/analytics/promotions rollups pushed into SQL (roadmap #6, P-1).
-- Pattern follows public.get_admin_financial_dashboard (0021): SECURITY DEFINER,
-- service_role-only EXECUTE, explicit search_path. App-layer admin check stays in
-- requireAdminPermission(); these RPCs are unreachable from anon/authenticated.
-- Verified against packages/db/src/types/generated.ts on 2026-09-30:
--   bookings(created_at, status, total_pence, price_pence, promo_code_id,
--     preferred_provider_id, provider_id) — NO bookings.updated_at (audit H4).
--   payments(amount_pence, status, created_at, booking_id); profiles(role,
--     kyc_status, is_online, full_name, email); support_tickets(status);
--   promo_codes(id, discount_type, discount_value, max_redemptions,
--     redemption_count, expires_at).
-- Pence rule (audit H8): promo_codes.discount_value for type 'fixed' is stored in
-- PENCE (promotions/page.tsx converts £ × 100 on write). The SQL below MUST NOT
-- multiply by 100 again — it consumes discount_value as pence, mirroring
-- estimateDiscountPence() in apps/admin/lib/admin-promo-analytics.ts.
-- Rollback: drop function public.get_admin_dashboard_stats();
--   drop function public.get_admin_trend(int);
--   drop function public.get_admin_preference_metrics();
--   drop function public.get_admin_promo_stats(int);

-- ---------------------------------------------------------------------------
-- get_admin_dashboard_stats(): hero GMV / counts / liquidity (replaces the
-- unbounded today-payments/bookings reduce in app/(app)/page.tsx:105-106 and
-- the multi-read aggregate in lib/aggregate-dashboard-stats.ts).
-- total_count = number of bookings created today (liquidity base).
-- ---------------------------------------------------------------------------
create or replace function public.get_admin_dashboard_stats()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with bounds as (
    select date_trunc('day', now()) as today_start,
           date_trunc('day', now()) + interval '1 day' as tomorrow_start,
           date_trunc('day', now()) - interval '1 day' as yesterday_start
  ),
  today_bookings as (
    select b.id, b.created_at
    from public.bookings b, bounds
    where b.created_at >= bounds.today_start
      and b.created_at < bounds.tomorrow_start
  ),
  today_pay as (
    select coalesce(sum(p.amount_pence), 0)::bigint as gmv
    from public.payments p, bounds
    where p.status = 'succeeded'
      and p.created_at >= bounds.today_start
      and p.created_at < bounds.tomorrow_start
  ),
  yday_pay as (
    select coalesce(sum(p.amount_pence), 0)::bigint as gmv
    from public.payments p, bounds
    where p.status = 'succeeded'
      and p.created_at >= bounds.yesterday_start
      and p.created_at < bounds.today_start
  ),
  liquidity as (
    select h.hour,
           count(tb.id)::integer as bookings
    from (values (8), (10), (12), (14)) as h(hour)
    left join today_bookings tb
      on (tb.created_at at time zone 'UTC')::time >= make_time(h.hour, 0, 0)
     and (tb.created_at at time zone 'UTC')::time < make_time(h.hour + 2, 0, 0)
    group by h.hour
    order by h.hour
  )
  select jsonb_build_object(
    'grossVolumePence', (select gmv from today_pay),
    'grossVolumeChange', case
      when (select gmv from yday_pay) = 0 then
        case when (select gmv from today_pay) = 0 then 0 else null end
      else round((((select gmv from today_pay)::numeric - (select gmv from yday_pay))
             / (select gmv from yday_pay)) * 100)::integer
    end,
    'activeJobsCount', (select count(*)::integer from public.bookings
      where status in ('assigned', 'on_the_way', 'arrived', 'in_progress')),
    'openTicketsCount', (select count(*)::integer from public.support_tickets
      where status = 'open'),
    'pendingKycCount', (select count(*)::integer from public.profiles
      where role = 'provider' and kyc_status = 'pending'),
    'onlineProvidersCount', (select count(*)::integer from public.profiles
      where role = 'provider' and is_online = true),
    'liquidityData', coalesce((
      select jsonb_agg(jsonb_build_object(
        'hour', lpad(liquidity.hour::text, 2, '0') || ':00',
        'bookings', liquidity.bookings
      ) order by liquidity.hour)
      from liquidity
    ), '[]'::jsonb),
    'comparisonWindow', 'today_vs_yesterday',
    'generatedAt', now(),
    'total_count', (select count(*)::integer from today_bookings)
  );
$$;

revoke all on function public.get_admin_dashboard_stats() from public, anon, authenticated;
grant execute on function public.get_admin_dashboard_stats() to service_role;

-- ---------------------------------------------------------------------------
-- get_admin_trend(p_days): daily booking volume / completed GMV buckets
-- (replaces the 10k-row trendCap scan in app/(app)/analytics/page.tsx:106-111).
-- total_count = bookings in window. truncated is always false (no row cap).
-- ---------------------------------------------------------------------------
create or replace function public.get_admin_trend(p_days int default 14)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with params as (
    select greatest(1, least(coalesce(p_days, 14), 90)) as days
  ),
  series as (
    select ((date_trunc('day', now()) at time zone 'UTC')::date
            - ((select days from params) - 1 - g.n) * interval '1 day')::date as day
    from params, generate_series(0, (select days from params) - 1) as g(n)
  ),
  per_day as (
    select s.day,
           count(b.id)::integer as bookings,
           count(*) filter (where b.status = 'completed')::integer as completed,
           count(*) filter (where b.status in ('cancelled', 'unmatched'))::integer as cancelled,
           coalesce(sum(b.total_pence) filter (where b.status = 'completed'), 0)::bigint as gmv_pence
    from series s
    left join public.bookings b
      on (b.created_at at time zone 'UTC')::date = s.day
     -- Sargable lower bound: without it every call scans the whole bookings
     -- table (the date() expression on the column cannot use the index).
     and b.created_at >= (select min(day) from series)::timestamp at time zone 'UTC'
    group by s.day
  )
  select jsonb_build_object(
    'days', coalesce((
      select jsonb_agg(jsonb_build_object(
        'date', per_day.day::text,
        'label', to_char(per_day.day, 'DD/MM'),
        'bookings', per_day.bookings,
        'completed', per_day.completed,
        'cancelled', per_day.cancelled,
        'gmvPence', per_day.gmv_pence
      ) order by per_day.day)
      from per_day
    ), '[]'::jsonb),
    'totals', jsonb_build_object(
      'bookings', (select coalesce(sum(bookings), 0)::integer from per_day),
      'completed', (select coalesce(sum(completed), 0)::integer from per_day),
      'cancelled', (select coalesce(sum(cancelled), 0)::integer from per_day),
      'gmvPence', (select coalesce(sum(gmv_pence), 0)::bigint from per_day)
    ),
    'truncated', false,
    'total_count', (select coalesce(sum(bookings), 0)::integer from per_day)
  );
$$;

revoke all on function public.get_admin_trend(int) from public, anon, authenticated;
grant execute on function public.get_admin_trend(int) to service_role;

-- ---------------------------------------------------------------------------
-- get_admin_preference_metrics(): soft-preference KPIs (replaces the 10k-row
-- scan in lib/admin-bookings.ts getPreferenceMetrics).
-- total_count = bookings carrying a preference.
-- ---------------------------------------------------------------------------
create or replace function public.get_admin_preference_metrics()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with pref as (
    select id, status, preferred_provider_id, provider_id
    from public.bookings
    where preferred_provider_id is not null
  ),
  agg as (
    select count(*)::integer as with_preference,
           count(*) filter (where provider_id is null)::integer as pending,
           count(*) filter (where provider_id is not null
             and provider_id = preferred_provider_id)::integer as honored,
           count(*) filter (where provider_id is not null
             and provider_id <> preferred_provider_id)::integer as overridden,
           count(*) filter (where status = 'completed'
             and provider_id = preferred_provider_id)::integer as completed_honored,
           count(*) filter (where status = 'completed'
             and provider_id is not null
             and provider_id <> preferred_provider_id)::integer as completed_overridden,
           count(*) filter (where status = 'cancelled')::integer as cancelled_with_preference
    from pref
  )
  select jsonb_build_object(
    'withPreference', agg.with_preference,
    'pending', agg.pending,
    'honored', agg.honored,
    'overridden', agg.overridden,
    'honorRatePct', case
      when (agg.honored + agg.overridden) = 0 then null
      else round((agg.honored::numeric / (agg.honored + agg.overridden)) * 100)::integer
    end,
    'completedHonored', agg.completed_honored,
    'completedOverridden', agg.completed_overridden,
    'cancelledWithPreference', agg.cancelled_with_preference,
    'total_count', agg.with_preference
  )
  from agg;
$$;

revoke all on function public.get_admin_preference_metrics() from public, anon, authenticated;
grant execute on function public.get_admin_preference_metrics() to service_role;

-- ---------------------------------------------------------------------------
-- get_admin_promo_stats(p_days): per-code campaign rollup (replaces the
-- 5000-row JS rollup in app/(app)/promotions/page.tsx:139-148).
-- Discount semantics mirror estimateDiscountPence(); fixed discount_value is
-- PENCE (see H8 note above — no ×100 here).
-- total_count = promo-attributed bookings. last-Nd window uses UTC dates.
-- ---------------------------------------------------------------------------
create or replace function public.get_admin_promo_stats(p_days int default 14)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with params as (
    select greatest(1, least(coalesce(p_days, 14), 90)) as days
  ),
  cutoff as (
    select ((date_trunc('day', now()) at time zone 'UTC')::date
            - ((select days from params) - 1) * interval '1 day')::date as start_day
  ),
  per_booking as (
    select b.promo_code_id,
           b.status,
           b.total_pence,
           b.price_pence,
           (b.created_at at time zone 'UTC')::date as day,
           pc.discount_type,
           pc.discount_value
    from public.bookings b
    join public.promo_codes pc on pc.id = b.promo_code_id
    where b.promo_code_id is not null
  ),
  discounted as (
    select promo_code_id, status, total_pence, day,
           case
             when discount_type = 'fixed' then
               greatest(0, least(discount_value,
                 coalesce(price_pence, 0) + discount_value))
             when discount_type = 'percent'
               and discount_value > 0 and discount_value < 100 then
               greatest(0, round(coalesce(price_pence, 0)
                 / (1 - discount_value::numeric / 100))::bigint
                 - coalesce(price_pence, 0))
             else 0
           end::bigint as discount_pence
    from per_booking
  ),
  per_promo as (
    select pc.id as promo_id,
           count(d.promo_code_id)::integer as bookings,
           count(*) filter (where d.status = 'completed')::integer as completed,
           -- booking_status has no 'no_show' label (0001_schema.sql:12); an
           -- unknown enum literal here fails CREATE FUNCTION outright.
           count(*) filter (where d.status = 'cancelled')::integer as cancelled,
           coalesce(sum(d.total_pence) filter (where d.status = 'completed'), 0)::bigint as gmv_pence,
           coalesce(sum(d.discount_pence), 0)::bigint as estimated_discount_pence,
           count(*) filter (where d.day >= (select start_day from cutoff))::integer as last14d_bookings
    from public.promo_codes pc
    left join discounted d on d.promo_code_id = pc.id
    group by pc.id
  )
  select jsonb_build_object(
    'promos', coalesce((
      select jsonb_agg(jsonb_build_object(
        'promoId', per_promo.promo_id,
        'bookings', per_promo.bookings,
        'completed', per_promo.completed,
        'cancelled', per_promo.cancelled,
        'gmvPence', per_promo.gmv_pence,
        'estimatedDiscountPence', per_promo.estimated_discount_pence,
        'last14dBookings', per_promo.last14d_bookings
      ) order by per_promo.bookings desc, per_promo.gmv_pence desc)
      from per_promo
    ), '[]'::jsonb),
    'totals', jsonb_build_object(
      'promoBookings', (select coalesce(sum(bookings), 0)::integer from per_promo),
      'completed', (select coalesce(sum(completed), 0)::integer from per_promo),
      'cancelled', (select coalesce(sum(cancelled), 0)::integer from per_promo),
      'gmvPence', (select coalesce(sum(gmv_pence), 0)::bigint from per_promo),
      'estimatedDiscountPence',
        (select coalesce(sum(estimated_discount_pence), 0)::bigint from per_promo),
      'last14dBookings', (select coalesce(sum(last14d_bookings), 0)::integer from per_promo)
    ),
    'total_count', (select coalesce(sum(bookings), 0)::integer from per_promo)
  );
$$;

revoke all on function public.get_admin_promo_stats(int) from public, anon, authenticated;
grant execute on function public.get_admin_promo_stats(int) to service_role;
