-- PR7 (admin 16-module plan, phase 3 — modules 3 and 7, data layer).
--
-- Refund history had no home: it was spread across analytics_events
-- (ticket_refund), audit.admin_action_logs (DISPUTE_REFUND) and Stripe. This
-- adds a refunds ledger plus payments.refunded_pence, the running total that
-- Stripe reports on the charge. Deliberately NOT a new payment_status value:
-- claim_booking_payout, get_admin_financial_dashboard and the webhook all
-- gate on status = 'succeeded', and a partial refund already parks the payout
-- via set_booking_payout_hold (202608080004). A partially refunded payment is
-- therefore status 'succeeded' with refunded_pence > 0; a full refund stays
-- 'refunded'.

alter table public.payments
  add column if not exists refunded_pence integer not null default 0
    check (refunded_pence >= 0);

create table if not exists public.refunds (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments (id) on delete cascade,
  booking_id uuid not null references public.bookings (id) on delete cascade,
  amount_pence integer not null check (amount_pence > 0),
  reason text not null,
  stripe_refund_id text unique,
  ticket_id uuid references public.support_tickets (id) on delete set null,
  actor_user_id uuid references public.profiles (id) on delete set null,
  source text not null default 'admin' check (source in ('admin', 'backfill')),
  -- Backfill idempotency: one refunds row per historical ticket_refund event.
  analytics_event_id bigint unique,
  created_at timestamptz not null default now()
);

create index if not exists refunds_booking_idx on public.refunds (booking_id, created_at desc);
create index if not exists refunds_payment_idx on public.refunds (payment_id);

alter table public.refunds enable row level security;

-- Service-role only. Hosted Supabase auto-grants anon/authenticated on new
-- tables and `revoke ... from public` is a no-op, so the roles are named.
revoke all on table public.refunds from anon, authenticated;
grant all on table public.refunds to service_role;

-- Backfill from the ticket refund events (best effort: those rows carry no
-- Stripe refund id). Idempotent on analytics_event_id.
insert into public.refunds (
  payment_id, booking_id, amount_pence, reason, ticket_id, actor_user_id,
  source, analytics_event_id, created_at
)
select
  (e.payload ->> 'payment_id')::uuid,
  (e.payload ->> 'booking_id')::uuid,
  (e.payload ->> 'amount_pence')::integer,
  coalesce(e.payload ->> 'reason', 'ticket refund'),
  (e.payload ->> 'ticket_id')::uuid,
  null,
  'backfill',
  e.id,
  e.created_at
from public.analytics_events e
where e.type = 'ticket_refund'
  and (e.payload ->> 'payment_id') is not null
  and (e.payload ->> 'booking_id') is not null
  and coalesce((e.payload ->> 'amount_pence')::integer, 0) > 0
  and exists (select 1 from public.payments p where p.id = (e.payload ->> 'payment_id')::uuid)
  and exists (select 1 from public.bookings b where b.id = (e.payload ->> 'booking_id')::uuid)
on conflict (analytics_event_id) do nothing;

-- Fully refunded payments: the running total equals the charge.
update public.payments
  set refunded_pence = amount_pence
  where status = 'refunded' and refunded_pence = 0;
