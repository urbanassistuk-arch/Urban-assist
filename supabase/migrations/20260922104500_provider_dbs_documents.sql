-- Mandatory UK DBS (Disclosure and Barring Service) check in the provider vetting pipeline.
--
-- Until now KYC proved identity only: an 'id' and a 'selfie', reviewed by an admin.
-- The customer app nevertheless carried three hard-coded "DBS checked" claims with no
-- data behind them. This migration makes DBS a real document type and makes approval
-- depend on it.
--
-- THE POINT OF THIS FILE IS WHO AUTHORS WHAT.
--
-- provider_documents has RLS `provider_id = auth.uid()` (0002_rls.sql:63) and, until
-- now, zero column grants -- `authenticated` still held Supabase's default blanket ALL.
-- A provider could therefore PATCH their own row through PostgREST and set
-- doc_type = 'dbs' with expires_at = '2030-01-01'. A guard that trusts those columns
-- means nothing more than "the provider claimed a DBS", and the admin screen would be
-- rendering a provider-supplied date back to the reviewer as "Valid until ...".
--
-- So: two values, two authors.
--   provider_documents.issued_on   - provider-claimed, UNTRUSTED, what the admin reviews.
--   profiles.dbs_verified_until    - admin-authored, written ONLY by the RPC below,
--                                    computed server-side from issued_on + 12 months.
--
-- The customer badge reads the admin-authored column. It must never read
-- provider_documents: anon has no grant there and RLS is owner+admin, so such a query
-- returns empty and reads as "not checked" rather than failing loudly.
--
-- A DBS certificate carries no statutory expiry date. The 12-month window below is
-- platform policy, applied in SQL where the client cannot reach it.

-- == Columns ================================================================

alter table public.provider_documents
  add column if not exists issued_on date,
  add column if not exists dbs_level text,
  add column if not exists purged_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'provider_documents_dbs_level_check'
  ) then
    alter table public.provider_documents
      add constraint provider_documents_dbs_level_check
      check (dbs_level is null or dbs_level in ('basic', 'standard', 'enhanced'));
  end if;
end $$;

