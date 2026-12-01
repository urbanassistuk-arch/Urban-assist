-- Applied to the live project 2026-10-01 via the Supabase MCP (version 20261001023032). Phase 2, Agent D.
-- Admin search/compliance RPCs: paginated, server-side filtering (roadmap #5 U-1, #6 P-1/P-3).
-- Replaces: whole-table provider_training_completions reads (audit M11),
--   provider directory 2000-row postcode/area scans + JS ID-set intersections
--   (lib/admin-providers.ts:139,160), customers 500-row address prefetch
--   (app/(app)/customers/page.tsx:36-45).
-- Pattern follows public.get_admin_financial_dashboard (0021): SECURITY DEFINER,
-- service_role-only EXECUTE, explicit search_path. App-layer admin check stays in
-- requireAdminPermission(); these RPCs are unreachable from anon/authenticated.
-- Verified against packages/db/src/types/generated.ts on 2026-09-30:
--   provider_services(provider_id, category_id, is_active);
--   training_items(id, category_id, pass_score, is_active, gates_category);
--   provider_training_completions(provider_id, item_id, score);
--   profiles(id, full_name, email, role, kyc_status, is_online, is_blocked,
--     rating_avg, created_at, registration_completed);
--   service_categories(id, name, slug);
--   provider_service_areas(provider_id, postcode_pattern);
--   addresses(profile_id, city, postcode).
-- Eligibility rule mirrors completionSatisfiesModule() in
-- packages/domain/src/training/quiz.ts: a gating item is satisfied iff a
-- completion row exists for that item_id AND (pass_score IS NULL OR
-- score >= pass_score). Categories with zero gating items produce no row,
-- mirroring buildOfferedCategoryTrainingRow() returning null.
-- Rollback: drop function public.get_admin_training_compliance(int, int);
--   drop function public.search_admin_providers(text, uuid, text, text, text, text, int, int);
--   drop function public.search_admin_customers(text, text, text, int, int);

-- ---------------------------------------------------------------------------
-- get_admin_training_compliance(p_page, p_page_size): paginated provider ×
-- offered-gated-category compliance rows. total_count = rows before pagination.
-- ---------------------------------------------------------------------------
create or replace function public.get_admin_training_compliance(
  p_page int default 1,
  p_page_size int default 50
)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with params as (
    select greatest(1, coalesce(p_page, 1)) as page,
           greatest(1, least(coalesce(p_page_size, 50), 200)) as page_size
  ),
  offers as (
    select distinct ps.provider_id, ps.category_id
    from public.provider_services ps
    where ps.is_active = true
  ),
  gating as (
    select ti.id, ti.category_id, ti.pass_score
    from public.training_items ti
    where ti.is_active = true
      and ti.gates_category = true
      and ti.category_id is not null
  ),
  satisfied as (
    select o.provider_id,
           o.category_id,
           count(g.id)::integer as required_modules,
           count(c.item_id)::integer as completed_modules
    from offers o
    join gating g on g.category_id = o.category_id
    left join public.provider_training_completions c
      on c.provider_id = o.provider_id
     and c.item_id = g.id
     and (g.pass_score is null or (c.score is not null and c.score >= g.pass_score))
    group by o.provider_id, o.category_id
    having count(g.id) > 0
  ),
  ranked as (
    select s.provider_id,
           coalesce(pr.full_name, pr.email) as provider_name,
           s.category_id,
           sc.name as category_name,
           sc.slug as category_slug,
           s.required_modules,
           s.completed_modules,
           case when s.required_modules > 0
             then s.completed_modules::numeric / s.required_modules
             else null end as completion_rate,
           (s.completed_modules >= s.required_modules) as is_eligible
    from satisfied s
    join public.profiles pr on pr.id = s.provider_id and pr.role = 'provider'
    join public.service_categories sc on sc.id = s.category_id
  ),
  ordered as (
    select * from ranked
    -- provider_id/category_id tie-break: ties on name are common and
    -- LIMIT/OFFSET over a non-total order duplicates/skips rows across pages.
    order by is_eligible asc,
             completion_rate asc nulls last,
             provider_name asc nulls last,
             provider_id asc,
             category_id asc
  ),
  total as (select count(*)::integer as n from ordered),
  page_rows as (
    select * from ordered
    limit (select page_size from params)
    offset ((select page from params) - 1) * (select page_size from params)
  )
  select jsonb_build_object(
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object(
        'providerId', provider_id,
        'providerName', provider_name,
        'categoryId', category_id,
        'categoryName', category_name,
        'categorySlug', category_slug,
        'requiredModules', required_modules,
        'completedModules', completed_modules,
        'completionRate', completion_rate,
        'isEligible', is_eligible
      ) order by is_eligible asc, completion_rate asc nulls last,
                         provider_name asc nulls last, provider_id asc, category_id asc)
      from page_rows
    ), '[]'::jsonb),
    'page', (select page from params),
    'page_size', (select page_size from params),
    'total_count', (select n from total)
  );
