-- payout_release_queue gains a provider filter and an admin mode (audit #8).
--
-- releaseProviderEarnings ("Release" for one provider) and the "Release all" route
-- loaded EVERY completed booking, oldest first, unfiltered. PostgREST caps a response
-- at max_rows (1000 by default), so once a provider (or the platform) passed 1000
-- completed bookings the newest — the unpaid ones — were never even seen.
--
-- They now ask this queue, which already returns only payable bookings. Admin mode
-- keeps today's manual-release behaviour: it ALSO returns bookings whose payout
-- failed or whose claim lease expired (an admin may retry those; the automatic job
-- never does — see 20261114100000 and audit #13), and held bookings (claim refuses
-- them, and the release result reports how many were held).
-- Default arguments = the old behaviour, so the payment-release edge fn's call
-- ({ p_limit }) is unchanged. Now also returns provider_id (for "Release all").

drop function if exists public.payout_release_queue(integer);

create function public.payout_release_queue(
  p_limit integer default 50,
  p_provider_id uuid default null,
  p_admin_release boolean default false
)
returns table (booking_id uuid, provider_id uuid)
language sql
stable
security definer
set search_path to ''
as $$
  select b.id, b.provider_id
  from public.bookings b
  join public.profiles p on p.id = b.provider_id
  where b.status = 'completed'
    and (p_provider_id is null or b.provider_id = p_provider_id)
    and (p_admin_release or b.payout_held_at is null)
    and p.stripe_account_id is not null
    and exists (
      select 1 from public.payments pay
      where pay.booking_id = b.id and pay.status = 'succeeded' and pay.method = 'card'
    )
    and not exists (
      select 1 from public.payouts po
      where po.booking_id = b.id
        and not (
          p_admin_release
          and (po.status = 'failed' or (po.status = 'pending' and po.lease_expires_at <= now()))
        )
    )
  order by b.completed_at asc nulls last, b.id
  limit least(greatest(coalesce(p_limit, 50), 1), 500);
$$;

revoke all on function public.payout_release_queue(integer, uuid, boolean) from public, anon, authenticated;
grant execute on function public.payout_release_queue(integer, uuid, boolean) to service_role;