-- storage_path loses NOT NULL so the retention cron can purge the scan while keeping
-- the row: the FACT of the check (level, issue date, the admin's decision) survives,
-- the criminal-records image does not.
alter table public.provider_documents alter column storage_path drop not null;

comment on column public.provider_documents.issued_on is
  'Provider-claimed issue date. Untrusted input for admin review - never the source of a trust badge.';
comment on column public.provider_documents.purged_at is
  'Set by the retention cron when the stored file was deleted. storage_path is null from then on.';

alter table public.profiles
  add column if not exists dbs_verified_until date,
  add column if not exists kyc_decided_at timestamptz;

comment on column public.profiles.dbs_verified_until is
  'Admin-authored. Written only by admin_set_provider_vetting on approve. Backs the customer DBS badge.';
comment on column public.profiles.kyc_decided_at is
  'When an admin last decided this provider vetting. Drives DBS scan retention.';

-- The RPC below does three lookups per approve, and the FK on provider_id never
-- created an index.
create index if not exists provider_documents_provider_type_idx
  on public.provider_documents (provider_id, doc_type);

-- == Grants =================================================================
-- RLS filters rows, never columns. Column GRANTs are the only lever (house pattern:
-- 202608020001_harden_profiles_updates.sql:42-44). `revoke ... from public` is a
-- no-op here -- name the roles.

revoke insert, update on public.provider_documents from anon, authenticated;
grant insert (provider_id, doc_type, storage_path, issued_on, dbs_level)
  on public.provider_documents to authenticated;
-- expires_at and purged_at are deliberately absent: a provider must not set their own
-- validity window, nor fake a completed purge. storage_path IS insertable (the upload
-- needs it) and is now nullable, so "a dbs row with no file attached" is blocked in the
-- RPC guard below, not here.
-- UPDATE is revoked outright, and DELETE stays granted -- the UI's remove button uses it.

-- Badge readers. The profiles grants in 20260831183444 / 20260901091221 enumerate
-- columns, and a column list does not extend to columns added later, so both roles
-- need an explicit add or the badge silently reads nothing.
grant select (dbs_verified_until) on public.profiles to anon, authenticated;
grant select (kyc_decided_at) on public.profiles to authenticated;

-- == Approval guard =========================================================
-- Replaces the body from 202608170006_vetting_requires_documents.sql. Byte-identical
-- 6-arg signature on purpose: a changed signature is a NEW function that re-inherits
-- the default public EXECUTE grant which 20260831123324 revoked.

create or replace function public.admin_set_provider_vetting(
  p_provider_id uuid,
  p_action text,
  p_reason text,
  p_actor_user_id uuid,
  p_ip_address inet default null::inet,
  p_user_agent text default null::text
)
returns text
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_previous_status text;
  v_new_status text;
  v_actor_role text;
  v_dbs_issued_on date;
begin
  if not (
    public.has_admin_role(p_actor_user_id, 'super_admin')
    or public.has_admin_role(p_actor_user_id, 'ops_admin')
  ) then raise exception 'forbidden'; end if;
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role'
    and auth.uid() is distinct from p_actor_user_id then
    raise exception 'actor_mismatch';
  end if;
  if p_action not in ('approve', 'reject', 'request_documents') then
    raise exception 'invalid_vetting_action';
  end if;
  if p_action in ('reject', 'request_documents')
    and length(btrim(coalesce(p_reason, ''))) < 3 then
    raise exception 'vetting_reason_required';
  end if;

  -- Approving sight-unseen is not a thing an admin can do by accident. 202608170006
  -- asserted only that SOME row existed; now each required type must be present, with
  -- a file still attached and not expired.
  if p_action = 'approve' then
    if not exists (
      select 1 from public.provider_documents
      where provider_id = p_provider_id and doc_type = 'id'
        and storage_path is not null and purged_at is null
        and (expires_at is null or expires_at >= current_date)
    ) or not exists (
      select 1 from public.provider_documents
      where provider_id = p_provider_id and doc_type = 'selfie'
        and storage_path is not null and purged_at is null
        and (expires_at is null or expires_at >= current_date)
    ) then
      raise exception 'no_documents_uploaded';
    end if;

    -- `storage_path is not null` is load-bearing, not defensive. storage_path is
    -- insertable by the provider and nullable for the cron, so without it a provider
    -- inserts a fileless 'dbs' row with a fresh issued_on and this guard passes with
    -- nothing for the admin to actually look at.
    -- Inclusive of the boundary day: a certificate whose 12 months are up TODAY is
    -- still current, which is what "Valid until <date>" means on the admin screen and
    -- what dbsValidUntil() decides in packages/domain. A strict > here made the gate
    -- and the provider-facing completeness check disagree by exactly one day.
    select max(issued_on) into v_dbs_issued_on
    from public.provider_documents
    where provider_id = p_provider_id and doc_type = 'dbs'
      and storage_path is not null and purged_at is null
      and issued_on is not null
      and (issued_on + interval '12 months')::date >= current_date
      and (expires_at is null or expires_at >= current_date);

    if v_dbs_issued_on is null then
      raise exception 'dbs_missing_or_expired';
    end if;
  end if;

  select kyc_status::text into v_previous_status
  from public.profiles
  where id = p_provider_id and role = 'provider'
  for update;
  if not found then raise exception 'provider_not_found'; end if;

  v_new_status := case when p_action = 'approve' then 'approved'
    when p_action = 'reject' then 'rejected' else 'pending' end;
  update public.profiles
  set kyc_status = v_new_status::public.kyc_status,
      kyc_decided_at = now(),
      -- The only writer of this column in the system.
      dbs_verified_until = case
        when p_action = 'approve' then (v_dbs_issued_on + interval '12 months')::date
        when p_action = 'reject' then null
        else dbs_verified_until
      end
  where id = p_provider_id;

  if p_action in ('reject', 'request_documents') then
    insert into public.provider_admin_notes (provider_id, admin_user_id, note)
    values (
      p_provider_id,
      p_actor_user_id,
      case when p_action = 'reject' then 'Vetting rejected: '
        else 'More documents requested: ' end || btrim(p_reason)
    );
  end if;

  select ar.code into v_actor_role
  from public.admin_user_roles aur
  join public.admin_roles ar on ar.id = aur.role_id
  where aur.user_id = p_actor_user_id and ar.code in ('super_admin', 'ops_admin')
  order by case ar.code when 'super_admin' then 1 else 2 end
  limit 1;

  insert into audit.admin_action_logs (
    actor_user_id, actor_role_code, action_type, entity_type, entity_id,
    context, ip_address, user_agent
  ) values (
    p_actor_user_id, v_actor_role,
    case p_action
      when 'approve' then 'APPROVE_PROVIDER'
      when 'reject' then 'REJECT_PROVIDER'
      else 'REQUEST_PROVIDER_DOCUMENTS'
    end,
    'provider', p_provider_id,
    jsonb_build_object(
      'previous_vetting_status', v_previous_status,
      'vetting_status', v_new_status,
      'reason', nullif(btrim(p_reason), ''),
      'dbs_verified_until', case when p_action = 'approve'
        then (v_dbs_issued_on + interval '12 months')::date else null end
    ),
    p_ip_address, p_user_agent
  );

  insert into public.notifications (profile_id, type, payload)
  values (
    p_provider_id,
    'provider.vetting_updated',
    jsonb_build_object('status', v_new_status, 'action', p_action)
  );
  insert into public.notification_delivery_outbox (
    profile_id, channel, template_code, payload
  ) values (
    p_provider_id,
    'email',
    'provider_vetting_updated',
    jsonb_build_object(
      'status', v_new_status,
      'action', p_action,
      'reason', nullif(btrim(p_reason), '')
    )
  );
  return v_new_status;
end;
$function$;

-- create or replace preserves grants, but every new function is auto-granted to anon
-- by the default ACL, so re-assert the revoke from 20260831123324 rather than assume.
revoke execute on function public.admin_set_provider_vetting(uuid, text, text, uuid, inet, text)
  from anon, authenticated;
grant execute on function public.admin_set_provider_vetting(uuid, text, text, uuid, inet, text)
  to service_role;
