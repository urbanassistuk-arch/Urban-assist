-- Chef on Demand: evolve chef_enquiries into chef_bookings per the founder
-- spec (docs/chef-service-claude-code-prompt.md, wireframes S1-S6).
-- Table is empty, so renames/NOT NULL adds/status swaps are all safe.
-- Plan: .claude/plans + docs/plans/2026-08-29-private-chef-design.md history.

-- ── 1. Rename table + attached objects ──────────────────────────────────────

alter table public.chef_enquiries rename to chef_bookings;
alter index public.chef_enquiries_customer_id_idx rename to chef_bookings_customer_id_idx;
alter index public.chef_enquiries_status_idx rename to chef_bookings_status_idx;
alter function public.touch_chef_enquiries_updated_at() rename to touch_chef_bookings_updated_at;

-- ── 2. New spec fields ──────────────────────────────────────────────────────

alter table public.chef_bookings
  add column time_slot text not null default 'dinner'
    check (time_slot in ('lunch','evening','dinner')),
  add column cuisine text[] not null default '{}',
  add column dishes_count int not null default 4
    check (dishes_count between 1 and 30),
  add column venue_type text not null default 'home_kitchen'
    check (venue_type in ('home_kitchen','outdoor','community_hall')),
  add column helpers_count int not null default 0
    check (helpers_count between 0 and 10),
  add column address text not null default '',
  add column quote_summary text,
  add column chef_payout_pence int check (chef_payout_pence > 0),
  add column assigned_chef text;

comment on column public.chef_bookings.cuisine is
  'Kolkata-market list (Bengali/North Indian/Chinese/Continental/Mughlai) — edit if target market changes';
comment on column public.chef_bookings.assigned_chef is
  'Free-text for V1; replace with chefs table + picker when onboarding chefs as partners';

-- ── 3. Status machine: requested → quoted → confirmed → completed / cancelled

alter table public.chef_bookings drop constraint chef_enquiries_status_check;
alter table public.chef_bookings drop constraint chef_enquiries_confirmed_requires_price;
alter table public.chef_bookings alter column status set default 'requested';
alter table public.chef_bookings add constraint chef_bookings_status_check
  check (status in ('requested','quoted','confirmed','completed','cancelled'));
alter table public.chef_bookings add constraint chef_bookings_confirmed_requires_price
  check (status not in ('confirmed','completed') or quoted_price_pence is not null);

-- ── 4. Column-level privileges: payout + admin notes are NEVER customer-readable

-- Blanket grants (seed + hosted defaults) gave authenticated full DML; replace
-- with explicit column lists. Consequence by design: authenticated select('*')
-- on this table fails — every app query names its columns. Admin surfaces use
-- the service role after requireAdminPermission, so they are unaffected.
revoke select, insert, update, delete, truncate on public.chef_bookings from anon, authenticated;

grant select (
  id, customer_id, event_type, event_date, guest_count, cuisine_preferences,
  dietary_requirements, budget_indication, notes, postcode, status,
  quoted_price_pence, booking_id, created_at, updated_at,
  time_slot, cuisine, dishes_count, venue_type, helpers_count, address,
  quote_summary, assigned_chef
) on public.chef_bookings to authenticated;

grant insert (
  customer_id, event_type, event_date, guest_count, cuisine_preferences,
  dietary_requirements, budget_indication, notes, postcode,
  time_slot, cuisine, dishes_count, venue_type, helpers_count, address
) on public.chef_bookings to authenticated;

-- Accept/discuss path: status transition + appending to notes, nothing else.
grant update (status, notes) on public.chef_bookings to authenticated;

-- ── 5. RLS: recreate policies under the new name ───────────────────────────

drop policy "chef_enquiries customer insert" on public.chef_bookings;
drop policy "chef_enquiries customer read" on public.chef_bookings;
drop policy "chef_enquiries admin read" on public.chef_bookings;
drop policy "chef_enquiries admin update" on public.chef_bookings;

create policy "chef_bookings customer insert" on public.chef_bookings
  for insert with check (customer_id = auth.uid());

create policy "chef_bookings customer read" on public.chef_bookings
  for select using (customer_id = auth.uid());

-- Customer may act only while the booking is theirs to decide (requested or
-- quoted) and may only land on a customer-reachable state. Exact transitions
-- (quoted→confirmed, requested/quoted→cancelled) are enforced in the API;
-- the confirmed-requires-price constraint and the update column grant above
-- are the database backstop.
create policy "chef_bookings customer respond" on public.chef_bookings
  for update using (
    customer_id = auth.uid()
    and status in ('requested','quoted')
  )
  with check (
    customer_id = auth.uid()
    and status in ('requested','quoted','confirmed','cancelled')
  );

create policy "chef_bookings admin read" on public.chef_bookings
  for select using (
    public.user_role() = 'admin'
    and public.admin_has_permission('manage_bookings')
  );

create policy "chef_bookings admin update" on public.chef_bookings
  for update using (
    public.user_role() = 'admin'
    and public.admin_has_permission('manage_bookings')
  )
  with check (
    public.user_role() = 'admin'
    and public.admin_has_permission('manage_bookings')
  );

-- ── 6. Realtime: customer status page (S4) subscribes to its own row ───────

alter publication supabase_realtime add table public.chef_bookings;