$$;

revoke all on function public.get_admin_training_compliance(int, int)
  from public, anon, authenticated;
grant execute on function public.get_admin_training_compliance(int, int)
  to service_role;

-- ---------------------------------------------------------------------------
-- search_admin_providers(...): paginated provider directory with SQL-side
-- filters (replaces JS ID-set intersections in lib/admin-providers.ts:47-84).
-- total_count = matches before pagination. Postcode semantics mirror
-- loadProviderIdsCoveringPostcode(): pattern matches when either side is a
-- prefix of the other (whitespace-insensitive, upper-cased).
-- ---------------------------------------------------------------------------
create or replace function public.search_admin_providers(
  p_kyc text default null,
  p_category_id uuid default null,
  p_training text default null,
  p_postcode text default null,
  p_city text default null,
  p_q text default null,
  p_page int default 1,
  p_page_size int default 20
)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with params as (
    select greatest(1, coalesce(p_page, 1)) as page,
           greatest(1, least(coalesce(p_page_size, 20), 100)) as page_size,
           upper(regexp_replace(coalesce(p_postcode, ''), '\s+', '', 'g')) as q_postcode
  ),
  offers as (
    select distinct ps.provider_id, ps.category_id
    from public.provider_services ps
    where ps.is_active = true
  ),
  gating as (
    select ti.id, ti.category_id, ti.pass_score
    from public.training_items ti
    where ti.is_active = true
      and ti.gates_category = true
      and ti.category_id is not null
  ),
  incomplete_pairs as (
    select o.provider_id, o.category_id
    from offers o
    join gating g on g.category_id = o.category_id
    left join public.provider_training_completions c
      on c.provider_id = o.provider_id
     and c.item_id = g.id
     and (g.pass_score is null or (c.score is not null and c.score >= g.pass_score))
    group by o.provider_id, o.category_id
    having count(g.id) > 0
       and count(c.item_id) < count(g.id)
  ),
  incomplete_providers as (
    select distinct provider_id from incomplete_pairs
  ),
  filtered as (
    select pr.id, pr.full_name, pr.email, pr.is_online, pr.is_blocked,
           pr.kyc_status, pr.rating_avg, pr.created_at
    from public.profiles pr, params
    where pr.role = 'provider'
      and (p_kyc is null or pr.kyc_status::text = p_kyc)
      and (p_q is null or pr.full_name ilike '%' || p_q || '%'
                        or pr.email ilike '%' || p_q || '%')
      and (p_category_id is null
           or exists (select 1 from public.provider_services ps
                      where ps.provider_id = pr.id
                        and ps.category_id = p_category_id
                        and ps.is_active = true))
      and (params.q_postcode = ''
           or exists (select 1 from public.provider_service_areas ar
                      where ar.provider_id = pr.id
                        and (upper(regexp_replace(ar.postcode_pattern, '\s+', '', 'g'))
                               like params.q_postcode || '%'
                             or params.q_postcode
                               like upper(regexp_replace(ar.postcode_pattern, '\s+', '', 'g')) || '%')))
      and (p_city is null
           or exists (select 1 from public.addresses a
                      where a.profile_id = pr.id and a.city ilike '%' || p_city || '%')
           or exists (select 1
                      from public.provider_service_areas ar2
                      where ar2.provider_id = pr.id
                        and exists (select 1 from public.addresses a2
                                    where a2.city ilike '%' || p_city || '%'
                                      and upper(regexp_replace(a2.postcode, '\s+', '', 'g'))
                                            like upper(regexp_replace(ar2.postcode_pattern, '\s+', '', 'g')) || '%')))
      and (p_training is null
           or (p_training = 'incomplete'
               and ((p_category_id is null
                     and pr.id in (select provider_id from incomplete_providers))
                    or (p_category_id is not null
                        and (pr.id, p_category_id) in
                          (select provider_id, category_id from incomplete_pairs))))
           or (p_training = 'eligible'
               and ((p_category_id is null
                     and pr.id not in (select provider_id from incomplete_providers))
                    or (p_category_id is not null
                        and exists (select 1 from offers o
                                    where o.provider_id = pr.id
                                      and o.category_id = p_category_id)
                        and (pr.id, p_category_id) not in
                          (select provider_id, category_id from incomplete_pairs)))))
  ),
  -- id tie-break keeps LIMIT/OFFSET pages stable when created_at collides.
  ordered as (select * from filtered order by created_at desc, id desc),
  total as (select count(*)::integer as n from ordered),
  page_rows as (
    select * from ordered
    limit (select page_size from params)
    offset ((select page from params) - 1) * (select page_size from params)
  )
  select jsonb_build_object(
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id,
        'full_name', full_name,
        'email', email,
        'is_online', is_online,
        'is_blocked', is_blocked,
        'kyc_status', kyc_status,
        'rating_avg', rating_avg,
        'training_incomplete',
          id in (select provider_id from incomplete_providers)
      ) order by created_at desc, id desc)
      from page_rows
    ), '[]'::jsonb),
    'page', (select page from params),
    'page_size', (select page_size from params),
    'total_count', (select n from total)
  );
