-- Admin assignment availability: right weekday, London time (audit #10).
--
-- availability_slots.weekday is 0 = Sunday (matching JS getDay(); see
-- matching-engine.ts bookingLocalSlot), but this used extract(isodow) - 1, i.e.
-- Monday = 0 — every booking was checked against the PREVIOUS day's hours. Times and
-- dates were also compared in UTC, so in BST a 09:30 booking was checked as 08:30.
-- A provider working Mondays 09:00-17:00 showed unavailable for Monday 09:30 (and
-- admin_assign_booking refused them) while Sunday-only providers passed. time_off and
-- the "jobs today" count had the same UTC-date problem.
--
-- Body identical to the live definition (20260904071917) except: target exposes
-- local_start/local_end in Europe/London, and the weekday, slot times, time_off dates
-- and day_load all use them. The TS matcher already does this (bookingLocalSlot).
--
-- PostGIS schema: live has postgis in `extensions` (relocated outside migrations), a
-- fresh replay has it in `public` (0001_schema.sql). With search_path '' the calls must
-- be qualified, so the schema is looked up at apply time and substituted for @postgis@.
-- Applied live 2026-11-14 with `extensions`; this form yields the identical function.

do $migration$
declare
  v_postgis text := (
    select n.nspname from pg_extension e join pg_namespace n on n.oid = e.extnamespace
    where e.extname = 'postgis'
  );
begin
execute replace($ddl$
create or replace function public.get_assignment_candidates(p_booking_id uuid)
returns table(provider_id uuid, full_name text, email text, rating numeric, completed_jobs bigint, cancellation_rate numeric, last_seen_at timestamp with time zone, earnings_pence bigint, is_available boolean, is_preferred boolean, training_eligible boolean, jobs_today bigint, last_job_ends_at timestamp with time zone, distance_km double precision, travel_radius_miles integer, sku_match boolean, repeat_jobs bigint)
language sql
stable security definer
set search_path to ''
as $function$
  with target as (
    select
      b.id,
      b.category_id,
      b.customer_id,
      b.service_sku_id,
      b.scheduled_at,
      b.ends_at,
      (b.scheduled_at at time zone 'Europe/London') as local_start,
      (b.ends_at at time zone 'Europe/London') as local_end,
      b.preferred_provider_id,
      upper(replace(a.postcode, ' ', '')) as postcode,
      a.lat,
      a.lng
    from public.bookings b
    join public.addresses a on a.id = b.address_id
    where b.id = p_booking_id
  ), provider_metrics as (
    select
      b.provider_id,
      count(*) filter (where b.status = 'completed') as completed_jobs,
      count(*) filter (where b.status = 'cancelled') as cancelled_jobs,
      count(*) filter (where b.status in ('completed', 'cancelled')) as terminal_jobs,
      coalesce(sum(b.total_pence) filter (where b.status = 'completed'), 0)::bigint as earnings_pence,
      count(*) filter (where b.status = 'completed' and b.customer_id = t.customer_id) as repeat_jobs
    from public.bookings b, target t
    where b.provider_id is not null
    group by b.provider_id
  ), day_load as (
    select
      b.provider_id,
      count(*) as jobs_today,
      max(b.ends_at) as last_job_ends_at
    from public.bookings b, target t
    where b.provider_id is not null
      and b.status <> 'cancelled'
      and b.id <> t.id
      and (b.scheduled_at at time zone 'Europe/London')::date = t.local_start::date
    group by b.provider_id
  )
  select distinct
    p.id,
    p.full_name,
    p.email,
    coalesce(p.rating_avg, 0)::numeric as rating,
    coalesce(pm.completed_jobs, 0) as completed_jobs,
    case when coalesce(pm.terminal_jobs, 0) = 0 then 0
      else round((pm.cancelled_jobs::numeric / pm.terminal_jobs::numeric) * 100, 2)
    end as cancellation_rate,
    p.last_seen_at,
    coalesce(pm.earnings_pence, 0),
    exists (
      select 1
      from public.availability_slots av
      where av.provider_id = p.id
        and av.weekday = extract(dow from t.local_start)::integer
        and t.local_start::time between av.start_time and av.end_time
        and t.local_end::date = t.local_start::date
        and t.local_end::time <= av.end_time
    )
    and not exists (
      select 1
      from public.time_off off_period
      where off_period.provider_id = p.id
        and off_period.start_date <= t.local_end::date
        and off_period.end_date >= t.local_start::date
    )
    and not public.provider_has_conflicting_booking(p.id, t.scheduled_at, t.ends_at, t.id) as is_available,
    (t.preferred_provider_id is not null and p.id = t.preferred_provider_id) as is_preferred,
    public.provider_is_training_eligible(p.id, t.category_id) as training_eligible,
    coalesce(dl.jobs_today, 0) as jobs_today,
    dl.last_job_ends_at,
    @postgis@.st_distancesphere(
      @postgis@.st_makepoint(pl.lng, pl.lat),
      @postgis@.st_makepoint(t.lng, t.lat)
    ) / 1000.0 as distance_km,
    p.travel_radius_miles,
    coalesce(ps.sku_id = t.service_sku_id, false) as sku_match,
    coalesce(pm.repeat_jobs, 0) as repeat_jobs
  from target t
  join public.provider_services ps
    on ps.category_id = t.category_id and ps.is_active
  join public.profiles p
    on p.id = ps.provider_id
   and p.role = 'provider'
   and p.kyc_status = 'approved'
   and p.registration_completed
   and not p.is_blocked
  join public.provider_service_areas psa
    on psa.provider_id = p.id
   and (psa.category_id is null or psa.category_id = t.category_id)
   and t.postcode like upper(replace(psa.postcode_pattern, ' ', '')) || '%'
  left join provider_metrics pm on pm.provider_id = p.id
  left join day_load dl on dl.provider_id = p.id
  left join public.provider_location pl on pl.provider_id = p.id
  where public.provider_is_training_eligible(p.id, t.category_id)
  order by
    (t.preferred_provider_id is not null and p.id = t.preferred_provider_id) desc,
    is_available desc,
    rating desc,
    completed_jobs desc,
    p.id;
$function$
$ddl$, '@postgis@', quote_ident(v_postgis));
end
$migration$;
