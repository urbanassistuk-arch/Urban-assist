-- Refund-aware payouts (audit findings 3 + 4, money side).
--
-- claim_booking_payout paid commission-net on the FULL bookings.price_pence and never
-- looked at refunds. A partial refund only set a hold; set_booking_payout_hold
-- overwrote the reason and clear_booking_payout_hold cleared ANY hold, so
-- "partial refund → dispute → dispute won" (or an admin releasing a hold) paid the
-- provider on money the customer had already been given back.
--
-- One entitlement number now drives the claim, the reversal reconcile (app side) and
-- the admin dashboard. Order-independent: the reconcile reverses
-- paid − entitlement − Stripe's amount_reversed, so a refund before or after the
-- claim is never deducted twice.
--
-- Deploy-compatible with the CURRENT webhook: the claim keeps its signature, and
-- clear_booking_payout_hold's new prefix argument is optional (old 2-arg calls behave
-- exactly as before until the new customer app ships).

-- 1. Lost disputes, recorded so they reduce the entitlement like a refund does.
alter table public.payments
  add column if not exists dispute_lost_pence integer not null default 0
    check (dispute_lost_pence >= 0);

comment on column public.payments.dispute_lost_pence is
  'Card cash lost to chargebacks (charge.dispute.closed status=lost). Reduces the provider payout entitlement exactly like refunded_pence.';

-- Short per-payout lock for the reversal reconcile. Two refund webhooks (or a webhook
-- and the post-release reconcile) reading the same Stripe amount_reversed but
-- different entitlements compute different targets → different idempotency keys →
-- both reversals execute. Taken by compare-and-set; a caller that cannot take it
-- answers in_flight (the webhook then throws and Stripe retries).
alter table public.payouts
  add column if not exists reversal_locked_until timestamptz;

-- 2. The single source of truth for what a provider is owed on a booking.
--    Mirrored in packages/domain/src/pricing/services/payout-entitlement.ts
--    (claim-payout.db.test.ts pins JS == SQL).
--    basis = price − round((card refunded + dispute lost) × price / total), floor 0;
--    card refunds are VAT-inclusive cash, so only their ex-VAT share comes off, and
--    dividing by total (not the card amount) avoids over-deducting wallet-funded jobs.
create or replace function public.payout_entitlement_pence(p_booking_id uuid)
returns integer
language sql
stable
security definer
set search_path to ''
as $$
  with b as (
    select price_pence, total_pence, category_id
    from public.bookings where id = p_booking_id
  ),
  lost as (
    select coalesce(sum(refunded_pence), 0) + coalesce(sum(dispute_lost_pence), 0) as cash
    from public.payments
    where booking_id = p_booking_id and method = 'card'
  ),
  basis as (
    select
      case when b.total_pence > 0
        then greatest(
          b.price_pence - round(least(lost.cash, b.total_pence) * b.price_pence::numeric / b.total_pence)::integer,
          0)
        else b.price_pence
      end as pence,
      b.category_id
    from b, lost
  )
  select pence - round(pence * public.commission_bps(category_id) / 10000.0)::integer
  from basis;
$$;

revoke all on function public.payout_entitlement_pence(uuid) from public, anon, authenticated;
grant execute on function public.payout_entitlement_pence(uuid) to service_role;

-- 3. claim_booking_payout: amount = entitlement (was price − commission on the full
--    price); nothing owed → not eligible; a re-claim of a failed/expired payout
--    refreshes the amount so a refund in between is honoured.
create or replace function public.claim_booking_payout(p_booking_id uuid)
returns table(payout_id uuid, provider_id uuid, amount_pence integer, stripe_account_id text, claim_state text)
language plpgsql
security definer
set search_path to ''
as $function$
declare
  eligible record;
  claimed public.payouts%rowtype;
  owed integer;
