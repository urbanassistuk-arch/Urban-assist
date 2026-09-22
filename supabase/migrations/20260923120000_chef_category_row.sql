-- V2 PR1, step 2 of 2: the chef category row.
--
-- APPLY ONLY AFTER the app carrying the catalog.ts filter is deployed. See
-- 20260923110000 for why the split exists.
--
-- DO NOT add chef to apps/customer/lib/services-data.ts. That TS taxonomy is
-- the source of truth and the DB is the copy, guarded in CI
-- (.github/workflows/ci.yml "Seed the service catalogue"). A chef entry there
-- fails two gates by construction: every category needs >=1 subcategory with
-- >=1 service (services-data.test.ts), and every service needs
-- minPricePence > 0. Chef is quote-based with no honest price. The category row
-- is created HERE, by migration only.
--
-- The drift check in scripts/seed-service-skus.mjs is keyed on cat/sub/sku slug
-- triples built from service_skus rows, so a SKU-less category is invisible to
-- it. No CI change.
--
-- min/max price are 0 on purpose: chef is quoted per event and there is no
-- honest "from" price. A SKU-less provider_services save derives price_pence
-- from this, so 0 is the only value that cannot invent a price. Chef rows are
-- excluded from every customer reader regardless, so GBP 0 never renders.

insert into public.service_categories
  (slug, name, icon, description, min_price_pence, max_price_pence, sort_order, is_customer_visible)
values
  (
    'chef-on-demand',
    'Chef on Demand',
    'chef-hat',
    'Private chef for dinner parties and events - quoted per event',
    0,
    0,
    15,
    false
  )
on conflict (slug) do nothing;

comment on column public.service_categories.icon is
  'Keyed to categoryIcons in apps/customer/lib/services-data.ts. chef-hat already maps to lucide ChefHat.';
