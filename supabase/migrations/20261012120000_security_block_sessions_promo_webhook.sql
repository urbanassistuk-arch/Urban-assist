-- PR1 (admin 16-module plan, phase 0 — security).
--
-- 1. Blocking a user did not end their access: profiles.is_blocked was only
--    consulted at booking creation (customers) and in the matching SQL
--    (providers). A blocked provider could keep using the app, messaging,
--    and hitting every API route. The admin app now bans the auth user
--    (auth.admin.updateUserById ban_duration), and the two block RPCs delete
--    the user's auth.sessions so refresh tokens die at the same moment.
-- 2. promo_codes was enumerable by ANY signed-in user (20260901091125 left a
--    using(true) policy for authenticated). The account page's "available
--    offers" list moves to service_role; authenticated now only sees codes
--    it has redeemed (the embed on bookings keeps working). The book-flow
--    typed-code check goes through check_promo_code(), which applies the
--    same predicates as redeem_promo_code so the UI can no longer show a
--    discount the redeem step then refuses.
-- 3. The 0014 support-ticket pg_net trigger is dead (202607220008 already
--    no-ops without the Vault secret, and the edge function was never wired
--    in production). Drop it and the function; the email in /api/support is
--    the live notification path.

-- ── 1a. Session revocation ──────────────────────────────────────────────────
-- postgres (the definer) holds DELETE on auth.sessions; auth.refresh_tokens
-- cascades from it. service_role only: nothing in a user session may call it.
create or replace function public.admin_revoke_user_sessions(p_user_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role' then
    raise exception 'forbidden';
  end if;
  delete from auth.sessions where user_id = p_user_id;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.admin_revoke_user_sessions(uuid) from public, anon, authenticated;
grant execute on function public.admin_revoke_user_sessions(uuid) to service_role;

-- ── 1b. Block RPCs also revoke sessions ─────────────────────────────────────
-- Same signatures as 202608030005 / 202607210002; body gains the revoke and
-- records the count in the audit context.
create or replace function public.admin_set_customer_blocked(
  p_customer_id uuid,
  p_is_blocked boolean,
  p_reason text,
  p_actor_user_id uuid,
  p_ip_address inet default null,
  p_user_agent text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_previous boolean;
  v_actor_role text;
  v_revoked integer := 0;
begin
  if not (
    public.has_admin_role(p_actor_user_id, 'super_admin')
    or public.has_admin_role(p_actor_user_id, 'support_agent')
  ) then raise exception 'forbidden'; end if;
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role'
    and auth.uid() is distinct from p_actor_user_id then
    raise exception 'actor_mismatch';
  end if;
  if p_is_blocked and length(btrim(coalesce(p_reason, ''))) < 3 then
    raise exception 'block_reason_required';
  end if;

  select is_blocked into v_previous
  from public.profiles
  where id = p_customer_id and role = 'customer'
  for update;
  if not found then raise exception 'customer_not_found'; end if;

  if v_previous = p_is_blocked then return p_is_blocked; end if;

  update public.profiles set is_blocked = p_is_blocked where id = p_customer_id;
  if p_is_blocked then
    v_revoked := public.admin_revoke_user_sessions(p_customer_id);
  end if;

  select ar.code into v_actor_role
  from public.admin_user_roles aur
  join public.admin_roles ar on ar.id = aur.role_id
  where aur.user_id = p_actor_user_id and ar.code in ('super_admin', 'support_agent')
  order by case ar.code when 'super_admin' then 1 else 2 end
  limit 1;

  insert into audit.admin_action_logs (
    actor_user_id, actor_role_code, action_type, entity_type, entity_id,
    context, ip_address, user_agent
  ) values (
    p_actor_user_id, v_actor_role,
    case when p_is_blocked then 'BLOCK_CUSTOMER' else 'UNBLOCK_CUSTOMER' end,
    'customer', p_customer_id,
    jsonb_build_object(
      'previous_is_blocked', v_previous,
      'is_blocked', p_is_blocked,
      'reason', nullif(btrim(p_reason), ''),
      'sessions_revoked', v_revoked
    ),
    p_ip_address, p_user_agent
  );
  return p_is_blocked;
end;
$$;

create or replace function public.admin_set_provider_blocked(
  p_provider_id uuid,
  p_is_blocked boolean,
  p_reason text,
  p_actor_user_id uuid,
  p_ip_address inet default null,
  p_user_agent text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_previous boolean;
  v_actor_role text;
  v_revoked integer := 0;
begin
  if not (
    public.has_admin_role(p_actor_user_id, 'super_admin')
    or public.has_admin_role(p_actor_user_id, 'ops_admin')
  ) then raise exception 'forbidden'; end if;
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role'
    and auth.uid() is distinct from p_actor_user_id then
    raise exception 'actor_mismatch';
  end if;
  if p_is_blocked and length(btrim(coalesce(p_reason, ''))) < 3 then
    raise exception 'block_reason_required';
  end if;

  select is_blocked into v_previous
  from public.profiles
  where id = p_provider_id and role = 'provider'
  for update;
  if not found then raise exception 'provider_not_found'; end if;

  if v_previous = p_is_blocked then return p_is_blocked; end if;

  update public.profiles set is_blocked = p_is_blocked where id = p_provider_id;
  if p_is_blocked then
    v_revoked := public.admin_revoke_user_sessions(p_provider_id);
  end if;

  select ar.code into v_actor_role
  from public.admin_user_roles aur
  join public.admin_roles ar on ar.id = aur.role_id
  where aur.user_id = p_actor_user_id and ar.code in ('super_admin', 'ops_admin')
  order by case ar.code when 'super_admin' then 1 else 2 end
  limit 1;

  insert into audit.admin_action_logs (
    actor_user_id, actor_role_code, action_type, entity_type, entity_id,
    context, ip_address, user_agent
  ) values (
    p_actor_user_id, v_actor_role,
    case when p_is_blocked then 'BLOCK_PROVIDER' else 'UNBLOCK_PROVIDER' end,
    'provider', p_provider_id,
    jsonb_build_object(
      'previous_is_blocked', v_previous,
      'is_blocked', p_is_blocked,
      'reason', nullif(btrim(p_reason), ''),
      'sessions_revoked', v_revoked
    ),
    p_ip_address, p_user_agent
  );
  return p_is_blocked;
end;
$$;

-- Grants unchanged from the originals (service_role only); restated so a
-- fresh stack matches regardless of default ACL.
revoke all on function public.admin_set_customer_blocked(uuid, boolean, text, uuid, inet, text)
  from public, anon, authenticated;
grant execute on function public.admin_set_customer_blocked(uuid, boolean, text, uuid, inet, text)
  to service_role;
revoke all on function public.admin_set_provider_blocked(uuid, boolean, text, uuid, inet, text)
  from public, anon, authenticated;
grant execute on function public.admin_set_provider_blocked(uuid, boolean, text, uuid, inet, text)
  to service_role;

-- ── 2. promo_codes: no enumeration by signed-in users ───────────────────────
drop policy if exists "promo authenticated read" on public.promo_codes;
-- Own redemptions only. bookings RLS already scopes customers to their rows,
-- so this subquery sees exactly the caller's bookings.
create policy "promo own redemptions read" on public.promo_codes
  for select to authenticated
  using (
    exists (
      select 1 from public.bookings b
      where b.promo_code_id = promo_codes.id
        and b.customer_id = (select auth.uid())
    )
  );

-- Typed-code check for the booking wizard. Same predicates as
-- redeem_promo_code (202607210004) minus the write; returns no row for an
-- unknown, expired or exhausted code, and never exposes codes the caller
-- did not type.
create or replace function public.check_promo_code(p_code text)
returns table (discount_type text, discount_value integer)
language sql
security definer
set search_path = ''
stable
as $$
  select pc.discount_type, pc.discount_value
  from public.promo_codes pc
  where upper(pc.code) = upper(btrim(coalesce(p_code, '')))
    and (pc.expires_at is null or pc.expires_at > now())
    and (pc.max_redemptions is null or pc.redemption_count < pc.max_redemptions)
  limit 1;
$$;

revoke all on function public.check_promo_code(text) from public, anon;
grant execute on function public.check_promo_code(text) to authenticated, service_role;

-- ── 3. Dead support-ticket webhook ──────────────────────────────────────────
drop trigger if exists on_support_ticket_insert on public.support_tickets;
drop function if exists public.trigger_support_webhook();
