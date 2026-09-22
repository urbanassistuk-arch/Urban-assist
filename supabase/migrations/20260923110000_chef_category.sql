-- V2 PR1: Chef on Demand becomes a real, provider-side category — hidden from
-- customers. The bespoke landing page and enquiry form at
-- /services/chef-on-demand are a static route and stay exactly as they are
-- (decision 5); what changes is that a chef is now a row in the catalogue that
-- providers can select, instead of a string typed into a 120-char box.
--
-- DO NOT add chef to apps/customer/lib/services-data.ts. That TS taxonomy is
-- the source of truth and the DB is the copy, guarded in CI
-- (.github/workflows/ci.yml "Seed the service catalogue"). A chef entry there
-- fails two gates by construction: every category needs >=1 subcategory with
-- >=1 service (services-data.test.ts), and every service needs minPricePence > 0.
-- Chef is quote-based with no honest price. The category row is created HERE,
-- by migration only.
--
-- The drift check in scripts/seed-service-skus.mjs is keyed on cat/sub/sku slug
-- triples built from service_skus rows, so a SKU-less category is invisible to
-- it. No CI change.

-- ── 1. Visibility flag ──────────────────────────────────────────────────────
-- Default true leaves all 14 existing categories untouched. RLS cannot filter
-- columns and "categories public read" is `using (true)`, so the customer
-- surface filters in code (apps/customer/lib/catalog.ts) against this flag.

alter table public.service_categories
  add column is_customer_visible boolean not null default true;

comment on column public.service_categories.is_customer_visible is
  'False = provider-side only. Customers reach those through a bespoke route (e.g. /services/chef-on-demand), never through the catalogue tree, search or sitemap.';

-- ── 2. The chef category ────────────────────────────────────────────────────
-- min/max price are 0 on purpose: chef is quoted per event and there is no
-- honest "from" price. A SKU-less provider_services save derives price_pence
-- from this, so 0 is the only value that cannot invent a price. Chef rows are
-- excluded from every customer reader regardless, so £0 never renders.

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
