-- What the promo actually took off. price_pence is already net of it, so without
-- this column the pre-discount price is unrecoverable from the row: no invoice
-- line, no admin total, no way to measure referral credit.
alter table public.bookings
  add column if not exists discount_pence integer not null default 0;
