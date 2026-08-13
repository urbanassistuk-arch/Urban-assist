-- Workload hints for the admin assignment panel: how many jobs a candidate already
-- has on the booking's day, and when their last job that day ends. Lets ops avoid
-- overloading one provider without opening each schedule.
--
-- Rebuilds get_assignment_candidates from its NEWEST definition (202608080005 --
-- duration-aware availability, gated-training eligibility). Two columns appended to
-- the return table; every caller (admin_assign_booking in 202608080007, the accept
-- guard in 202608080002) selects named columns from plpgsql, so appending is safe.
-- Return-type changes require drop-then-create.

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
  last_job_ends_at timestamptz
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
      b.scheduled_at,
      b.ends_at,
      b.preferred_provider_id,
      upper(replace(a.postcode, ' ', '')) as postcode
    from public.bookings b
    join public.addresses a on a.id = b.address_id
    where b.id = p_booking_id
  ), provider_metrics as (
    select
      b.provider_id,
      count(*) filter (where b.status = 'completed') as completed_jobs,
      count(*) filter (where b.status = 'cancelled') as cancelled_jobs,
      count(*) filter (where b.status in ('completed', 'cancelled')) as terminal_jobs,
      coalesce(sum(b.total_pence) filter (where b.status = 'completed'), 0)::bigint as earnings_pence
    from public.bookings b
    where b.provider_id is not null
    group by b.provider_id
  ), day_load as (
    -- ponytail: same-calendar-date bucket, not a rolling window. Good enough for an
    -- ops hint; make it timezone/shift-aware if overnight jobs become common.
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
        -- The whole job must fit inside the declared shift, not just its start. A job
        -- crossing midnight can never fit a single weekday slot, so requiring the same
        -- date also excludes it -- deliberately conservative.
        and t.ends_at::date = t.scheduled_at::date
        and t.ends_at::time <= av.end_time
    )
    and not exists (
      select 1
      from public.time_off off_period
      where off_period.provider_id = p.id
        -- Date-range overlap against the job's whole span, so a job running into a
        -- time-off day is excluded.
        and off_period.start_date <= t.ends_at::date
        and off_period.end_date >= t.scheduled_at::date
    )
    and not public.provider_has_conflicting_booking(p.id, t.scheduled_at, t.ends_at, t.id) as is_available,
    (t.preferred_provider_id is not null and p.id = t.preferred_provider_id) as is_preferred,
    (
      not exists (
        select 1 from public.training_items ti
        where ti.category_id = t.category_id
          and ti.is_active
          and ti.gates_category
      )
      or not exists (
        select 1 from public.training_items ti
        where ti.category_id = t.category_id
          and ti.is_active
          and ti.gates_category
          and not exists (
            select 1 from public.provider_training_completions ptc
            where ptc.provider_id = p.id
              and ptc.item_id = ti.id
              and (
                ti.pass_score is null
                or (ptc.score is not null and ptc.score >= ti.pass_score)
              )
          )
      )
    ) as training_eligible,
    coalesce(dl.jobs_today, 0) as jobs_today,
    dl.last_job_ends_at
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
  order by
    training_eligible desc,
    (t.preferred_provider_id is not null and p.id = t.preferred_provider_id) desc,
    is_available desc,
    rating desc,
    completed_jobs desc,
    p.id;
$$;

revoke all on function public.get_assignment_candidates(uuid) from public;
grant execute on function public.get_assignment_candidates(uuid) to service_role;
