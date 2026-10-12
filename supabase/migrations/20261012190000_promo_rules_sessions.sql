-- PR11 (admin 16-module plan, phase 5 — modules 12, 1 and 15).
--
-- Promo codes v2: scheduling, activation, per-user limits, first-booking-only,
-- minimum order, capped percentage discounts, category scope, a "show on
-- home" flag, and a per-customer redemption ledger. Every rule lives inside
-- redeem_promo_code (the atomic reserve) — the client check is a preview that
-- runs the same predicates and names the reason it would be refused.
--
-- Sessions: admin_list_user_sessions reads auth.sessions for the admin
-- "Sessions & devices" tile (revocation is admin_revoke_user_sessions, PR1).

-- ── promo_codes columns ─────────────────────────────────────────────────────
alter table public.promo_codes
  add column if not exists name text,
  add column if not exists description text,
  add column if not exists is_active boolean not null default true,
  add column if not exists starts_at timestamptz,
  add column if not exists per_user_limit integer check (per_user_limit is null or per_user_limit > 0),
  add column if not exists first_booking_only boolean not null default false,
  add column if not exists min_order_pence integer check (min_order_pence is null or min_order_pence >= 0),
  add column if not exists max_discount_pence integer check (max_discount_pence is null or max_discount_pence > 0),
  add column if not exists category_id uuid references public.service_categories (id) on delete set null,
  add column if not exists show_on_home boolean not null default false,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists created_by uuid references public.profiles (id) on delete set null;

-- The home banner used to pick an arbitrary unexpired code; keep today's codes
-- eligible so the banner does not vanish on deploy. Admin curates from here.
update public.promo_codes set show_on_home = true
  where show_on_home = false and (expires_at is null or expires_at > now());

-- ── Redemption ledger ───────────────────────────────────────────────────────
create table if not exists public.promo_redemptions (
  id uuid primary key default gen_random_uuid(),
  promo_code_id uuid not null references public.promo_codes (id) on delete cascade,
  customer_id uuid not null references public.profiles (id) on delete cascade,
  -- Null between reserve and booking insert; set by createBooking once the row exists.
  booking_id uuid references public.bookings (id) on delete set null,
  created_at timestamptz not null default now()
);

create unique index if not exists promo_redemptions_booking_idx
  on public.promo_redemptions (booking_id) where booking_id is not null;
create index if not exists promo_redemptions_code_customer_idx
  on public.promo_redemptions (promo_code_id, customer_id);

alter table public.promo_redemptions enable row level security;

drop policy if exists "promo redemptions own read" on public.promo_redemptions;
create policy "promo redemptions own read" on public.promo_redemptions
  for select to authenticated using (customer_id = (select auth.uid()));

revoke all on table public.promo_redemptions from anon, authenticated;
grant select on table public.promo_redemptions to authenticated;
grant all on table public.promo_redemptions to service_role;

-- ── Rule evaluation (shared by redeem and check) ────────────────────────────
-- Returns the refusal reason, or null when the code is usable for this
-- customer/order. p_customer_id null skips the per-customer rules (preview
-- for a signed-out visitor never happens: check runs as the signed-in user).
create or replace function public.promo_refusal_reason(
  pc public.promo_codes,
  p_customer_id uuid,
  p_subtotal_pence integer,
  p_category_id uuid
)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uses integer;
begin
  if pc.id is null then return 'invalid'; end if;
  if not pc.is_active then return 'inactive'; end if;
  if pc.starts_at is not null and pc.starts_at > now() then return 'not_started'; end if;
  if pc.expires_at is not null and pc.expires_at <= now() then return 'expired'; end if;
  if pc.max_redemptions is not null and pc.redemption_count >= pc.max_redemptions then return 'exhausted'; end if;
  if pc.category_id is not null and p_category_id is not null and pc.category_id <> p_category_id then
    return 'wrong_category';
  end if;
  if pc.min_order_pence is not null and p_subtotal_pence is not null and p_subtotal_pence < pc.min_order_pence then
    return 'below_minimum';
  end if;
  if p_customer_id is not null then
    if pc.per_user_limit is not null then
      select count(*) into v_uses from public.promo_redemptions r
        where r.promo_code_id = pc.id and r.customer_id = p_customer_id;
      if v_uses >= pc.per_user_limit then return 'per_user_limit'; end if;
    end if;
    if pc.first_booking_only and exists (
      select 1 from public.bookings b
      where b.customer_id = p_customer_id and b.status <> 'cancelled'
    ) then
      return 'first_booking_only';
    end if;
  end if;
  return null;
