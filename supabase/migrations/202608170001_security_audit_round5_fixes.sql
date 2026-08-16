-- Security Audit Round 5 Hotfixes (2026-08-17)
-- C2: Provider sensitive banking & tax identity isolation
-- H1: Signup role-injection prevention & admin RBAC re-gating
-- H2: Training gating enforcement in matching, claiming & service self-enrollment

-- ============================================================
-- 1. H1: SIGNUP ROLE-INJECTION FIX & ADMIN POLICY HARDENING
-- ============================================================

-- Redefine handle_new_user: strictly whitelist self-selected roles to 'customer' or 'provider'.
-- Never allow 'admin' from raw_user_meta_data.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role public.user_role;
begin
  if (new.raw_user_meta_data->>'role') = 'provider' then
    v_role := 'provider'::public.user_role;
  else
    v_role := 'customer'::public.user_role;
  end if;

  insert into public.profiles (id, email, full_name, phone, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    new.phone,
    v_role
  )
  on conflict (id) do nothing;

  if new.raw_user_meta_data->>'referral_code' is not null then
    update public.referrals
    set redeemed_by = new.id,
        redeemed_at = now()
    where code = new.raw_user_meta_data->>'referral_code'
      and redeemed_by is null
      and owner_id <> new.id;
  end if;

  return new;
end;
$$;

-- Harden guard_profile_protected_columns to trigger on BEFORE INSERT OR UPDATE
create or replace function public.guard_profile_protected_columns()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(auth.jwt() ->> 'role', '') = 'service_role' then
    return new;
  end if;

  if TG_OP = 'INSERT' then
    if new.role = 'admin' then
      raise exception 'cannot_set_admin_role_directly' using errcode = '42501';
    end if;
    return new;
  end if;

  if new.role is distinct from old.role then
    raise exception 'cannot_change_role_directly' using errcode = '42501';
  end if;
  if new.kyc_status is distinct from old.kyc_status then
    raise exception 'cannot_change_kyc_status_directly' using errcode = '42501';
  end if;
  if new.registration_completed is distinct from old.registration_completed then
    raise exception 'cannot_change_registration_completed_directly' using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_profile_protected_columns on public.profiles;
create trigger trg_guard_profile_protected_columns
  before insert or update on public.profiles
  for each row
  execute function public.guard_profile_protected_columns();

-- Re-gate audit_log admin select policy with granular permission check
drop policy if exists "audit_log admin read" on public.audit_log;
create policy "audit_log admin read" on public.audit_log
  for select using (
    public.user_role() = 'admin'
    and public.admin_has_permission('view_audit_log')
  );

-- Re-gate payments admin select policy with granular permission check
drop policy if exists "payments admin read" on public.payments;
create policy "payments admin read" on public.payments
  for select using (
    public.user_role() = 'admin'
    and public.admin_has_permission('manage_payments')
  );


-- ============================================================
-- 2. C2: PROVIDER SENSITIVE DETAILS ISOLATION
-- ============================================================

