-- Atomic provider job-event application (Phase 0 of the provider offline plan).
--
-- Before this, both provider job routes claimed the client_event_id *after* the
-- booking update, in a separate best-effort insert. A crash, a dropped
-- connection, or a storage error in between left the booking advanced and the
-- claim missing, so the queued replay either re-applied the transition or — for
-- in_progress — found the start code already consumed and could never finish.
--
-- apply_provider_job_event() makes the reservation, the transition check, the
-- start-code verification and the booking update one transaction:
--
--   * the booking row is locked first, so concurrent events for one booking
--     serialise instead of racing each other's read-then-write;
--   * the event id is reserved with `on conflict do nothing` before any side
--     effect, so a second delivery of the same id cannot apply twice;
--   * a failed transition raises, which rolls the reservation back — the id
--     stays usable;
--   * a wrong start code does NOT raise: it deletes the reservation and returns
--     { error }, so verify_booking_start_code()'s attempt_count increment
--     commits (raising would reset it and allow unlimited guesses);
--   * a booking already at the requested status returns { duplicate: true }
--     without touching anything, which is what a lost response looks like.
--
-- The caller (service role only) still writes Firestore history and customer
-- notifications, but only for non-duplicate results.

create or replace function public.apply_provider_job_event(
  p_booking_id uuid,
  p_provider_id uuid,
  p_status text,
  p_client_event_id uuid default null,
  p_occurred_at timestamptz default now(),
  p_cancellation_reason text default null,
  p_start_code text default null,
  p_completion_report text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking public.bookings%rowtype;
  v_claim public.provider_job_events%rowtype;
  v_claimed uuid;
  v_allowed jsonb;
  v_verification text;
  v_occurred_at timestamptz := coalesce(p_occurred_at, now());
  v_current_rank integer;
  v_target_rank integer;
  -- Kept in step with JOB_STATUS_TRANSITIONS in packages/domain/src/bookings/
  -- job-status.ts. Duplicating the map here is deliberate: the database is the
  -- last line of defence for a transition, and an RPC cannot import TypeScript.
  -- The 'else null' arm also rejects unknown p_status values.
  v_transitions constant jsonb := jsonb_build_object(
    'assigned',    jsonb_build_array('on_the_way', 'cancelled'),
    'on_the_way',  jsonb_build_array('arrived', 'cancelled'),
    'arrived',     jsonb_build_array('in_progress', 'cancelled'),
    'in_progress', jsonb_build_array('completed')
  );
begin
  -- Serialise every event for this booking. Taken before the claim insert so
  -- two different events cannot interleave their read-check-write, and so a
  -- duplicate and its original cannot deadlock on the claim primary key.
  select * into v_booking
  from public.bookings b
  where b.id = p_booking_id
  for update;

  if not found then
    raise exception 'booking_not_found';
  end if;
  if v_booking.provider_id is distinct from p_provider_id then
    raise exception 'forbidden';
  end if;

  if p_client_event_id is not null then
    insert into public.provider_job_events (
      client_event_id, booking_id, provider_id, status, occurred_at
    )
    values (
      p_client_event_id, p_booking_id, p_provider_id, p_status, v_occurred_at
    )
    on conflict (client_event_id) do nothing
    returning client_event_id into v_claimed;

    if v_claimed is null then
      select * into v_claim
      from public.provider_job_events
      where client_event_id = p_client_event_id;

      -- Same uuid, different job or provider: a client bug or a forged replay.
      -- Never answer "duplicate" across a booking boundary.
      if v_claim.booking_id is distinct from p_booking_id
         or v_claim.provider_id is distinct from p_provider_id then
        raise exception 'client_event_scope_mismatch';
      end if;

      -- The event was already applied (or is applying right now and just
      -- committed). Return the current row; the caller performs no side effects.
      return jsonb_build_object('booking', to_jsonb(v_booking), 'duplicate', true);
    end if;
  end if;

  -- Status ordering for linear provider lifecycle:
  -- assigned (1) < on_the_way (2) < arrived (3) < in_progress (4) < completed (5).
  v_current_rank := case v_booking.status::text
    when 'assigned' then 1
    when 'on_the_way' then 2
    when 'arrived' then 3
    when 'in_progress' then 4
    when 'completed' then 5
    else -1
  end;

  v_target_rank := case p_status
    when 'assigned' then 1
    when 'on_the_way' then 2
    when 'arrived' then 3
    when 'in_progress' then 4
    when 'completed' then 5
    else -1
  end;

  -- Already where the event wanted to go, or past it. This is the lost-response
  -- or offline replay case: the booking already reached or passed the target
  -- status (e.g. server is at 'arrived' or 'in_progress', and client replays
  -- 'on_the_way'). Report duplicate: true so the client can clear the outbox entry,
  -- and do nothing else.
  if (v_booking.status::text = p_status)
     or (p_status = 'cancelled' and v_booking.status::text = 'completed')
     or (v_current_rank >= 0 and v_target_rank >= 0 and v_current_rank >= v_target_rank) then
    return jsonb_build_object('booking', to_jsonb(v_booking), 'duplicate', true);
  end if;

  v_allowed := v_transitions -> v_booking.status::text;
  -- A missing key in v_transitions returns null, and null ? p_status yields null.
  -- A null IF condition does not branch, so check null explicitly or an unknown
  -- status would fall through.
  if v_allowed is null
     or p_status is null
     or not (v_allowed ? p_status) then
    raise exception 'invalid_status_transition';
  end if;

  if p_status = 'cancelled' and length(btrim(coalesce(p_cancellation_reason, ''))) < 3 then
    raise exception 'cancellation_reason_required';
  end if;

  -- The start code is consumed on success, so verification has to share this
  -- transaction: if the update fails the code must stay unused.
  if p_status = 'in_progress' then
    if p_start_code is null or p_start_code !~ '^\d{4}$' then
      raise exception 'start_code_required';
    end if;
    v_verification := public.verify_booking_start_code(
      p_booking_id, p_provider_id, p_start_code
    );
    if v_verification is distinct from 'verified' then
      -- Do NOT raise here. verify_booking_start_code() incremented
      -- attempt_count; raising would roll that back and turn max_attempts into
      -- unlimited guesses at a 4-digit code. Instead release the event id (so
      -- the provider can re-send the same queued event with a corrected code)
      -- and return the failure, letting the attempt count commit.
      if v_claimed is not null then
        delete from public.provider_job_events
        where client_event_id = v_claimed;
      end if;
      return jsonb_build_object(
        'error',
        case coalesce(v_verification, 'invalid_start_code')
          -- Exhausted attempts are permanent, unlike the route's per-window
          -- rate limit (also "too_many_attempts", HTTP 429, retryable).
          when 'too_many_attempts' then 'start_code_attempts_exhausted'
          else coalesce(v_verification, 'invalid_start_code')
        end
      );
    end if;
  end if;

  update public.bookings
  set status = p_status::public.booking_status,
      arrived_at = case when p_status = 'arrived' then v_occurred_at else arrived_at end,
      started_at = case when p_status = 'in_progress' then v_occurred_at else started_at end,
      completed_at = case when p_status = 'completed' then v_occurred_at else completed_at end,
      cancelled_at = case when p_status = 'cancelled' then v_occurred_at else cancelled_at end,
      cancellation_reason = case
        when p_status = 'cancelled' then p_cancellation_reason else cancellation_reason
      end,
      completion_report = case
        when p_status = 'completed' then p_completion_report else completion_report
      end
  where id = p_booking_id
  returning * into v_booking;

  return jsonb_build_object('booking', to_jsonb(v_booking), 'duplicate', false);
end;
$$;

-- Service-role only. The routes authenticate the session and then call this with
-- the admin client; a caller-supplied provider_id must never reach a session key.
revoke all on function public.apply_provider_job_event(
  uuid, uuid, text, uuid, timestamptz, text, text, text
) from public, anon, authenticated;
grant execute on function public.apply_provider_job_event(
  uuid, uuid, text, uuid, timestamptz, text, text, text
) to service_role;
