-- Phase 2.2 (F3): Account deletion anonymise-then-delete RPC + FK retention.
--
-- Calling auth.admin.deleteUser() alone fails with FK violations on bookings,
-- chef_bookings, reviews, support_tickets, and referrals (NO ACTION), while
-- ON DELETE CASCADE on wallet_ledger, provider_ledger, payouts, and chef_reviews
-- destroys accounting/tax records that must survive six years under UK law.
--
-- Changes:
--   1. Make retained history user/address FKs nullable with ON DELETE SET NULL.
--   2. Guard recompute_rating() when target_id is NULL on an anonymised review.
--   3. Add public.anonymise_user_account(uuid) SECURITY DEFINER RPC (service_role
--      only) that atomically validates active obligations, scrubs PII, detaches
--      retained records, and removes ephemeral personal rows before auth deletion.

alter table public.bookings alter column customer_id drop not null;
alter table public.bookings alter column address_id drop not null;

alter table public.bookings drop constraint if exists bookings_customer_id_fkey;
alter table public.bookings
  add constraint bookings_customer_id_fkey
  foreign key (customer_id) references public.profiles(id) on delete set null;

alter table public.bookings drop constraint if exists bookings_provider_id_fkey;
alter table public.bookings
  add constraint bookings_provider_id_fkey
  foreign key (provider_id) references public.profiles(id) on delete set null;

alter table public.bookings drop constraint if exists bookings_address_id_fkey;
alter table public.bookings
  add constraint bookings_address_id_fkey
  foreign key (address_id) references public.addresses(id) on delete set null;

alter table public.chef_bookings alter column customer_id drop not null;
alter table public.chef_bookings drop constraint if exists chef_enquiries_customer_id_fkey;
alter table public.chef_bookings
  add constraint chef_enquiries_customer_id_fkey
  foreign key (customer_id) references public.profiles(id) on delete set null;

alter table public.reviews alter column author_id drop not null;
alter table public.reviews alter column target_id drop not null;
alter table public.reviews drop constraint if exists reviews_author_id_fkey;
alter table public.reviews
  add constraint reviews_author_id_fkey
  foreign key (author_id) references public.profiles(id) on delete set null;

alter table public.reviews drop constraint if exists reviews_target_id_fkey;
alter table public.reviews
  add constraint reviews_target_id_fkey
  foreign key (target_id) references public.profiles(id) on delete set null;

create or replace function public.recompute_rating()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if new.target_id is null then
    return new;
  end if;

  update public.profiles
  set rating_avg = coalesce(
        (select avg(r.rating)::numeric(3,2) from public.reviews r
          where r.target_id = new.target_id and r.hidden_at is null),
        0
      ),
      rating_count = (
        select count(*)::integer from public.reviews r
        where r.target_id = new.target_id and r.hidden_at is null
      )
  where id = new.target_id;
  return new;
end;
$function$;

alter table public.chef_reviews alter column author_id drop not null;
alter table public.chef_reviews drop constraint if exists chef_reviews_author_id_fkey;
alter table public.chef_reviews
  add constraint chef_reviews_author_id_fkey
  foreign key (author_id) references public.profiles(id) on delete set null;

alter table public.wallet_ledger alter column profile_id drop not null;
alter table public.wallet_ledger drop constraint if exists wallet_ledger_profile_id_fkey;
alter table public.wallet_ledger
  add constraint wallet_ledger_profile_id_fkey
  foreign key (profile_id) references public.profiles(id) on delete set null;

alter table public.provider_ledger alter column provider_id drop not null;
alter table public.provider_ledger drop constraint if exists provider_ledger_provider_id_fkey;
alter table public.provider_ledger
  add constraint provider_ledger_provider_id_fkey
  foreign key (provider_id) references public.profiles(id) on delete set null;

alter table public.payouts alter column provider_id drop not null;
alter table public.payouts drop constraint if exists payouts_provider_id_fkey;
alter table public.payouts
  add constraint payouts_provider_id_fkey
  foreign key (provider_id) references public.profiles(id) on delete set null;

alter table public.support_tickets alter column raised_by drop not null;
alter table public.support_tickets drop constraint if exists support_tickets_raised_by_fkey;
alter table public.support_tickets
  add constraint support_tickets_raised_by_fkey
  foreign key (raised_by) references public.profiles(id) on delete set null;

