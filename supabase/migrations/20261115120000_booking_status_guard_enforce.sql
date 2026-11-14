-- Booking status guard: WARN -> ENFORCE (audit round 6 #18).
--
-- 20261112090000 shipped the transition table in warn mode. Postgres logs from rollout
-- (2026-11-12 10:31 UTC) to 2026-11-14 show no unlisted transition from any app path;
-- the only hit was a manual SQL-editor write (cancelled -> pending_match, role postgres).
-- Test fixtures that reset statuses directly were moved onto listed paths first.
--
-- Body identical to 20261112090000 except v_enforce. Emergency manual fix outside the
-- table: in one transaction, `alter table public.bookings disable trigger
-- bookings_guard_status_transition`, write, `enable trigger`, commit — never edit the table.

create or replace function public.guard_booking_status_transition()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_enforce constant boolean := true;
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

revoke execute on function public.guard_booking_status_transition() from public, anon, authenticated;
