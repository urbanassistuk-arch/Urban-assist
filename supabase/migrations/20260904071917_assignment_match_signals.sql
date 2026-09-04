-- Match signals for the admin assignment panel: distance from the booking address,
-- the provider's declared travel radius, exact-SKU match, and how often this customer
-- has used this provider before. Lets ops see the best-matched pro first instead of
-- guessing from a rating-sorted list.
--
-- Rebuilds get_assignment_candidates from its NEWEST definition (202608170001 --
-- hard training-eligibility filter). Four columns appended to the return table; every
-- caller (admin_assign_booking in 202608080007, the admin assignment engine) selects
-- named columns, so appending is safe. Return-type changes require drop-then-create.
-- No new WHERE clauses: out-of-range providers stay assignable (ops override); the
-- ranking and UI filter do the work.
--
-- search_path is '' inside the function, so every PostGIS call is public.-qualified.
--
-- ponytail: provider_location is the live GPS pin while a provider is en route and the
-- geocoded home postcode otherwise, so "distance" means last-known position. Add a
-- home lat/lng pair on profiles if ops reports noisy distances for future-dated jobs.

drop function if exists public.get_assignment_candidates(uuid);

create function public.get_assignment_candidates(p_booking_id uuid)
returns table (
  provider_id uuid,
  full_name text,
  email text,
  rating numeric,
  completed_jobs bigint,
  cancellation_rate numeric,
  last_seen_at timestamptz,
  earnings_pence bigint,
  is_available boolean,
  is_preferred boolean,
  training_eligible boolean,
  jobs_today bigint,
  last_job_ends_at timestamptz,
  distance_km double precision,
  travel_radius_miles integer,
  sku_match boolean,
  repeat_jobs bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  with target as (
    select
      b.id,
      b.category_id,
      b.customer_id,
      b.service_sku_id,
      b.scheduled_at,
      b.ends_at,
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
      and b.scheduled_at::date = t.scheduled_at::date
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
        and av.weekday = (extract(isodow from t.scheduled_at)::integer - 1)
        and t.scheduled_at::time between av.start_time and av.end_time
        and t.ends_at::date = t.scheduled_at::date
        and t.ends_at::time <= av.end_time
    )
    and not exists (
      select 1
      from public.time_off off_period
      where off_period.provider_id = p.id
        and off_period.start_date <= t.ends_at::date
        and off_period.end_date >= t.scheduled_at::date
    )
    and not public.provider_has_conflicting_booking(p.id, t.scheduled_at, t.ends_at, t.id) as is_available,
    (t.preferred_provider_id is not null and p.id = t.preferred_provider_id) as is_preferred,
    public.provider_is_training_eligible(p.id, t.category_id) as training_eligible,
    coalesce(dl.jobs_today, 0) as jobs_today,
    dl.last_job_ends_at,
    -- null when either side has no coordinates; st_makepoint(null, ...) propagates.
    public.st_distancesphere(
      public.st_makepoint(pl.lng, pl.lat),
      public.st_makepoint(t.lng, t.lat)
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
$$;

revoke all on function public.get_assignment_candidates(uuid) from public;
grant execute on function public.get_assignment_candidates(uuid) to service_role;
