-- One transition table for bookings.status, enforced for EVERY writer.
--
-- Until now the lifecycle lived in pieces: JOB_STATUS_TRANSITIONS (provider),
-- ADMIN_STATUS_TRANSITIONS (admin), CANCELLABLE/RETRYABLE/RESCHEDULABLE lists in
-- booking-service.ts, the matching engine, the match-cascade edge function and
-- the guards inside admin_assign_booking / claim_booking_for_provider /
-- apply_provider_job_event. The booking_status enum allowed any jump.
--
-- Table (from -> to), derived from every writer as of this migration:
--   pending_match -> assigned (claim / admin assign), unmatched (cascade), cancelled
--   unmatched     -> pending_match (customer retry / reschedule), assigned (late accept / admin), cancelled
--   assigned      -> on_the_way, cancelled
--   on_the_way    -> arrived, cancelled
--   arrived       -> in_progress, completed (admin), cancelled
--   in_progress   -> completed, cancelled (admin)
--   completed     -> disputed (admin)
--   disputed      -> completed, cancelled (admin)
--   cancelled     -> assigned (admin_assign_booking reactivates a cancelled booking)
-- Same-status writes (e.g. admin reassign assigned -> assigned) are not transitions.
--
-- ROLLOUT: this ships in WARN mode. This Supabase project is shared with
-- production, so an unlisted-but-legitimate path must not start failing the
-- moment the migration lands. Watch the Postgres logs for
-- 'booking_status_transition_unlisted' for a while, then flip v_enforce to true
-- in a follow-up migration. Known violator when enforced: the e2e fixture reset
-- in e2e/tests/quality-provider.spec.ts (arrived -> on_the_way via service role).

create or replace function public.guard_booking_status_transition()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  -- ponytail: flip to true once the logs show no unlisted transitions.
  v_enforce constant boolean := false;
  v_transitions constant jsonb := jsonb_build_object(
    'pending_match', jsonb_build_array('assigned', 'unmatched', 'cancelled'),
    'unmatched',     jsonb_build_array('pending_match', 'assigned', 'cancelled'),
    'assigned',      jsonb_build_array('on_the_way', 'cancelled'),
    'on_the_way',    jsonb_build_array('arrived', 'cancelled'),
    'arrived',       jsonb_build_array('in_progress', 'completed', 'cancelled'),
    'in_progress',   jsonb_build_array('completed', 'cancelled'),
    'completed',     jsonb_build_array('disputed'),
    'disputed',      jsonb_build_array('completed', 'cancelled'),
    'cancelled',     jsonb_build_array('assigned')
  );
begin
  if coalesce(v_transitions -> old.status::text ? new.status::text, false) then
    return new;
  end if;

  if v_enforce then
    raise exception 'invalid_booking_transition'
      using errcode = 'P0001',
            detail = format('booking %s: %s -> %s', old.id, old.status, new.status);
  end if;

  raise warning 'booking_status_transition_unlisted booking=% from=% to=% role=%',
    old.id, old.status, new.status, current_user;
  return new;
end;
$$;

-- Trigger functions cannot be called over PostgREST, but new functions get
-- EXECUTE via PUBLIC (=X) plus the default ACL; revoke both. Postgres checks
-- EXECUTE only at CREATE TRIGGER time, so this does not stop the trigger firing.
revoke execute on function public.guard_booking_status_transition() from public, anon, authenticated;

drop trigger if exists bookings_guard_status_transition on public.bookings;
create trigger bookings_guard_status_transition
  before update of status on public.bookings
  for each row
  when (old.status is distinct from new.status)
  execute function public.guard_booking_status_transition();
