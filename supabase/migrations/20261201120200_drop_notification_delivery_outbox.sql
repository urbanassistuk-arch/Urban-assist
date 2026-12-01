-- Phase 2.5 (F9): Drop legacy notification_delivery_outbox after removing its
-- dead inserts from admin_assign_booking() and admin_set_provider_vetting().
-- Push notifications run on public.notifications -> notification-dispatch;
-- assignment & quote emails run synchronously via Resend. No runtime reader,
-- Edge Function, or cron job consumes notification_delivery_outbox.

create or replace function public.admin_assign_booking(
  p_booking_id uuid,
  p_provider_id uuid,
  p_actor_user_id uuid,
  p_strategy text default 'manual_admin'::text,
  p_reason text default null::text,
  p_generate_otp boolean default true,
  p_ip_address inet default null::inet,
  p_user_agent text default null::text
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_booking public.bookings%rowtype;
  v_previous_provider_id uuid;
  v_action_type text;
  v_actor_role text;
  v_otp text;
  v_requires_otp boolean;
  v_candidate record;
  v_firebase_outbox_id uuid;
  v_preference_outcome text;
begin
  if p_strategy not in ('manual_admin', 'ml_recommendation') then
    raise exception 'unsupported_assignment_strategy';
  end if;

  if not public.is_admin_user(p_actor_user_id)
    or not (
      public.has_admin_role(p_actor_user_id, 'super_admin')
      or public.has_admin_role(p_actor_user_id, 'ops_admin')
    ) then
    raise exception 'forbidden';
  end if;

  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role'
    and auth.uid() is distinct from p_actor_user_id then
    raise exception 'actor_mismatch';
  end if;

  select * into v_booking
  from public.bookings
  where id = p_booking_id
  for update;

  if not found then raise exception 'booking_not_found'; end if;
  if v_booking.status not in ('pending_match', 'unmatched', 'assigned', 'cancelled') then
    raise exception 'booking_not_assignable';
  end if;

  if v_booking.status = 'cancelled' then
    if v_booking.cancel_refund_manual or exists (
      select 1 from public.wallet_ledger wl
      where wl.booking_id = p_booking_id and wl.reason = 'booking_cancel_refund'
    ) then
      raise exception 'cancelled_booking_refunded';
    end if;
    if v_booking.payment_method = 'card' and not exists (
      select 1 from (
        select pay.status from public.payments pay
        where pay.booking_id = p_booking_id and pay.method = 'card'
        order by pay.created_at desc limit 1
      ) latest
      where latest.status = 'succeeded'
    ) then
      raise exception 'cancelled_booking_unpaid';
    end if;
  end if;

  if v_booking.provider_id = p_provider_id then
    raise exception 'provider_already_assigned';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_provider_id::text, 0));

  select * into v_candidate
  from public.get_assignment_candidates(p_booking_id)
  where provider_id = p_provider_id and is_available;
  if not found then raise exception 'provider_not_eligible_or_available'; end if;

  v_previous_provider_id := v_booking.provider_id;
  v_action_type := case when v_previous_provider_id is null
    then 'ASSIGN_PROVIDER' else 'REASSIGN_PROVIDER' end;
  if v_previous_provider_id is not null and length(btrim(coalesce(p_reason, ''))) < 3 then
    raise exception 'reassignment_reason_required';
  end if;

  if v_previous_provider_id is not null and nullif(btrim(p_reason), '') is null then
    raise exception 'reassignment_reason_required';
  end if;

  v_preference_outcome := case
    when v_booking.preferred_provider_id is null then 'none'
    when v_booking.preferred_provider_id = p_provider_id then 'honored'
    else 'overridden'
  end;
  if v_preference_outcome = 'overridden'
    and length(btrim(coalesce(p_reason, ''))) < 3 then
    raise exception 'preference_override_reason_required';
  end if;

  select ar.code into v_actor_role
  from public.admin_user_roles aur
  join public.admin_roles ar on ar.id = aur.role_id
  where aur.user_id = p_actor_user_id
  order by case ar.code
    when 'super_admin' then 1 when 'ops_admin' then 2 else 9 end
  limit 1;

  update public.bookings
  set provider_id = p_provider_id,
      status = 'assigned',
      matched_at = now()
  where id = p_booking_id;

  update public.booking_offers
  set status = 'expired', responded_at = now(), resolved_by_system = true
  where booking_id = p_booking_id and status = 'pending';

  insert into public.booking_status_logs (
    booking_id, from_status, to_status, previous_provider_id, provider_id,
    action_type, reason, strategy, admin_user_id, context
  ) values (
    p_booking_id, v_booking.status::text, 'assigned', v_previous_provider_id,
    p_provider_id, v_action_type, p_reason, p_strategy, p_actor_user_id,
    jsonb_build_object(
      'scheduled_at', v_booking.scheduled_at,
      'preferred_provider_id', v_booking.preferred_provider_id,
      'preference_outcome', v_preference_outcome
    )
  );

  insert into audit.admin_action_logs (
    actor_user_id, actor_role_code, action_type, entity_type, entity_id,
    context, ip_address, user_agent
  ) values (
    p_actor_user_id, v_actor_role, v_action_type, 'booking', p_booking_id,
    jsonb_build_object(
      'strategy', p_strategy,
      'reason', p_reason,
      'previous_provider_id', v_previous_provider_id,
      'provider_id', p_provider_id,
      'preferred_provider_id', v_booking.preferred_provider_id,
      'preference_outcome', v_preference_outcome
    ), p_ip_address, p_user_agent
  );

  select requires_start_otp into v_requires_otp
  from public.service_categories where id = v_booking.category_id;

  if p_generate_otp and coalesce(v_requires_otp, true) then
    update public.otp_verifications
    set invalidated_at = now()
    where booking_id = p_booking_id
      and purpose = 'job_start'
      and verified_at is null
      and invalidated_at is null;

    v_otp := lpad((floor(random() * 10000))::integer::text, 4, '0');
    insert into public.otp_verifications (
      booking_id, purpose, code_hash, expires_at, created_by
    ) values (
      p_booking_id, 'job_start', encode(extensions.digest(v_otp, 'sha256'), 'hex'),
      greatest(v_booking.scheduled_at + interval '4 hours', now() + interval '4 hours'),
      p_actor_user_id
    );

    insert into public.booking_start_codes (
      booking_id, code, customer_id, expires_at, attempt_count,
      consumed_at, last_attempt_at
    ) values (
      p_booking_id, v_otp, v_booking.customer_id,
      greatest(v_booking.scheduled_at + interval '4 hours', now() + interval '4 hours'),
      0, null, null
    )
    on conflict (booking_id) do update
    set code = excluded.code,
        customer_id = excluded.customer_id,
        expires_at = excluded.expires_at,
        attempt_count = 0,
        consumed_at = null,
        last_attempt_at = null;
  end if;

  insert into public.notifications (profile_id, type, payload)
  values
    (p_provider_id, 'booking.assigned', jsonb_build_object(
      'booking_id', p_booking_id,
      'strategy', p_strategy,
      'is_reassignment', v_previous_provider_id is not null
    )),
    (v_booking.customer_id, 'booking.provider_assigned', jsonb_build_object(
      'booking_id', p_booking_id,
      'provider_id', p_provider_id,
      'job_start_otp', v_otp,
      'is_reassignment', v_previous_provider_id is not null
    ));

  insert into public.booking_integration_outbox (
    booking_id, event_type, payload
  ) values (
    p_booking_id,
    'firebase.booking_status',
    jsonb_build_object(
      'booking_id', p_booking_id,
      'customer_id', v_booking.customer_id,
      'provider_id', p_provider_id,
      'status', 'assigned',
      'actor_id', p_actor_user_id,
      'actor_role', 'admin',
      'source', 'admin'
    )
  )
  returning id into v_firebase_outbox_id;

  return jsonb_build_object(
    'booking_id', p_booking_id,
    'customer_id', v_booking.customer_id,
    'provider_id', p_provider_id,
    'previous_provider_id', v_previous_provider_id,
    'preferred_provider_id', v_booking.preferred_provider_id,
    'preference_outcome', v_preference_outcome,
    'status', 'assigned',
    'action_type', v_action_type,
    'strategy', p_strategy,
    'otp_generated', v_otp is not null,
    'firebase_outbox_id', v_firebase_outbox_id
  );
end;
$function$;

revoke execute on function public.admin_assign_booking(uuid, uuid, uuid, text, text, boolean, inet, text)
  from public, anon, authenticated;
grant execute on function public.admin_assign_booking(uuid, uuid, uuid, text, text, boolean, inet, text)
  to service_role;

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
  return v_new_status;
end;
$function$;

revoke execute on function public.admin_set_provider_vetting(uuid, text, text, uuid, inet, text)
  from public, anon, authenticated;
grant execute on function public.admin_set_provider_vetting(uuid, text, text, uuid, inet, text)
  to service_role;

drop policy if exists "Admins read notification delivery outbox" on public.notification_delivery_outbox;
drop table if exists public.notification_delivery_outbox;