alter table public.referrals drop constraint if exists referrals_redeemed_by_fkey;
alter table public.referrals
  add constraint referrals_redeemed_by_fkey
  foreign key (redeemed_by) references public.profiles(id) on delete set null;

create or replace function public.anonymise_user_account(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_wallet_balance bigint;
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role'
     and current_user <> 'postgres' then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if p_user_id is null then
    return jsonb_build_object('ok', false, 'reason', 'invalid_user_id');
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('anonymise_user:' || p_user_id::text, 0)
  );
  perform 1 from public.profiles where id = p_user_id for update;

  if exists (select 1 from public.admin_user_roles where user_id = p_user_id)
     or exists (select 1 from audit.admin_action_logs where actor_user_id = p_user_id) then
    return jsonb_build_object(
      'ok', false,
      'reason', 'Admin accounts cannot be deleted through self-service.'
    );
  end if;

  if exists (
    select 1
    from public.bookings
    where (customer_id = p_user_id or provider_id = p_user_id)
      and status in ('pending_match', 'assigned', 'on_the_way', 'arrived', 'in_progress')
  ) then
    return jsonb_build_object(
      'ok', false,
      'reason', 'You have an active booking. It must finish before you can delete your account.'
    );
  end if;

  -- A confirmed chef booking still holds a date and an address the chef needs.
  if exists (
    select 1
    from public.chef_bookings
    where customer_id = p_user_id
      and status = 'confirmed'
  ) then
    return jsonb_build_object(
      'ok', false,
      'reason', 'You have a confirmed chef booking. It must finish before you can delete your account.'
    );
  end if;

  select coalesce(sum(amount_pence), 0)::bigint
  into v_wallet_balance
  from public.wallet_ledger
  where profile_id = p_user_id;

  if v_wallet_balance > 0 then
    return jsonb_build_object(
      'ok', false,
      'reason', 'Your wallet still holds a balance. Spend or withdraw it before deleting your account.'
    );
  end if;

  if exists (
    select 1
    from public.payouts
    where provider_id = p_user_id
      and status = 'pending'
  ) then
    return jsonb_build_object(
      'ok', false,
      'reason', 'You have a pending payout. Wait for it to settle before deleting your account.'
    );
  end if;

  -- Scrub user-entered PII and detach retained records before deleting profile/auth.
  update public.bookings
  set notes = null,
      customer_id = null,
      address_id = null
  where customer_id = p_user_id;

  update public.bookings
  set provider_id = null
  where provider_id = p_user_id;

  update public.bookings
  set preferred_provider_id = null
  where preferred_provider_id = p_user_id;

  update public.chef_bookings
  set customer_id = null,
      address = '[deleted]',
      postcode = null,
      dietary_requirements = null,
      notes = null,
      triage = null
  where customer_id = p_user_id;

  update public.reviews
  set author_id = null
  where author_id = p_user_id;

  update public.reviews
  set target_id = null
  where target_id = p_user_id;

  update public.chef_reviews
  set author_id = null
  where author_id = p_user_id;

  update public.wallet_ledger
  set profile_id = null
  where profile_id = p_user_id;

  update public.provider_ledger
  set provider_id = null
  where provider_id = p_user_id;

  update public.payouts
  set provider_id = null
  where provider_id = p_user_id;

  update public.support_tickets
  set raised_by = null,
      evidence_url = null
  where raised_by = p_user_id;

  update public.referrals
  set redeemed_by = null
  where redeemed_by = p_user_id;

  update public.analytics_events
  set profile_id = null
  where profile_id = p_user_id;

  delete from public.messages where sender_id = p_user_id;
  delete from public.addresses where profile_id = p_user_id;
  delete from public.fcm_tokens where profile_id = p_user_id;
  delete from public.provider_sensitive_details where provider_id = p_user_id;
  delete from public.provider_documents where provider_id = p_user_id;
  delete from public.provider_location where provider_id = p_user_id;

  update public.profiles
  set full_name = null,
      email = null,
      phone = null,
      avatar_url = null,
      bio = null,
      business_name = null,
      stripe_account_id = null
  where id = p_user_id;

  return jsonb_build_object('ok', true);
end;
$function$;

revoke all on function public.anonymise_user_account(uuid) from public, anon, authenticated;
grant execute on function public.anonymise_user_account(uuid) to service_role;
