-- PR4 (admin 16-module plan, phase 1 — module 4, notifications).
--
-- 1. notifications joins the realtime publication. Both notification centres
--    subscribe to postgres_changes on it and the owner-read policy scopes the
--    stream, but no migration ever added the table, so the channel never
--    fired on a fresh stack.
-- 2. admin_broadcasts: one row per admin-composed message to a segment. The
--    segment is a small JSON filter resolved server-side by
--    admin_broadcast_recipients(); enqueueing fans it out into
--    public.notifications (type 'admin.message', payload {title, body, link,
--    broadcast_id}) which the existing notification-dispatch edge function
--    pushes to devices and both apps render in-app. No new delivery path.
-- 3. admin_broadcast_delivery() aggregates delivery_status per broadcast for
--    the admin list (PostgREST cannot group).

-- ── 1. Realtime ─────────────────────────────────────────────────────────────
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public' and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end;
$$;

-- ── 2. Broadcasts ───────────────────────────────────────────────────────────
create table if not exists public.admin_broadcasts (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(title) between 1 and 120),
  body text not null check (length(body) between 1 and 1000),
  link text check (link is null or (link like '/%' and length(link) <= 300)),
  segment jsonb not null default '{}'::jsonb,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  enqueued_at timestamptz,
  recipient_count integer
);

create index if not exists admin_broadcasts_created_idx
  on public.admin_broadcasts (created_at desc);

alter table public.admin_broadcasts enable row level security;

revoke all on table public.admin_broadcasts from anon, authenticated;
grant all on table public.admin_broadcasts to service_role;

-- Segment shape (every key optional, all combined with AND):
--   role               'customer' | 'provider'
--   kyc_status         'pending' | 'approved' | 'rejected'   (providers)
--   city               text, case-insensitive match on any saved address (customers)
--   has_booking_since  timestamptz, customers with a booking created at/after it
-- Blocked accounts are always excluded. Resolved here so the preview count and
-- the fan-out can never disagree.
create or replace function public.admin_broadcast_recipients(p_segment jsonb)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.id
  from public.profiles p
  where p.role in ('customer', 'provider')
    and not p.is_blocked
    and (p_segment ->> 'role' is null or p.role::text = p_segment ->> 'role')
    and (p_segment ->> 'kyc_status' is null or p.kyc_status::text = p_segment ->> 'kyc_status')
    and (
      p_segment ->> 'city' is null
      or exists (
        select 1 from public.addresses a
        where a.profile_id = p.id and a.city ilike p_segment ->> 'city'
      )
    )
    and (
      p_segment ->> 'has_booking_since' is null
      or exists (
        select 1 from public.bookings b
        where b.customer_id = p.id
          and b.created_at >= (p_segment ->> 'has_booking_since')::timestamptz
      )
    );
$$;

revoke all on function public.admin_broadcast_recipients(jsonb) from public, anon, authenticated;
grant execute on function public.admin_broadcast_recipients(jsonb) to service_role;

create or replace function public.admin_enqueue_broadcast(p_broadcast_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.admin_broadcasts%rowtype;
  v_count integer;
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role' then
    raise exception 'forbidden';
  end if;

  select * into v_row from public.admin_broadcasts where id = p_broadcast_id for update;
  if not found then raise exception 'broadcast_not_found'; end if;
  if v_row.enqueued_at is not null then raise exception 'already_enqueued'; end if;

  insert into public.notifications (profile_id, type, payload)
  select r, 'admin.message',
    jsonb_strip_nulls(jsonb_build_object(
      'title', v_row.title,
      'body', v_row.body,
      'link', v_row.link,
      'broadcast_id', v_row.id
    ))
  from public.admin_broadcast_recipients(v_row.segment) as r;
  get diagnostics v_count = row_count;

  update public.admin_broadcasts
    set enqueued_at = now(), recipient_count = v_count
    where id = p_broadcast_id;
  return v_count;
end;
$$;

revoke all on function public.admin_enqueue_broadcast(uuid) from public, anon, authenticated;
grant execute on function public.admin_enqueue_broadcast(uuid) to service_role;

-- ── 3. Delivery rollup for the admin list ───────────────────────────────────
create or replace function public.admin_broadcast_delivery(p_broadcast_ids uuid[])
returns table (broadcast_id uuid, delivery_status text, n bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select (n.payload ->> 'broadcast_id')::uuid, n.delivery_status, count(*)
  from public.notifications n
  where n.type = 'admin.message'
    and (n.payload ->> 'broadcast_id')::uuid = any (p_broadcast_ids)
  group by 1, 2;
$$;

revoke all on function public.admin_broadcast_delivery(uuid[]) from public, anon, authenticated;
grant execute on function public.admin_broadcast_delivery(uuid[]) to service_role;

-- The rollup and the dispatcher both read by broadcast id; a partial index
-- keeps that from scanning every notification row.
create index if not exists notifications_admin_broadcast_idx
  on public.notifications (((payload ->> 'broadcast_id')))
  where type = 'admin.message';
