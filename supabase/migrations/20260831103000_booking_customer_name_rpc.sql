-- Providers could not read their own booking's customer name, so CUSTOMER
-- rendered as "—" on every job statement. `profiles` has exactly two SELECT
-- policies -- "read own profile" (self or a permissioned admin) and "read
-- provider public fields" (role = 'provider') -- and neither covers a provider
-- reading the customer they were assigned to.
--
-- This is an RPC rather than a new RLS policy on purpose. SELECT is granted to
-- `authenticated` on EVERY column of public.profiles, including nino,
-- utr_number, bank_account_number, bank_sort_code, date_of_birth and email.
-- RLS is row-level: a policy wide enough to expose full_name would expose all
-- of those to the provider in the same row. A security definer function is the
-- only way to return one column and nothing else.
--
-- The name is masked to first name + last initial. A provider needs to know
-- who is at the address, not the customer's full legal identity.

create or replace function public.booking_customer_name(p_booking_id uuid)
returns text
language sql
security definer
set search_path = public
stable
as $$
  select case
           when nullif(btrim(p.full_name), '') is null then null
           when position(' ' in btrim(p.full_name)) = 0 then btrim(p.full_name)
           else split_part(btrim(p.full_name), ' ', 1)
                || ' '
                || upper(left(split_part(btrim(p.full_name), ' ', -1), 1))
                || '.'
         end
  from bookings b
  join profiles p on p.id = b.customer_id
  where b.id = p_booking_id
    -- The whole access check. auth.uid() is the caller, never an argument, so
    -- a provider cannot pass someone else's id in and read their customers.
    and b.provider_id = auth.uid();
$$;

-- Functions are EXECUTE-to-PUBLIC by default; an anonymous caller has no
-- auth.uid() and would get null rows, but revoking is cheaper than reasoning
-- about it every time this file is read.
revoke execute on function public.booking_customer_name(uuid) from public, anon;
grant execute on function public.booking_customer_name(uuid) to authenticated;

comment on function public.booking_customer_name(uuid) is
  'Masked customer name (first name + last initial) for a booking the calling provider is assigned to. Security definer because authenticated holds SELECT on every profiles column, so an RLS policy cannot narrow this to one field.';
