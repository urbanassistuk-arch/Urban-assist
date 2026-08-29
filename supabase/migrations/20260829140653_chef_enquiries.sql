-- Private Chef enquiries: quote-based flagship service.
-- The enquiry row IS the booking record for V1 — no SKU/provider/accept-cascade
-- coupling. booking_id is a future bridge and stays null until chefs become
-- real providers. Design: docs/plans/2026-08-29-private-chef-design.md

create table public.chef_enquiries (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles(id),
  event_type text not null check (event_type in
    ('dinner_party','birthday','corporate','wedding','meal_prep','other')),
  event_date date not null,
  guest_count int not null check (guest_count between 1 and 500),
  cuisine_preferences text,
  dietary_requirements text,
  budget_indication text,
  notes text,
  postcode text,
  status text not null default 'new' check (status in
    ('new','contacted','quoted','confirmed','completed','declined')),
  quoted_price_pence int check (quoted_price_pence > 0),
  admin_notes text,
  booking_id uuid references public.bookings(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- An enquiry can only be confirmed/completed once a price has been agreed.
  constraint chef_enquiries_confirmed_requires_price check (
    status not in ('confirmed','completed') or quoted_price_pence is not null
  )
);

create index chef_enquiries_customer_id_idx on public.chef_enquiries (customer_id);
create index chef_enquiries_status_idx on public.chef_enquiries (status);

create or replace function public.touch_chef_enquiries_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger trg_chef_enquiries_touch
  before update on public.chef_enquiries
  for each row execute function public.touch_chef_enquiries_updated_at();

-- ── RLS ─────────────────────────────────────────────────────────────────────

alter table public.chef_enquiries enable row level security;

create policy "chef_enquiries customer insert" on public.chef_enquiries
  for insert with check (customer_id = auth.uid());

create policy "chef_enquiries customer read" on public.chef_enquiries
  for select using (customer_id = auth.uid());

create policy "chef_enquiries admin read" on public.chef_enquiries
  for select using (
    public.user_role() = 'admin'
    and public.admin_has_permission('manage_bookings')
  );

create policy "chef_enquiries admin update" on public.chef_enquiries
  for update using (
    public.user_role() = 'admin'
    and public.admin_has_permission('manage_bookings')
  )
  with check (
    public.user_role() = 'admin'
    and public.admin_has_permission('manage_bookings')
  );

-- No delete policy: nobody deletes enquiries; admins decline instead.
-- TRUNCATE bypasses RLS, so revoke it (and delete) outright.
revoke delete, truncate on public.chef_enquiries from anon, authenticated;
