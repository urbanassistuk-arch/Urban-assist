-- Urban Assist core schema
-- Run with: supabase db push
-- All money columns are integers in pence (avoid float).

create extension if not exists "pgcrypto";
create extension if not exists "postgis";

-- ============================================================
-- ENUMS
-- ============================================================
create type user_role as enum ('customer', 'provider', 'admin');
create type booking_status as enum (
  'pending_match', 'assigned', 'on_the_way', 'arrived',
  'in_progress', 'completed', 'cancelled', 'unmatched', 'disputed'
);
create type offer_status as enum ('pending', 'accepted', 'declined', 'expired');
create type payment_method as enum ('card', 'cash');
create type payment_status as enum ('pending', 'authorized', 'succeeded', 'failed', 'refunded');
create type payout_status as enum ('pending', 'paid', 'failed');
create type kyc_status as enum ('pending', 'approved', 'rejected');
create type review_direction as enum ('customer_to_provider', 'provider_to_customer');
create type ticket_status as enum ('open', 'in_review', 'resolved', 'closed');

-- ============================================================
-- PROFILES (one row per auth.user)
-- ============================================================
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role user_role not null default 'customer',
  full_name text,
  email text,
  phone text,
  avatar_url text,
  kyc_status kyc_status not null default 'pending',
  rating_avg numeric(3,2) not null default 0,
  rating_count integer not null default 0,
  acceptance_rate numeric(3,2) not null default 1.0, -- providers
  is_online boolean not null default false,          -- providers
  last_seen_at timestamptz,
  created_at timestamptz not null default now()
);

create index profiles_role_idx on profiles(role);
create index profiles_online_idx on profiles(is_online) where role = 'provider';

-- ============================================================
-- ADDRESSES
-- ============================================================
create table addresses (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles(id) on delete cascade,
  label text not null default 'Home',
  line1 text not null,
  line2 text,
  city text not null,
  postcode text not null,
  lat double precision,
  lng double precision,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);
create index addresses_profile_idx on addresses(profile_id);

-- ============================================================
-- SERVICE CATALOG
-- ============================================================
create table service_categories (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  icon text,
  description text,
  min_price_pence integer not null default 1000,
  max_price_pence integer not null default 50000,
  sort_order integer not null default 0,
  -- False = provider-side only (chef-on-demand). Mirrors 20260923110000.
  is_customer_visible boolean not null default true
);

create table provider_services (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references profiles(id) on delete cascade,
  category_id uuid not null references service_categories(id),
  title text not null,
  price_pence integer not null,
  duration_mins integer not null default 60,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (provider_id, category_id)
);
create index provider_services_category_idx on provider_services(category_id, is_active);

-- ============================================================
-- PROVIDER OPERATIONAL DATA
-- ============================================================
create table availability_slots (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references profiles(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  start_time time not null,
  end_time time not null
);

create table time_off (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references profiles(id) on delete cascade,
  start_date date not null,
  end_date date not null
);

create table provider_documents (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references profiles(id) on delete cascade,
  doc_type text not null,           -- 'id', 'insurance', 'certification'
  storage_path text not null,       -- in supabase storage bucket 'provider_documents'
  expires_at date,
  uploaded_at timestamptz not null default now()
);

create table provider_location (
  provider_id uuid primary key references profiles(id) on delete cascade,
  lat double precision not null,
  lng double precision not null,
  updated_at timestamptz not null default now()
);

-- ============================================================
-- PROMO CODES
-- ============================================================
create table promo_codes (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  discount_type text not null check (discount_type in ('percent','fixed')),
  discount_value integer not null,   -- percent (0-100) or pence
  max_redemptions integer,
  redemption_count integer not null default 0,
  expires_at timestamptz
);

-- ============================================================
-- BOOKINGS
-- ============================================================
create table bookings (
  id uuid primary key default gen_random_uuid(),
  short_code text unique not null default upper(substring(replace(gen_random_uuid()::text,'-','') from 1 for 8)),
  customer_id uuid not null references profiles(id),
  provider_id uuid references profiles(id),
  category_id uuid not null references service_categories(id),
  provider_service_id uuid references provider_services(id),
  address_id uuid not null references addresses(id),
  scheduled_at timestamptz not null,
  status booking_status not null default 'pending_match',
  price_pence integer not null,
  vat_pence integer not null,
  total_pence integer not null,
  payment_method payment_method not null,
  promo_code_id uuid references promo_codes(id),
  notes text,
  created_at timestamptz not null default now(),
  matched_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  cancellation_reason text
);
create index bookings_customer_idx on bookings(customer_id, created_at desc);
create index bookings_provider_idx on bookings(provider_id, scheduled_at);
create index bookings_status_idx on bookings(status);

-- ============================================================
-- MATCHING ENGINE — offers
-- ============================================================
create table booking_offers (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings(id) on delete cascade,
  provider_id uuid not null references profiles(id) on delete cascade,
  status offer_status not null default 'pending',
  rank integer not null,                     -- cascade order
  offered_at timestamptz not null default now(),
  responds_by timestamptz not null,          -- TTL deadline
  responded_at timestamptz,
  decline_reason text
);
create index offers_booking_idx on booking_offers(booking_id, rank);
create index offers_provider_pending_idx on booking_offers(provider_id, status) where status = 'pending';

-- ============================================================
-- PAYMENTS & PAYOUTS
-- ============================================================
create table payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings(id) on delete cascade,
  method payment_method not null,
  stripe_payment_intent_id text,
  amount_pence integer not null,
  vat_pence integer not null,
  status payment_status not null default 'pending',
  cash_collected_at timestamptz,
  created_at timestamptz not null default now()
);
create index payments_booking_idx on payments(booking_id);

