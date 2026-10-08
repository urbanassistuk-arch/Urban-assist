-- Default admin list sort. Tiebreaker on id matches the query's second ORDER BY.
create index if not exists bookings_created_at_id_idx
  on public.bookings (created_at desc, id desc);

-- Admin "Needs match" / "Preference pending" queue: unassigned, open status.
create index if not exists bookings_unassigned_queue_idx
  on public.bookings (scheduled_at asc, id desc)
  where provider_id is null and status in ('pending_match', 'unmatched');
