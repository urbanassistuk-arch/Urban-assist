-- Platform fee revenue was structurally zero.
--
-- The old expression was `greatest(payment.amount_pence - b.price_pence - payment.vat_pence, 0)`.
-- A card charge IS price_pence + vat_pence, so that subtraction is 0 on every
-- correctly-priced booking, and the admin financials tile has been reporting
-- "Platform fee revenue: GBP 0.00" while claim_booking_payout was withholding
-- commission_bps on every payout.
--
-- Revenue is the commission the platform actually keeps: `price_pence - net_pence`
-- over `eligible`, where net_pence is already the commission-net transfer amount.
-- So this tile and Provider payable now sum to the same service value, from the
-- same rows, and cannot drift apart.
--
-- Card only, deliberately, which narrows 202608030011's "cash bookings stay in
-- gross_processed / vat / platform_revenue". That was written when this expression
-- was structurally zero, so keeping cash in it was vacuous; this is the first time
-- the choice carries a number. Cash is collected by the provider in person and the
-- platform never withholds anything from it -- there is no cash-commission
-- collection path in this codebase -- so counting it as revenue would report money
-- that was never received. Cash remains in gross_processed and vat_collected, which
-- do describe money that moved.
--
-- Body copied verbatim from 202608080005_duration_guard_and_hold_release.sql; the
-- only change is the platform_revenue_pence expression in the metrics CTE.

create or replace function public.get_admin_financial_dashboard()
returns jsonb
language sql
security definer
set search_path = ''
as $$
with latest_succeeded_payments as (
  select distinct on (pay.booking_id)
    pay.booking_id,
    pay.amount_pence,
    pay.vat_pence,
    pay.method
  from public.payments pay
  where pay.status = 'succeeded'
  order by pay.booking_id, pay.created_at desc, pay.id desc
),
booking_financials as (
  select
    b.id,
    b.provider_id,
    b.price_pence,
    -- Transfers are commission-net; every payable/ready figure must match.
    (b.price_pence - round(b.price_pence * public.commission_bps(b.category_id) / 10000.0)::integer) as net_pence,
    b.status,
    b.payout_held_at,
    lp.method as payment_method,
    po.status as payout_status,
    po.amount_pence as payout_amount_pence,
    po.lease_expires_at,
    po.failure_reason,
    profile.full_name,
    profile.stripe_account_id
  from public.bookings b
  join latest_succeeded_payments lp on lp.booking_id = b.id
  left join public.payouts po on po.booking_id = b.id
  left join public.profiles profile on profile.id = b.provider_id
),
eligible as (
  select *
  from booking_financials
  where status = 'completed' and provider_id is not null
    and payment_method = 'card'
),
provider_summary as (
  select
    provider_id,
    max(full_name) as full_name,
    max(stripe_account_id) as stripe_account_id,
    count(*)::integer as eligible_booking_count,
    coalesce(sum(net_pence), 0)::bigint as provider_payable_pence,
    coalesce(sum(case
      when payout_held_at is null
        and (payout_status is null
          or (payout_status = 'pending' and (lease_expires_at is null or lease_expires_at <= now())))
      then net_pence else 0 end), 0)::bigint as ready_pence,
    coalesce(sum(case
      when payout_status = 'pending' and lease_expires_at > now()
      then payout_amount_pence else 0 end), 0)::bigint as processing_pence,
    coalesce(sum(case when payout_status = 'paid' then payout_amount_pence else 0 end), 0)::bigint as paid_pence,
    coalesce(sum(case when payout_held_at is null and payout_status = 'failed' then payout_amount_pence else 0 end), 0)::bigint as failed_pence,
    -- Held money is only money still holdable. A chargeback usually arrives after the
    -- transfer, and counting an already-paid booking as held both double-counted it
    -- against paid_pence and told the admin it was "On hold" when the funds had gone.
    -- payout_status is an enum, so it must be compared null-safely rather than via
    -- coalesce(..., '') — an empty string is not a valid payout_status value.
    coalesce(sum(case
      when payout_held_at is not null and (payout_status is null or payout_status <> 'paid')
      then coalesce(payout_amount_pence, net_pence) else 0 end), 0)::bigint as held_pence,
    max(failure_reason) filter (where payout_status = 'failed') as last_failure_reason
  from eligible
  group by provider_id
),
metrics as (
  select
    coalesce((select sum(amount_pence) from latest_succeeded_payments), 0)::bigint as gross_processed_pence,
    coalesce((select sum(vat_pence) from latest_succeeded_payments), 0)::bigint as vat_collected_pence,
    coalesce((select sum(price_pence - net_pence) from eligible), 0)::bigint as platform_revenue_pence,
    coalesce((select sum(net_pence) from eligible), 0)::bigint as provider_payable_pence,
    coalesce((select sum(ready_pence) from provider_summary), 0)::bigint as ready_pence,
    coalesce((select sum(processing_pence) from provider_summary), 0)::bigint as processing_pence,
    coalesce((select sum(paid_pence) from provider_summary), 0)::bigint as paid_pence,
    coalesce((select sum(failed_pence) from provider_summary), 0)::bigint as failed_pence,
    coalesce((select sum(held_pence) from provider_summary), 0)::bigint as held_pence,
    coalesce((select sum(ready_pence) + sum(failed_pence) from provider_summary), 0)::bigint as releasable_pence
)
select jsonb_build_object(
  'metrics', jsonb_build_object(
    'gross_processed_pence', metrics.gross_processed_pence,
    'vat_collected_pence', metrics.vat_collected_pence,
    'platform_revenue_pence', metrics.platform_revenue_pence,
    'provider_payable_pence', metrics.provider_payable_pence,
    'pending_pence', metrics.ready_pence,
    'ready_pence', metrics.ready_pence,
    'processing_pence', metrics.processing_pence,
    'paid_pence', metrics.paid_pence,
    'failed_pence', metrics.failed_pence,
    'held_pence', metrics.held_pence,
    'releasable_pence', metrics.releasable_pence
  ),
  'providers', coalesce((
    select jsonb_agg(jsonb_build_object(
      'provider_id', provider_id,
      'full_name', coalesce(full_name, 'Unnamed Provider'),
      'stripe_account_id', stripe_account_id,
      'eligible_booking_count', eligible_booking_count,
      'provider_payable_pence', provider_payable_pence,
      'ready_pence', ready_pence,
      'processing_pence', processing_pence,
      'paid_pence', paid_pence,
      'failed_pence', failed_pence,
      'held_pence', held_pence,
      'releasable_pence', ready_pence + failed_pence,
      -- 'paid' ahead of 'held': a provider whose money has already been transferred is
      -- paid, whatever hold was recorded afterwards.
      'release_status', case
        when ready_pence > 0 then 'ready'
        when processing_pence > 0 then 'processing'
        when failed_pence > 0 then 'failed'
        when paid_pence > 0 then 'paid'
        when held_pence > 0 then 'held'
        else 'paid'
      end,
      'last_failure_reason', last_failure_reason
    ) order by (ready_pence + failed_pence) desc, full_name asc)
    from provider_summary
  ), '[]'::jsonb)
)
from metrics;
$$;
