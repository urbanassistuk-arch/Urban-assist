-- Booking line items: a booking can now carry several SKUs from the same category
-- (e.g. Bathroom deep clean + Oven clean). bookings.service_sku_id stays the primary
-- item (dedupe index, rebook, legacy readers); this table lists every item with a price
-- snapshot so receipts survive later catalogue edits. Rows are written by createBooking
-- through the service role — customers and providers only read.
--
-- ponytail: bookings.price_pence / duration_mins are the SUMS of these rows. No trigger
-- keeps them in sync; createBooking is the only writer. Add one if admin edits land.

create table public.booking_items (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  service_sku_id uuid not null references public.service_skus(id),
  name text not null,
  price_pence integer not null check (price_pence >= 0),
  duration_mins integer not null check (duration_mins > 0),
  created_at timestamptz not null default now(),
  unique (booking_id, service_sku_id)
);

create index booking_items_booking_idx on public.booking_items(booking_id);

alter table public.booking_items enable row level security;

-- Readable by the booking's customer and its assigned provider; the sub-select runs
-- under bookings RLS, so each side only ever sees its own rows.
create policy "booking_items participant read" on public.booking_items
  for select to authenticated
  using (
    exists (
      select 1 from public.bookings b
      where b.id = booking_items.booking_id
        and ((select auth.uid()) = b.customer_id or (select auth.uid()) = b.provider_id)
    )
  );

-- Hosted defaults grant DML to anon/authenticated on new tables; name the roles.
revoke all on public.booking_items from anon, authenticated;
grant select on public.booking_items to authenticated;
