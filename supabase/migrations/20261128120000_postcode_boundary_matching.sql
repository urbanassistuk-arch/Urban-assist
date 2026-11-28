-- Boundary-safe UK postcode pattern matching for Portsmouth, Winchester, Fareham
-- and existing London coverage.
--
-- Replaces naive `LIKE pattern || '%'` prefix matching in is_postcode_covered and
-- get_assignment_candidates so single-digit districts cannot bleed across two-digit
-- districts (e.g. PO1 must never match PO14 Fareham / PO11 Hayling / PO19 Chichester,
-- and PO3 must never match PO30-PO39 Isle of Wight).
--
-- Mirrors matchesPostcodePattern() in packages/utils/src/postcode.ts and is pinned
-- against packages/utils/src/postcode-fixtures.json in postcode-coverage.db.test.ts.

create or replace function public.postcode_matches_pattern(p_postcode text, p_pattern text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce((
    with norm as (
      select
        upper(regexp_replace(coalesce(p_postcode, ''), '\s+', '', 'g')) as pc,
        upper(regexp_replace(coalesce(p_pattern, ''), '\s+', '', 'g')) as pat
    ), parsed as (
      select
        pc,
        pat,
        case
          when pc ~ '^[A-Z]{1,2}[0-9][A-Z0-9]?[0-9][A-Z]{2}$' then left(pc, length(pc) - 3)
          when pc ~ '^[A-Z]{1,2}[0-9][A-Z0-9]?$' then pc
          else null
        end as outcode
      from norm
    )
    select
      case
        when outcode is null or pat = '' then false
        when pat ~ '^[A-Z]{1,2}[0-9][A-Z0-9]?[0-9][A-Z]{2}$' then pc = pat
        when pat ~ '^[A-Z]{1,2}$' then outcode ~ ('^' || pat || '[0-9]')
        when pat ~ '^[A-Z]{1,2}[0-9]$' then outcode = pat or outcode ~ ('^' || pat || '[A-Z]$')
        when pat ~ '^[A-Z]{1,2}[0-9]{2}$' or pat ~ '^[A-Z]{1,2}[0-9][A-Z]$' then outcode = pat
        else false
      end
    from parsed
  ), false);
$$;

-- Both callers below are SECURITY DEFINER; no client role needs direct EXECUTE.
-- service_role keeps EXECUTE for the shared-fixture DB integration test.
revoke all on function public.postcode_matches_pattern(text, text) from public, anon, authenticated;
grant execute on function public.postcode_matches_pattern(text, text) to service_role;

create or replace function public.is_postcode_covered(p_postcode text, p_category_id uuid default null)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.provider_service_areas psa
    join public.profiles p on p.id = psa.provider_id
      and p.role = 'provider' and p.kyc_status = 'approved'
      and p.registration_completed and not p.is_blocked
    join public.provider_services ps on ps.provider_id = p.id and ps.is_active
      and (p_category_id is null or ps.category_id = p_category_id)
    where (psa.category_id is null or p_category_id is null or psa.category_id = p_category_id)
      and public.postcode_matches_pattern(p_postcode, psa.postcode_pattern)
      and (p_category_id is null or public.provider_is_training_eligible(p.id, p_category_id))
  );
$$;

revoke all on function public.is_postcode_covered(text, uuid) from public, anon, authenticated;
grant execute on function public.is_postcode_covered(text, uuid) to anon, authenticated;

-- Rebuilt from the live definition (identical to 20261115090000_assignment_candidates_london_weekday.sql),
-- changing only the provider_service_areas join predicate to postcode_matches_pattern.
-- Keeps the @postgis@ schema lookup so both live (`extensions`) and fresh replay (`public`) work.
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
   and public.postcode_matches_pattern(t.postcode, psa.postcode_pattern)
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
