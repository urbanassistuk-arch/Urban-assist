-- Coverage check for the booking funnel (PR4): is_postcode_covered tells the
-- customer-side gate whether any eligible provider serves a postcode BEFORE a
-- booking row exists. The eligibility predicate is copied VERBATIM from the
-- newest get_assignment_candidates (20260904071917_assignment_match_signals.sql)
-- so the two can never disagree: approved + registered + unblocked provider,
-- active provider_services row, a matching provider_service_areas pattern
-- (prefix match on the spaceless upper postcode), and training eligibility.
-- Coverage is category-scoped there, hence the optional category argument.
--
-- Blocking behaviour ships behind NEXT_PUBLIC_COVERAGE_GATE (default off):
-- the RPC, tests and wiring land regardless; the owner flips the flag after
-- reading the live coverage inventory (D0: 2 patterns on 2026-09-05).

create or replace function public.is_postcode_covered(p_postcode text, p_category_id uuid default null)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.provider_service_areas psa
    join public.profiles p on p.id = psa.provider_id
      and p.role = 'provider' and p.kyc_status = 'approved'
      and p.registration_completed and not p.is_blocked
    join public.provider_services ps on ps.provider_id = p.id and ps.is_active
      and (p_category_id is null or ps.category_id = p_category_id)
    where (psa.category_id is null or p_category_id is null or psa.category_id = p_category_id)
      and upper(replace(p_postcode, ' ', '')) like upper(replace(psa.postcode_pattern, ' ', '')) || '%'
      and (p_category_id is null or public.provider_is_training_eligible(p.id, p_category_id))
  );
$$;

-- Every new function/table is auto-granted to anon: name the roles.
revoke all on function public.is_postcode_covered(text, uuid) from public, anon, authenticated;
grant execute on function public.is_postcode_covered(text, uuid) to anon, authenticated;
