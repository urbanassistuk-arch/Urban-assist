-- Collecting the cash-commission receivable (20261116090000): set-off against card
-- payouts, and the settings that switch collection on.
--
-- SHIPS DARK. platform_settings 'cash_commission' is seeded with setoff_bps = 0 and
-- debt_cap_pence = 0, so applying this migration changes NO payout and blocks NO
-- offer. Deducting from a provider's payout needs published partner terms that allow
-- it, and the app + payment-release edge function must be deployed first (old
-- reversal code would treat a netted payout as "paid less" and under-reverse).
--
--   setoff_bps      share of each NEW card payout applied to the provider's debt
--                   (0–5000; hard-capped at 50% so a transfer is never zero).
--   debt_cap_pence  owed above this → no cash offers from auto-matching (0 = off).
--
-- payout_entitlement_pence is deliberately untouched: it stays "what the booking
-- earned". The set-off is its own number (payouts.offset_pence) with its own ledger
-- row, so the reversal reconcile compares amount + offset against the entitlement.

insert into public.platform_settings (key, value, is_public)
values ('cash_commission', '{"setoff_bps": 0, "debt_cap_pence": 0}'::jsonb, false)
on conflict (key) do nothing;

alter table public.payouts
  add column if not exists offset_pence integer not null default 0 check (offset_pence >= 0);

comment on column public.payouts.offset_pence is
  'Cash-commission debt settled out of this payout. The provider received amount_pence in cash and offset_pence in debt relief; the two sum to the entitlement at claim time.';

-- Keeps an offset no larger than the booking can still carry after refunds / lost
-- disputes, putting the excess back on the provider's ledger in the same statement.
-- Idempotent: after one run offset <= limit, so a second run restores nothing.
--   paid payout   -> limit = entitlement (the reversal claws back the cash part);
--   unpaid payout -> limit = half the entitlement, so a re-claim never computes a
--                    zero transfer.
create or replace function public.clamp_payout_offset(p_booking_id uuid)
returns integer
language plpgsql
security definer
set search_path to ''
as $function$
declare
  po public.payouts%rowtype;
  owed integer;
  keep integer;
begin
  select * into po from public.payouts where booking_id = p_booking_id for update;
  if not found or po.offset_pence = 0 then
    return 0;
  end if;

  owed := greatest(coalesce(public.payout_entitlement_pence(p_booking_id), 0), 0);
  -- A fully refunded card payment earns nothing, whatever refunded_pence says.
  if not exists (
    select 1 from public.payments
    where booking_id = p_booking_id and method = 'card' and status = 'succeeded'
  ) then
    owed := 0;
  end if;

  keep := least(po.offset_pence, case when po.status = 'paid' then owed else owed / 2 end);
  if keep < po.offset_pence then
    update public.payouts set offset_pence = keep, updated_at = now() where id = po.id;
    insert into public.provider_ledger (provider_id, booking_id, kind, amount_pence, note)
    values (po.provider_id, p_booking_id, 'payout_offset', po.offset_pence - keep,
      'set-off restored: booking refunded or disputed');
  end if;
  return keep;
end;
$function$;

revoke all on function public.clamp_payout_offset(uuid) from public, anon, authenticated;
grant execute on function public.clamp_payout_offset(uuid) to service_role;

-- claim_booking_payout: body identical to 20261114110000 except the three marked
-- set-off blocks. Signature unchanged; amount_pence is what to transfer.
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
  setoff_bps integer;
  debt integer;
  off integer;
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

  -- set-off (1/3): one claim at a time per provider. Two bookings released in
  -- parallel would otherwise both read the same debt and settle it twice.
  perform pg_advisory_xact_lock(hashtextextended('provider_ledger:' || eligible.provider_id::text, 0));

  insert into public.payouts (
    booking_id, provider_id, amount_pence, period_start, period_end, status, updated_at, lease_expires_at
  ) values (
    p_booking_id, eligible.provider_id, owed, eligible.service_date, eligible.service_date,
    'pending', now(), now() + interval '10 minutes'
  )
  on conflict (booking_id) do nothing
  returning * into claimed;

  if found then
    -- set-off (2/3): only on the FIRST claim of a booking, so a retried payout is
    -- never charged twice. Off unless platform_settings switches it on.
    setoff_bps := least(greatest(coalesce((
      select case when jsonb_typeof(s.value -> 'setoff_bps') = 'number'
        then (s.value ->> 'setoff_bps')::numeric::integer end
      from public.platform_settings s where s.key = 'cash_commission'), 0), 0), 5000);
    if setoff_bps > 0 then
      select coalesce(sum(l.amount_pence), 0)::integer into debt
      from public.provider_ledger l where l.provider_id = eligible.provider_id;
      off := least(greatest(debt, 0), (owed::bigint * setoff_bps / 10000)::integer);
      if off > 0 then
        insert into public.provider_ledger (provider_id, booking_id, kind, amount_pence)
        values (eligible.provider_id, p_booking_id, 'payout_offset', -off);
        update public.payouts po
        set amount_pence = owed - off, offset_pence = off
        where po.id = claimed.id
        returning * into claimed;
      end if;
    end if;

    return query select claimed.id, claimed.provider_id, claimed.amount_pence,
      eligible.stripe_account_id, 'claimed'::text;
    return;
  end if;

  select * into claimed from public.payouts po where po.booking_id = p_booking_id for update;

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

  -- set-off (3/3): a re-claim keeps the offset already taken (clamped to what a
  -- refund in between still allows) and never takes a new one.
  off := public.clamp_payout_offset(p_booking_id);

  update public.payouts po
  set status = 'pending',
      amount_pence = owed - off,
      failure_reason = null,
      updated_at = now(),
      lease_expires_at = now() + interval '10 minutes'
  where po.id = claimed.id
  returning * into claimed;

  return query select claimed.id, claimed.provider_id, claimed.amount_pence,
    eligible.stripe_account_id, 'claimed'::text;
end;
$function$;

revoke all on function public.claim_booking_payout(uuid) from public, anon, authenticated;
grant execute on function public.claim_booking_payout(uuid) to service_role;
