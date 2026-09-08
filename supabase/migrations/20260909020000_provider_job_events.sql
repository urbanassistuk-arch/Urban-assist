-- Provider job-event idempotency (PR6, docs/PLAN-provider-field-2026-09-07.md).
--
-- The provider app queues status transitions and completion reports while
-- offline and replays them on reconnect. A replay can race a retry, a second
-- tab, or a flaky link that delivered the first attempt after all, so every
-- queued event carries a client-generated uuid and the routes claim it here
-- after a successful write. A second delivery of the same id returns the
-- current booking with { duplicate: true } and performs no side effect.
--
-- Status history itself lives in Firestore (appendBookingStatus); this table is
-- only the dedupe key plus the client's occurred_at for the audit trail.

create table if not exists public.provider_job_events (
  client_event_id uuid primary key,
  booking_id uuid not null references public.bookings (id) on delete cascade,
  provider_id uuid not null references public.profiles (id) on delete cascade,
  status text not null,
  occurred_at timestamptz not null,
  received_at timestamptz not null default now()
);

create index if not exists provider_job_events_booking_idx
  on public.provider_job_events (booking_id, received_at desc);

alter table public.provider_job_events enable row level security;

-- Service-role only. Hosted Supabase auto-grants anon/authenticated on every new
-- table and `revoke ... from public` is a no-op, so the roles are named.
revoke all on table public.provider_job_events from anon, authenticated;
grant select, insert on table public.provider_job_events to service_role;
