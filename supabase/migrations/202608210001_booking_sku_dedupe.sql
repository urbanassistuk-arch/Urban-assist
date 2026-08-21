-- Double-click / back-after-success resubmission protection for SKU bookings.
create unique index if not exists bookings_dedupe_active_sku_idx
  on public.bookings (customer_id, service_sku_id, scheduled_at)
  where service_sku_id is not null
    and status in ('pending_match', 'unmatched', 'assigned', 'on_the_way', 'arrived', 'in_progress');
