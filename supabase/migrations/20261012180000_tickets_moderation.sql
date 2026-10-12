-- PR9 (admin 16-module plan, phase 4 — modules 8 and 14, data layer).
--
-- Tickets: priority + due date + first-response stamp, and a real messages
-- table (internal notes and replies to the customer) replacing the
-- analytics_events 'ticket_note' hack. Customers read only replies on their
-- own tickets; staff write through the service role.
--
-- Moderation: reviews can be hidden (never deleted; the booking keeps its
-- record), the rating aggregate excludes hidden rows, and the public read
-- policy filters them. user_reports lets customers/providers flag a review,
-- message or profile for the admin queue.

-- ── Tickets ─────────────────────────────────────────────────────────────────
alter table public.support_tickets
  add column if not exists priority text not null default 'normal'
    check (priority in ('low', 'normal', 'high', 'urgent')),
  add column if not exists due_at timestamptz,
  add column if not exists first_response_at timestamptz;

create index if not exists support_tickets_queue_idx
  on public.support_tickets (status, priority, created_at desc);

create table if not exists public.support_ticket_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.support_tickets (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete set null,
  kind text not null check (kind in ('note', 'reply')),
  body text not null check (length(body) between 1 and 4000),
  -- Backfill idempotency for the migrated analytics_events rows.
  analytics_event_id bigint unique,
  created_at timestamptz not null default now()
);

create index if not exists support_ticket_messages_ticket_idx
  on public.support_ticket_messages (ticket_id, created_at);

alter table public.support_ticket_messages enable row level security;

drop policy if exists "ticket replies owner read" on public.support_ticket_messages;
create policy "ticket replies owner read" on public.support_ticket_messages
  for select to authenticated
  using (
    kind = 'reply'
    and exists (
      select 1 from public.support_tickets t
      where t.id = support_ticket_messages.ticket_id
        and t.raised_by = (select auth.uid())
    )
  );

revoke all on table public.support_ticket_messages from anon, authenticated;
grant select on table public.support_ticket_messages to authenticated;
grant all on table public.support_ticket_messages to service_role;

-- Internal notes used to be analytics_events rows of type ticket_note.
insert into public.support_ticket_messages (ticket_id, author_id, kind, body, analytics_event_id, created_at)
select
  (e.payload ->> 'ticket_id')::uuid,
  e.profile_id,
  'note',
  left(coalesce(e.payload ->> 'note', ''), 4000),
  e.id,
  e.created_at
from public.analytics_events e
where e.type = 'ticket_note'
  and (e.payload ->> 'ticket_id') is not null
  and length(coalesce(e.payload ->> 'note', '')) > 0
  and exists (select 1 from public.support_tickets t where t.id = (e.payload ->> 'ticket_id')::uuid)
on conflict (analytics_event_id) do nothing;

-- ── Review moderation ───────────────────────────────────────────────────────
alter table public.reviews
  add column if not exists hidden_at timestamptz,
  add column if not exists hidden_by uuid references public.profiles (id) on delete set null,
  add column if not exists hidden_reason text;

-- Aggregate ignores hidden rows and recomputes on hide/unhide, not just insert.
create or replace function public.recompute_rating()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles
  set rating_avg = coalesce(
        (select avg(r.rating)::numeric(3,2) from public.reviews r
          where r.target_id = new.target_id and r.hidden_at is null),
        0
      ),
      rating_count = (
        select count(*)::integer from public.reviews r
        where r.target_id = new.target_id and r.hidden_at is null
      )
  where id = new.target_id;
  return new;
end;
$$;

revoke all on function public.recompute_rating() from public, anon, authenticated;

drop trigger if exists reviews_recompute_rating on public.reviews;
create trigger reviews_recompute_rating
after insert or update of hidden_at on public.reviews
for each row execute function public.recompute_rating();

-- Public read hides moderated rows; the author still sees their own (the
-- customer reviews page shows a "hidden" chip rather than a vanished review).
drop policy if exists "reviews public read" on public.reviews;
create policy "reviews public read" on public.reviews
  for select using (hidden_at is null);
drop policy if exists "reviews author read own" on public.reviews;
create policy "reviews author read own" on public.reviews
  for select to authenticated using (author_id = (select auth.uid()));

-- ── User reports ────────────────────────────────────────────────────────────
create table if not exists public.user_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  target_type text not null check (target_type in ('review', 'message', 'profile')),
  target_id uuid not null,
  reason text not null check (length(reason) between 3 and 1000),
  status text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  resolution text,
  resolved_by uuid references public.profiles (id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  -- One open report per reporter per target; stops a tap-spam loop.
  unique (reporter_id, target_type, target_id)
);

create index if not exists user_reports_queue_idx
  on public.user_reports (status, created_at desc);

alter table public.user_reports enable row level security;

drop policy if exists "reports reporter insert" on public.user_reports;
create policy "reports reporter insert" on public.user_reports
  for insert to authenticated with check (reporter_id = (select auth.uid()));
drop policy if exists "reports reporter read" on public.user_reports;
create policy "reports reporter read" on public.user_reports
  for select to authenticated using (reporter_id = (select auth.uid()));

revoke all on table public.user_reports from anon, authenticated;
grant select, insert on table public.user_reports to authenticated;
grant all on table public.user_reports to service_role;