end;
$$;

revoke all on function public.promo_refusal_reason(public.promo_codes, uuid, integer, uuid)
  from public, anon, authenticated;

-- Pence off for this order: percent is rounded and capped, fixed never exceeds the subtotal.
create or replace function public.promo_discount_pence(pc public.promo_codes, p_subtotal_pence integer)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case
    when p_subtotal_pence is null then null
    when pc.discount_type = 'percent' then
      least(round(p_subtotal_pence * pc.discount_value / 100.0)::integer, coalesce(pc.max_discount_pence, 2147483647), p_subtotal_pence)
    else least(pc.discount_value, p_subtotal_pence)
  end;
$$;

revoke all on function public.promo_discount_pence(public.promo_codes, integer) from public, anon, authenticated;

-- ── redeem / release (service_role) ─────────────────────────────────────────
drop function if exists public.redeem_promo_code(text);
create or replace function public.redeem_promo_code(
  p_code text,
  p_customer_id uuid,
  p_subtotal_pence integer,
  p_category_id uuid default null
)
returns table (id uuid, discount_type text, discount_value integer, discount_pence integer, redemption_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  pc public.promo_codes;
  v_redemption uuid;
begin
  -- Row lock serialises concurrent redeems of the same code: the count and the
  -- per-user ledger are checked and written under it.
  select * into pc from public.promo_codes
    where upper(code) = upper(btrim(coalesce(p_code, '')))
    for update;
  if not found then return; end if;
  if public.promo_refusal_reason(pc, p_customer_id, p_subtotal_pence, p_category_id) is not null then return; end if;

  insert into public.promo_redemptions (promo_code_id, customer_id)
    values (pc.id, p_customer_id)
    returning public.promo_redemptions.id into v_redemption;
  update public.promo_codes set redemption_count = redemption_count + 1 where public.promo_codes.id = pc.id;

  return query select pc.id, pc.discount_type, pc.discount_value,
    public.promo_discount_pence(pc, p_subtotal_pence), v_redemption;
end;
$$;

revoke all on function public.redeem_promo_code(text, uuid, integer, uuid) from public, anon, authenticated;
grant execute on function public.redeem_promo_code(text, uuid, integer, uuid) to service_role;

drop function if exists public.release_promo_code(uuid);
create or replace function public.release_promo_code(p_redemption_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code uuid;
begin
  delete from public.promo_redemptions where id = p_redemption_id returning promo_code_id into v_code;
  if v_code is null then return; end if;
  -- greatest(...,0): a double release can never drive the count negative.
  update public.promo_codes set redemption_count = greatest(redemption_count - 1, 0) where id = v_code;
end;
$$;

revoke all on function public.release_promo_code(uuid) from public, anon, authenticated;
grant execute on function public.release_promo_code(uuid) to service_role;

-- ── check (authenticated preview) ───────────────────────────────────────────
drop function if exists public.check_promo_code(text);
create or replace function public.check_promo_code(
  p_code text,
  p_subtotal_pence integer default null,
  p_category_id uuid default null
)
returns table (valid boolean, reason text, discount_type text, discount_value integer, discount_pence integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  pc public.promo_codes;
  v_reason text;
begin
  select * into pc from public.promo_codes
    where upper(code) = upper(btrim(coalesce(p_code, '')));
  if not found then return; end if;
  v_reason := public.promo_refusal_reason(pc, auth.uid(), p_subtotal_pence, p_category_id);
  return query select v_reason is null, v_reason, pc.discount_type, pc.discount_value,
    case when v_reason is null then public.promo_discount_pence(pc, p_subtotal_pence) else null end;
end;
$$;

revoke all on function public.check_promo_code(text, integer, uuid) from public, anon;
grant execute on function public.check_promo_code(text, integer, uuid) to authenticated, service_role;

-- ── Sessions (admin tile) ───────────────────────────────────────────────────
create or replace function public.admin_list_user_sessions(p_user_id uuid)
returns table (id uuid, created_at timestamptz, updated_at timestamptz, user_agent text, ip text, aal text)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.created_at, s.updated_at, s.user_agent, host(s.ip), s.aal::text
  from auth.sessions s
  where s.user_id = p_user_id
  order by s.updated_at desc nulls last
  limit 50;
$$;

revoke all on function public.admin_list_user_sessions(uuid) from public, anon, authenticated;
grant execute on function public.admin_list_user_sessions(uuid) to service_role;
