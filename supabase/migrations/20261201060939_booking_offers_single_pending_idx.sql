-- Guarantee at most one pending offer per booking in Postgres rather than
-- relying solely on the 5s Redis kickoff lock (F13 / Phase 2.3).
create unique index if not exists booking_offers_one_pending_per_booking_idx
  on public.booking_offers (booking_id)
  where status = 'pending';