create table payouts (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references profiles(id) on delete cascade,
  stripe_transfer_id text,
  amount_pence integer not null,
  period_start date not null,
  period_end date not null,
  status payout_status not null default 'pending',
  created_at timestamptz not null default now()
);

-- ============================================================
-- REVIEWS, MESSAGES, NOTIFICATIONS
-- ============================================================
create table reviews (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings(id) on delete cascade,
  author_id uuid not null references profiles(id),
  target_id uuid not null references profiles(id),
  direction review_direction not null,
  rating smallint not null check (rating between 1 and 5),
  comment text,
  created_at timestamptz not null default now(),
  unique (booking_id, direction)
);

create table messages (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings(id) on delete cascade,
  sender_id uuid not null references profiles(id) on delete cascade,
  content text not null,
  created_at timestamptz not null default now()
);
create index messages_booking_idx on messages(booking_id, created_at);

create table notifications (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles(id) on delete cascade,
  type text not null,
  payload jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_profile_unread_idx on notifications(profile_id, read_at);

create table fcm_tokens (
  token text primary key,
  profile_id uuid not null references profiles(id) on delete cascade,
  device text,
  updated_at timestamptz not null default now()
);

-- ============================================================
-- FAVORITES, SUPPORT, ANALYTICS
-- ============================================================
create table favorites (
  customer_id uuid not null references profiles(id) on delete cascade,
  provider_id uuid not null references profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (customer_id, provider_id)
);

create table support_tickets (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid references bookings(id) on delete set null,
  raised_by uuid not null references profiles(id),
  category text not null,
  description text not null,
  status ticket_status not null default 'open',
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);

create table referrals (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  owner_id uuid not null references profiles(id) on delete cascade,
  redeemed_by uuid references profiles(id),
  redeemed_at timestamptz,
  credit_pence integer not null default 500
);

create table analytics_events (
  id bigserial primary key,
  profile_id uuid references profiles(id) on delete set null,
  type text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index analytics_events_type_idx on analytics_events(type, created_at desc);
-- Row Level Security policies
-- Customers see only their own data, providers see jobs offered/assigned to them,
-- admins (profiles.role = 'admin') can read KYC + support tickets only.

alter table profiles enable row level security;
alter table addresses enable row level security;
alter table service_categories enable row level security;
alter table provider_services enable row level security;
alter table availability_slots enable row level security;
alter table time_off enable row level security;
alter table provider_documents enable row level security;
alter table provider_location enable row level security;
alter table promo_codes enable row level security;
alter table bookings enable row level security;
alter table booking_offers enable row level security;
alter table payments enable row level security;
alter table payouts enable row level security;
alter table reviews enable row level security;
alter table messages enable row level security;
alter table notifications enable row level security;
alter table fcm_tokens enable row level security;
alter table favorites enable row level security;
alter table support_tickets enable row level security;
alter table referrals enable row level security;
alter table analytics_events enable row level security;

-- Helper: current user's role
create or replace function auth.user_role() returns user_role
language sql stable security definer set search_path = public as $$
  select role from profiles where id = auth.uid()
$$;

-- PROFILES ---------------------------------------------------
create policy "read own profile" on profiles
  for select using (id = auth.uid() or auth.user_role() = 'admin');
create policy "read provider public fields" on profiles
  for select using (role = 'provider');
create policy "update own profile" on profiles
  for update using (id = auth.uid());
create policy "insert own profile" on profiles
  for insert with check (id = auth.uid());

-- ADDRESSES --------------------------------------------------
create policy "owner addresses" on addresses
  for all using (profile_id = auth.uid()) with check (profile_id = auth.uid());

-- SERVICE CATEGORIES (public read) --------------------------
create policy "categories public read" on service_categories for select using (true);

-- PROVIDER SERVICES (public read; provider write own) ------
create policy "provider services public read" on provider_services
  for select using (is_active = true);
create policy "provider services owner manage" on provider_services
  for all using (provider_id = auth.uid()) with check (provider_id = auth.uid());

-- AVAILABILITY / TIME OFF -----------------------------------
create policy "availability owner" on availability_slots
  for all using (provider_id = auth.uid()) with check (provider_id = auth.uid());
create policy "time_off owner" on time_off
  for all using (provider_id = auth.uid()) with check (provider_id = auth.uid());

-- KYC DOCS (provider owns; admin reads) ---------------------
create policy "kyc docs owner" on provider_documents
  for all using (provider_id = auth.uid()) with check (provider_id = auth.uid());
create policy "kyc docs admin read" on provider_documents
  for select using (auth.user_role() = 'admin');

-- PROVIDER LOCATION (provider writes; matched customer reads)
create policy "provider location self" on provider_location
  for all using (provider_id = auth.uid()) with check (provider_id = auth.uid());
create policy "provider location matched customer" on provider_location
  for select using (
    exists (
      select 1 from bookings b
      where b.provider_id = provider_location.provider_id
        and b.customer_id = auth.uid()
        and b.status in ('assigned','on_the_way','arrived','in_progress')
    )
  );

-- BOOKINGS --------------------------------------------------
create policy "booking customer read" on bookings
  for select using (customer_id = auth.uid());
create policy "booking provider read" on bookings
  for select using (provider_id = auth.uid());
create policy "booking customer insert" on bookings
  for insert with check (customer_id = auth.uid());
create policy "booking customer update" on bookings
  for update using (customer_id = auth.uid());
create policy "booking provider update" on bookings
  for update using (provider_id = auth.uid());
create policy "booking admin read" on bookings
  for select using (auth.user_role() = 'admin');

-- OFFERS (provider sees own; customer sees own bookings) ---
create policy "offers provider read" on booking_offers
  for select using (provider_id = auth.uid());
create policy "offers customer read" on booking_offers
  for select using (
    exists (select 1 from bookings b where b.id = booking_id and b.customer_id = auth.uid())
  );
create policy "offers provider respond" on booking_offers
  for update using (provider_id = auth.uid());

-- PAYMENTS --------------------------------------------------
create policy "payments customer read" on payments
  for select using (
    exists (select 1 from bookings b where b.id = booking_id and b.customer_id = auth.uid())
  );
create policy "payments provider read" on payments
  for select using (
    exists (select 1 from bookings b where b.id = booking_id and b.provider_id = auth.uid())
  );

-- PAYOUTS ---------------------------------------------------
create policy "payouts provider read" on payouts
  for select using (provider_id = auth.uid());

-- REVIEWS ---------------------------------------------------
create policy "reviews public read" on reviews for select using (true);
create policy "reviews author insert" on reviews
  for insert with check (author_id = auth.uid());

-- MESSAGES (booking participants only) ----------------------
create policy "messages participants" on messages
  for all using (
    exists (
      select 1 from bookings b
      where b.id = booking_id and (b.customer_id = auth.uid() or b.provider_id = auth.uid())
    )
  ) with check (sender_id = auth.uid());

-- NOTIFICATIONS ---------------------------------------------
create policy "notifications owner" on notifications
  for all using (profile_id = auth.uid()) with check (profile_id = auth.uid());

-- FCM TOKENS ------------------------------------------------
create policy "fcm tokens owner" on fcm_tokens
  for all using (profile_id = auth.uid()) with check (profile_id = auth.uid());

-- FAVORITES -------------------------------------------------
create policy "favorites owner" on favorites
  for all using (customer_id = auth.uid()) with check (customer_id = auth.uid());

-- SUPPORT TICKETS -------------------------------------------
create policy "tickets owner" on support_tickets
  for all using (raised_by = auth.uid()) with check (raised_by = auth.uid());
create policy "tickets admin read" on support_tickets
  for select using (auth.user_role() = 'admin');
create policy "tickets admin update" on support_tickets
  for update using (auth.user_role() = 'admin');

-- REFERRALS -------------------------------------------------
create policy "referrals owner read" on referrals for select using (owner_id = auth.uid());

-- ANALYTICS (insert-only from clients; admin reads) --------
create policy "analytics insert any auth" on analytics_events
  for insert with check (auth.uid() is not null);
create policy "analytics admin read" on analytics_events
  for select using (auth.user_role() = 'admin');

-- PROMO CODES (public read for validation) ------------------
create policy "promo public read" on promo_codes for select using (true);
-- Triggers + utility functions

-- Auto-create profile row when a new auth.user signs up.
create or replace function handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    coalesce((new.raw_user_meta_data->>'role')::user_role, 'customer')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function handle_new_user();

-- Recompute a provider's rolling rating after any new review.
create or replace function recompute_rating()
returns trigger language plpgsql as $$
begin
  update profiles p
     set rating_avg = sub.avg, rating_count = sub.cnt
    from (
      select target_id, avg(rating)::numeric(3,2) as avg, count(*) as cnt
        from reviews where target_id = new.target_id group by target_id
    ) sub
   where p.id = sub.target_id;
  return new;
end;
$$;
create trigger reviews_recompute_rating
after insert on reviews
for each row execute function recompute_rating();

-- Recompute provider acceptance rate after each offer response.
create or replace function recompute_acceptance()
returns trigger language plpgsql as $$
declare a numeric;
begin
  if new.status in ('accepted','declined','expired') then
    select coalesce(
             sum(case when status='accepted' then 1 else 0 end)::numeric
             / nullif(count(*),0), 1.0)
      into a
      from booking_offers
     where provider_id = new.provider_id
       and offered_at > now() - interval '30 days';
    update profiles set acceptance_rate = coalesce(a,1.0) where id = new.provider_id;
  end if;
  return new;
end;
$$;
create trigger offers_recompute_acceptance
after update on booking_offers
for each row execute function recompute_acceptance();

-- Touch bookings.matched_at when provider_id first set.
create or replace function bookings_touch_matched()
returns trigger language plpgsql as $$
begin
  if old.provider_id is null and new.provider_id is not null then
    new.matched_at := now();
    new.status := 'assigned';
  end if;
  return new;
end;
$$;
create trigger bookings_touch_matched_trg
before update on bookings
for each row execute function bookings_touch_matched();
-- ============================================================
-- CHEF BOOKINGS (Chef on Demand — quote-based flagship service)
-- Mirrors migrations 20260829085624 + 20260829093015. NOT in the
-- service_categories catalog on purpose: it has no SKUs, and a catalog row
-- would leak "From £0" through the price aggregations.
-- ============================================================
create table chef_bookings (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references profiles(id),
  event_type text not null check (event_type in
    ('dinner_party','birthday','corporate','wedding','meal_prep','other')),
  event_date date not null,
  guest_count int not null check (guest_count between 1 and 500),
  cuisine_preferences text,
  dietary_requirements text,
  budget_indication text,
  notes text,
  postcode text,
  status text not null default 'requested' check (status in
    ('requested','quoted','confirmed','completed','cancelled')),
  quoted_price_pence int check (quoted_price_pence > 0),
  admin_notes text,
  booking_id uuid references bookings(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  time_slot text not null default 'dinner' check (time_slot in ('lunch','evening','dinner')),
  cuisine text[] not null default '{}',
  dishes_count int not null default 4 check (dishes_count between 1 and 30),
  venue_type text not null default 'home_kitchen'
    check (venue_type in ('home_kitchen','outdoor','community_hall')),
  helpers_count int not null default 0 check (helpers_count between 0 and 10),
  address text not null default '',
  quote_summary text,
  chef_payout_pence int check (chef_payout_pence > 0),
  assigned_chef text,
  constraint chef_bookings_confirmed_requires_price check (
    status not in ('confirmed','completed') or quoted_price_pence is not null
  )
);
comment on column chef_bookings.cuisine is
  'Kolkata-market list (Bengali/North Indian/Chinese/Continental/Mughlai) — edit if target market changes';
comment on column chef_bookings.assigned_chef is
  'Free-text for V1; replace with chefs table + picker when onboarding chefs as partners';
create index chef_bookings_customer_id_idx on chef_bookings (customer_id);
create index chef_bookings_status_idx on chef_bookings (status);

create or replace function touch_chef_bookings_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin new.updated_at := now(); return new; end;
$$;
create trigger trg_chef_enquiries_touch
  before update on chef_bookings
  for each row execute function touch_chef_bookings_updated_at();

alter table chef_bookings enable row level security;
create policy "chef_bookings customer insert" on chef_bookings
  for insert with check (customer_id = auth.uid());
create policy "chef_bookings customer read" on chef_bookings
  for select using (customer_id = auth.uid());
create policy "chef_bookings customer respond" on chef_bookings
  for update using (customer_id = auth.uid() and status in ('requested','quoted'))
  with check (customer_id = auth.uid() and status in ('requested','quoted','confirmed','cancelled'));
create policy "chef_bookings admin read" on chef_bookings
  for select using (user_role() = 'admin' and admin_has_permission('manage_bookings'));
create policy "chef_bookings admin update" on chef_bookings
  for update using (user_role() = 'admin' and admin_has_permission('manage_bookings'))
  with check (user_role() = 'admin' and admin_has_permission('manage_bookings'));

-- Column-level privileges: chef_payout_pence and admin_notes are never
-- customer-readable; customers can only write the accept/discuss columns.
revoke select, insert, update, delete, truncate on chef_bookings from anon, authenticated;
grant select (
  id, customer_id, event_type, event_date, guest_count, cuisine_preferences,
  dietary_requirements, budget_indication, notes, postcode, status,
  quoted_price_pence, booking_id, created_at, updated_at,
  time_slot, cuisine, dishes_count, venue_type, helpers_count, address,
  quote_summary, assigned_chef
) on chef_bookings to authenticated;
grant insert (
  customer_id, event_type, event_date, guest_count, cuisine_preferences,
  dietary_requirements, budget_indication, notes, postcode,
  time_slot, cuisine, dishes_count, venue_type, helpers_count, address
) on chef_bookings to authenticated;
grant update (status, notes) on chef_bookings to authenticated;

alter publication supabase_realtime add table chef_bookings;

-- Seed: standard UK home-service categories
insert into service_categories (slug, name, icon, description, min_price_pence, max_price_pence, sort_order) values
  ('cleaning',          'Home cleaning',     'sparkles',   'Regular and deep cleaning for homes and flats', 1500, 15000, 1),
  ('plumbing',          'Plumbing',          'wrench',     'Leaks, blockages, installations and repairs',     3500, 30000, 2),
  ('electrical',        'Electrical',        'zap',        'Certified electrical work and safety checks',     4000, 40000, 3),
  ('gardening',         'Gardening',         'leaf',       'Lawn care, hedge trimming and garden tidy-ups',   2000, 20000, 4),
  ('appliance-repair',  'Appliance repair',  'settings',   'Washing machines, ovens, fridges and dryers',     3500, 25000, 5),
  ('handyman',          'Handyman',          'hammer',     'Small jobs around the house — mounting, fixing',  2500, 20000, 6),
  ('painting',          'Painting & decor',  'paintbrush', 'Interior and exterior decorating',                4000, 50000, 7),
  ('locksmith',         'Locksmith',         'lock',       'Lock-outs, lock changes and security upgrades',   5000, 30000, 8),
  -- Provider-side only (mirrors 20260923110000). Customers reach chef through
  -- the bespoke /services/chef-on-demand route, never through the catalogue
  -- tree. Price is 0 because chef is quoted per event - there is no honest
  -- "from" price to show, and a SKU-less provider_services save derives its
  -- price from this row.
  ('chef-on-demand',    'Chef on Demand',    'chef-hat',   'Private chef for dinner parties and events - quoted per event', 0, 0, 15)
on conflict (slug) do nothing;

-- Chef is provider-side only. Set after the insert so the eight customer-facing
-- rows above keep the column default (true) untouched.
update service_categories set is_customer_visible = false where slug = 'chef-on-demand';

-- Seed a couple of promo codes for demos
insert into promo_codes (code, discount_type, discount_value, expires_at) values
  ('WELCOME10', 'percent', 10, now() + interval '90 days'),
  ('FIRST5GBP', 'fixed',  500, now() + interval '90 days')
on conflict (code) do nothing;