create table if not exists public.provider_sensitive_details (
  provider_id uuid primary key references public.profiles(id) on delete cascade,
  nino text,
  utr_number text,
  bank_sort_code text,
  bank_account_number text,
  bank_account_holder_name text,
  date_of_birth date,
  stripe_account_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.provider_sensitive_details enable row level security;

-- Only the provider themselves or authorized admins can select sensitive details
create policy "provider sensitive details owner read" on public.provider_sensitive_details
  for select using (
    provider_id = auth.uid()
    or (
      public.user_role() = 'admin'
      and (
        public.admin_has_permission('manage_kyc')
        or public.admin_has_permission('manage_providers')
        or public.admin_has_permission('manage_payments')
      )
    )
  );

-- Only owner can update, but column updates are managed via service-role API routes
create policy "provider sensitive details owner update" on public.provider_sensitive_details
  for update using (provider_id = auth.uid());

revoke update on public.provider_sensitive_details from anon, authenticated;
grant select on public.provider_sensitive_details to authenticated;
grant all on public.provider_sensitive_details to service_role;

-- Backfill sensitive data from profiles to provider_sensitive_details
insert into public.provider_sensitive_details (
  provider_id,
  nino,
  utr_number,
  bank_sort_code,
  bank_account_number,
  bank_account_holder_name,
  date_of_birth,
  stripe_account_id
)
select
  id,
  nino,
  utr_number,
  bank_sort_code,
  bank_account_number,
  bank_account_holder_name,
  date_of_birth,
  stripe_account_id
from public.profiles
where role = 'provider'
  and (
    nino is not null
    or utr_number is not null
    or bank_sort_code is not null
    or bank_account_number is not null
    or bank_account_holder_name is not null
    or date_of_birth is not null
    or stripe_account_id is not null
  )
on conflict (provider_id) do update set
  nino = coalesce(excluded.nino, provider_sensitive_details.nino),
  utr_number = coalesce(excluded.utr_number, provider_sensitive_details.utr_number),
  bank_sort_code = coalesce(excluded.bank_sort_code, provider_sensitive_details.bank_sort_code),
  bank_account_number = coalesce(excluded.bank_account_number, provider_sensitive_details.bank_account_number),
  bank_account_holder_name = coalesce(excluded.bank_account_holder_name, provider_sensitive_details.bank_account_holder_name),
  date_of_birth = coalesce(excluded.date_of_birth, provider_sensitive_details.date_of_birth),
  stripe_account_id = coalesce(excluded.stripe_account_id, provider_sensitive_details.stripe_account_id),
  updated_at = now();

-- Null out sensitive PII from profiles for providers
update public.profiles
set nino = null,
    utr_number = null,
    bank_sort_code = null,
    bank_account_number = null,
    bank_account_holder_name = null,
    date_of_birth = null
where role = 'provider';


-- ============================================================
-- 3. H2: TRAINING GATING ENFORCEMENT
-- ============================================================

-- Helper: Check if provider is training-eligible for a category
create or replace function public.provider_is_training_eligible(p_provider_id uuid, p_category_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (
    not exists (
      select 1 from public.training_items ti
      where ti.category_id = p_category_id
        and ti.is_active
        and ti.gates_category
    )
    or not exists (
      select 1 from public.training_items ti
      where ti.category_id = p_category_id
        and ti.is_active
        and ti.gates_category
        and not exists (
          select 1 from public.provider_training_completions ptc
          where ptc.provider_id = p_provider_id
            and ptc.item_id = ti.id
            and (
              ti.pass_score is null
              or (ptc.score is not null and ptc.score >= ti.pass_score)
            )
        )
    )
  );
$$;

revoke all on function public.provider_is_training_eligible(uuid, uuid) from public;
grant execute on function public.provider_is_training_eligible(uuid, uuid) to authenticated, service_role;

-- Rebuild get_assignment_candidates to strictly filter candidates by training_eligible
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

-- Update claim_booking_for_provider to enforce training eligibility
create or replace function public.claim_booking_for_provider(
  p_booking_id uuid,
  p_provider_id uuid
)
returns table (
  id uuid,
  customer_id uuid,
  provider_id uuid,
  status public.booking_status
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_scheduled_at timestamptz;
  v_ends_at timestamptz;
  v_category_id uuid;
begin
  select b.scheduled_at, b.ends_at, b.category_id
  into v_scheduled_at, v_ends_at, v_category_id
  from public.bookings b
  where b.id = p_booking_id
    and b.provider_id is null
    and b.status in ('pending_match', 'unmatched')
  for update;

  if not found then
    return;
  end if;

  if not public.provider_is_training_eligible(p_provider_id, v_category_id) then
    raise exception 'provider_training_incomplete' using errcode = 'P0001';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_provider_id::text, 0));

  if public.provider_has_conflicting_booking(p_provider_id, v_scheduled_at, v_ends_at, p_booking_id) then
    raise exception 'provider_schedule_conflict' using errcode = 'P0001';
  end if;

  return query
  update public.bookings b
  set provider_id = p_provider_id,
      status = 'assigned',
      matched_at = now()
  where b.id = p_booking_id
    and b.provider_id is null
    and b.status in ('pending_match', 'unmatched')
  returning b.id, b.customer_id, b.provider_id, b.status;
end;
$$;

revoke all on function public.claim_booking_for_provider(uuid, uuid) from public;
grant execute on function public.claim_booking_for_provider(uuid, uuid) to service_role;

-- Enforce training completion before activating a provider_service in a gated category
create or replace function public.guard_provider_service_training()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(auth.jwt() ->> 'role', '') = 'service_role' then
    return new;
  end if;

  if new.is_active = true and not public.provider_is_training_eligible(new.provider_id, new.category_id) then
    raise exception 'category_requires_completed_training' using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_provider_service_training on public.provider_services;
create trigger trg_guard_provider_service_training
  before insert or update of category_id, is_active on public.provider_services
  for each row
  execute function public.guard_provider_service_training();