$$;

revoke all on function public.search_admin_providers(text, uuid, text, text, text, text, int, int)
  from public, anon, authenticated;
grant execute on function public.search_admin_providers(text, uuid, text, text, text, text, int, int)
  to service_role;

-- ---------------------------------------------------------------------------
-- search_admin_customers(p_q, p_city, p_postcode, p_page, p_page_size):
-- paginated customer directory (replaces the 500-row address prefetch +
-- 50-row profile cap in app/(app)/customers/page.tsx:36-73).
-- total_count = matches before pagination.
-- ---------------------------------------------------------------------------
create or replace function public.search_admin_customers(
  p_q text default null,
  p_city text default null,
  p_postcode text default null,
  p_page int default 1,
  p_page_size int default 20
)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with params as (
    select greatest(1, coalesce(p_page, 1)) as page,
           greatest(1, least(coalesce(p_page_size, 20), 100)) as page_size
  ),
  filtered as (
    select pr.id, pr.full_name, pr.email, pr.is_blocked, pr.created_at
    from public.profiles pr
    where pr.role = 'customer'
      and (p_q is null or pr.full_name ilike '%' || p_q || '%'
                        or pr.email ilike '%' || p_q || '%')
      and ((p_city is null and p_postcode is null)
           or exists (select 1 from public.addresses a
                      where a.profile_id = pr.id
                        and (p_city is null or a.city ilike '%' || p_city || '%')
                        and (p_postcode is null
                             or a.postcode ilike p_postcode || '%')))
  ),
  -- id tie-break keeps LIMIT/OFFSET pages stable when created_at collides.
  ordered as (select * from filtered order by created_at desc, id desc),
  total as (select count(*)::integer as n from ordered),
  page_rows as (
    select * from ordered
    limit (select page_size from params)
    offset ((select page from params) - 1) * (select page_size from params)
  )
  select jsonb_build_object(
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id,
        'full_name', full_name,
        'email', email,
        'is_blocked', is_blocked,
        'created_at', created_at
      ) order by created_at desc, id desc)
      from page_rows
    ), '[]'::jsonb),
    'page', (select page from params),
    'page_size', (select page_size from params),
    'total_count', (select n from total)
  );
$$;

revoke all on function public.search_admin_customers(text, text, text, int, int)
  from public, anon, authenticated;
grant execute on function public.search_admin_customers(text, text, text, int, int)
  to service_role;
