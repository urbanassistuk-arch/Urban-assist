-- The catalogue rate a booking started from, before region/time pricing modifiers.
--
-- price_pence is post-modifier and post-discount, and 20260826110437 recovered the
-- discount. The modifier uplift was still unrecoverable: a £26 SKU charged at £30
-- on a Saturday evening stored 3000 and nothing said why. That makes the breakdown
-- unreconstructible for an invoice, a dispute, or a refund of the uplift alone.
--
-- Nullable on purpose: rows created before this column have no honest value to
-- backfill, and defaulting them to price_pence would assert "no modifier applied"
-- for bookings where one may well have been.
alter table public.bookings
  add column if not exists base_price_pence integer;

comment on column public.bookings.base_price_pence is
  'SKU/service rate before pricing_modifiers, VAT-exclusive. Null for pre-2026-08-26 rows.';
