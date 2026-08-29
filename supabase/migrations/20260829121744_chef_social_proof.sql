-- Chef on Demand: anonymized social proof for the S2 landing page
-- (docs/chef-mobile-ui-improvements.md §1A, honest variant).
-- Customers cannot read other customers' chef_bookings (RLS), so a security
-- definer function exposes ONLY non-identifying aggregates: guest count,
-- cuisine, time slot and a booked-at timestamp — never address, postcode,
-- notes, ids or names.

create or replace function public.chef_social_proof()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
select jsonb_build_object(
  'recent', coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'guest_count', r.guest_count,
        'cuisine', r.cuisine,
        'time_slot', r.time_slot,
        'booked_at', r.updated_at
      ) order by r.updated_at desc)
    from (
      select cb.guest_count, cb.cuisine, cb.time_slot, cb.updated_at
      from public.chef_bookings cb
      where cb.status in ('confirmed', 'completed')
      order by cb.updated_at desc
      limit 8
    ) r), '[]'::jsonb),
  'week_count', (
    select count(*)
    from public.chef_bookings cb
    where cb.created_at > now() - interval '7 days'
      and cb.status <> 'cancelled'
  )
);
$$;

-- Public by design: the landing page is browsable logged-out and the payload
-- is anonymized aggregate data.
revoke execute on function public.chef_social_proof() from public;
grant execute on function public.chef_social_proof() to anon, authenticated;