begin
  select
    b.provider_id,
    b.payout_held_at,
    b.payout_hold_reason,
    coalesce(b.completed_at::date, current_date) as service_date,
    p.stripe_account_id
  into eligible
  from public.bookings b
  join public.payments pay on pay.booking_id = b.id
  join public.profiles p on p.id = b.provider_id
  where b.id = p_booking_id
    and b.status = 'completed'
    and pay.status = 'succeeded'
    and pay.method = 'card'
  order by pay.created_at desc
  limit 1;

  if not found then
    raise exception using errcode = 'P0001', message = 'payout_not_eligible';
  end if;
  if eligible.payout_held_at is not null then
    raise exception using errcode = 'P0001',
      message = 'payout_on_hold: ' || coalesce(eligible.payout_hold_reason, 'unspecified');
  end if;
  if eligible.stripe_account_id is null then
    raise exception using errcode = 'P0001', message = 'provider_stripe_account_missing';
  end if;

  owed := public.payout_entitlement_pence(p_booking_id);
  if owed is null or owed <= 0 then
    raise exception using errcode = 'P0001', message = 'payout_not_eligible';
  end if;

  insert into public.payouts (
    booking_id, provider_id, amount_pence, period_start, period_end, status, updated_at, lease_expires_at
  ) values (
    p_booking_id, eligible.provider_id, owed, eligible.service_date, eligible.service_date,
    'pending', now(), now() + interval '10 minutes'
  )
  on conflict (booking_id) do nothing
  returning * into claimed;

  if found then
    return query select claimed.id, claimed.provider_id, claimed.amount_pence,
      eligible.stripe_account_id, 'claimed'::text;
    return;
  end if;

  select * into claimed from public.payouts where booking_id = p_booking_id for update;

  if claimed.status = 'paid' then
    return query select claimed.id, claimed.provider_id, claimed.amount_pence,
      eligible.stripe_account_id, 'paid'::text;
    return;
  end if;

  if claimed.status = 'pending' and claimed.lease_expires_at > now() then
    return query select claimed.id, claimed.provider_id, claimed.amount_pence,
      eligible.stripe_account_id, 'processing'::text;
    return;
  end if;

  update public.payouts
  set status = 'pending',
      amount_pence = owed,
      failure_reason = null,
      updated_at = now(),
      lease_expires_at = now() + interval '10 minutes'
  where id = claimed.id
  returning * into claimed;

  return query select claimed.id, claimed.provider_id, claimed.amount_pence,
    eligible.stripe_account_id, 'claimed'::text;
end;
$function$;

-- 4. Keep the FIRST hold reason: a dispute arriving after a partial refund used to
--    overwrite 'partial_refund:…', so winning the dispute cleared the refund review too.
create or replace function public.set_booking_payout_hold(p_booking_id uuid, p_reason text)
returns void
language sql
security definer
set search_path to ''
as $function$
  update public.bookings
  set payout_held_at = coalesce(payout_held_at, now()),
      payout_hold_reason = coalesce(payout_hold_reason, p_reason)
  where id = p_booking_id;
$function$;

-- 5. Clear only a hold whose reason matches (the webhook passes 'dispute:' when a
--    dispute is won). NULL prefix = clear any hold — the admin's manual release and
--    the pre-deploy webhook, unchanged.
drop function if exists public.clear_booking_payout_hold(uuid, text);
create function public.clear_booking_payout_hold(
  p_booking_id uuid,
  p_reason text default null,
  p_only_reason_prefix text default null
)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
begin
  update public.bookings
  set payout_held_at = null,
      payout_hold_reason = null
  where id = p_booking_id
    and payout_held_at is not null
    and (p_only_reason_prefix is null or payout_hold_reason like p_only_reason_prefix || '%');

  if found then
    insert into public.audit_log (actor_id, action, entity_type, entity_id, new_data)
    values (null, 'payout.hold_cleared', 'booking', p_booking_id,
      jsonb_build_object('reason', coalesce(p_reason, 'unspecified')));
  end if;
end;
$function$;

revoke all on function public.clear_booking_payout_hold(uuid, text, text) from public, anon, authenticated;
grant execute on function public.clear_booking_payout_hold(uuid, text, text) to service_role;

-- 6. Admin financial dashboard: every payable/ready/platform figure comes from
--    net_pence, which now equals what claim_booking_payout would actually pay.
--    Body otherwise identical to the live definition.
create or replace function public.get_admin_financial_dashboard()
returns jsonb
language sql
security definer
set search_path to ''
as $function$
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
    -- Refund-aware, commission-net: exactly what claim_booking_payout pays.
    public.payout_entitlement_pence(b.id) as net_pence,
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
$function$;
