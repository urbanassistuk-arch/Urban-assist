-- GPS evidence for the provider poor-network / poor-GPS plan (P3).
--
-- 1. provider_location keeps how good a fix was and WHEN it was taken. A fix
--    replayed from the offline outbox can be hours old; updated_at says when
--    it arrived, recorded_at says when the phone actually saw it. Matching
--    (P3b) will use recorded_at to ignore stale fixes.
-- 2. provider_job_events records the position behind each status swipe and
--    how much to trust it. The arrival geofence no longer blocks a provider
--    with a poor fix; instead the event is tagged so ops can see it:
--      high   - accurate fix (<=150m) inside the doorstep radius
--      low    - a fix, but too inaccurate to judge (or no address coords)
--      none   - no fix at all (GPS off, permission denied, no signal)
--      manual - provider used the "I'm here" override
--
-- All columns are nullable: existing rows and old clients stay valid.

alter table public.provider_location
  add column if not exists accuracy_m real,
  add column if not exists recorded_at timestamptz,
  add column if not exists source text;

alter table public.provider_location
  drop constraint if exists provider_location_source_check;
alter table public.provider_location
  add constraint provider_location_source_check
  check (source is null or source in ('gps', 'cached'));

alter table public.provider_job_events
  add column if not exists lat double precision,
  add column if not exists lng double precision,
  add column if not exists accuracy_m real,
  add column if not exists location_confidence text;

alter table public.provider_job_events
  drop constraint if exists provider_job_events_location_confidence_check;
alter table public.provider_job_events
  add constraint provider_job_events_location_confidence_check
  check (location_confidence is null or location_confidence in ('high', 'low', 'none', 'manual'));

-- provider_job_events is service-role only (20260909020000 granted select,
-- insert). The status route attaches the evidence after the event applies, so
-- service_role needs UPDATE on exactly these columns — nothing else.
grant update (lat, lng, accuracy_m, location_confidence)
  on public.provider_job_events to service_role;
