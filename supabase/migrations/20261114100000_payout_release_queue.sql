-- Payout release queue for the payment-release edge function.
--
-- The function used to take "the 50 oldest completed bookings" with no
-- not-yet-paid filter: once 50 bookings had been paid, every run re-checked the
-- same 50 and nothing newer was ever released — silently.
--
-- This returns only bookings claim_booking_payout would accept AND that have no
-- payout row at all. Failed or stuck (pending) payouts are deliberately NOT
-- re-queued: a "failed" row can be a transfer that went through before the DB
-- update errored, and Stripe forgets idempotency keys after ~24h, so automatic
-- retries every run could pay twice. Those stay a manual admin decision.
-- Eligibility mirrors claim_booking_payout (status, card payment succeeded, no
-- hold, provider Stripe account) — keep the two in step.

create or replace function public.payout_release_queue(p_limit integer default 50)
returns table (booking_id uuid)
language sql
stable
security definer
set search_path to ''
as $$
  select b.id
  from public.bookings b
  join public.profiles p on p.id = b.provider_id
  where b.status = 'completed'
    and b.payout_held_at is null
    and p.stripe_account_id is not null
    and exists (
      select 1 from public.payments pay
      where pay.booking_id = b.id and pay.status = 'succeeded' and pay.method = 'card'
    )
    and not exists (select 1 from public.payouts po where po.booking_id = b.id)
  order by b.completed_at asc nulls last, b.id
  limit least(greatest(coalesce(p_limit, 50), 1), 500);
$$;

-- Service role only (the edge function). Default ACL grants PUBLIC/anon/authenticated.
revoke all on function public.payout_release_queue(integer) from public, anon, authenticated;
grant execute on function public.payout_release_queue(integer) to service_role;
