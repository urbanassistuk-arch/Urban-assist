-- One wallet give-back per cancelled booking (audit #5/#6).
--
-- settleCancelledBookingMoney now runs on every cancel path (customer, provider,
-- admin) and is re-run by retries, outbox replays and the payment webhook. Its
-- wallet step inserts a 'booking_cancel_refund' ledger row; this index makes a
-- repeat insert fail with 23505, which the code treats as "already returned".
--
-- Its own reason, not 'booking_spend_refund': that label is also used by the 29p
-- Stripe-minimum top-up and the payment-setup-failed give-back in createBooking, so
-- a per-booking uniqueness on it would block a genuine cancel refund.
create unique index if not exists wallet_ledger_one_cancel_refund_per_booking
  on public.wallet_ledger (booking_id)
  where reason = 'booking_cancel_refund';

-- An admin's deliberate (possibly partial) Refund + cancel settles the money by hand.
-- Re-entry paths (a customer retrying cancel, a provider outbox replay, the payment
-- webhook) must then NOT run the automatic full settle and top that refund up.
alter table public.bookings
  add column if not exists cancel_refund_manual boolean not null default false;

comment on column public.bookings.cancel_refund_manual is
  'True when an admin settled this cancellation''s money by hand (issueRefund). settleCancelledBookingMoney skips such bookings.';

-- Safety backfill (0 rows on 2026-11-14): a payment-setup-failed booking returned its
-- wallet credit with a booking_spend_refund row but never zeroed wallet_applied_pence,
-- so a re-entered settle would credit it again.
update public.bookings b
set wallet_applied_pence = 0
where b.status = 'cancelled'
  and coalesce(b.wallet_applied_pence, 0) > 0
  and exists (
    select 1 from public.wallet_ledger w
    where w.booking_id = b.id and w.reason = 'booking_spend_refund'
      and w.amount_pence = b.wallet_applied_pence
  );
