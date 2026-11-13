-- Chef on Demand: customer rating for a completed chef booking.
-- The shared `reviews` table cannot hold these: its booking_id references
-- `bookings`, target_id must be a profile (assigned_chef is free text), and its
-- trigger requires bookings.status = 'completed'. One review per chef booking.
-- Writes go through the customer API with the service role after it checks
-- ownership + status, so authenticated gets SELECT only.

create table public.chef_reviews (
  id uuid primary key default gen_random_uuid(),
  chef_booking_id uuid not null unique references public.chef_bookings(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  comment text check (comment is null or char_length(comment) <= 2000),
  created_at timestamptz not null default now()
);

create index chef_reviews_author_idx on public.chef_reviews (author_id);

alter table public.chef_reviews enable row level security;

revoke all on public.chef_reviews from public, anon, authenticated;
grant select on public.chef_reviews to authenticated;
grant all on public.chef_reviews to service_role;

create policy "chef_reviews author read" on public.chef_reviews
  for select using (author_id = auth.uid());

create policy "chef_reviews admin read" on public.chef_reviews
  for select using (
    public.user_role() = 'admin'
    and public.admin_has_permission('manage_bookings')
  );
