-- V2 PR1, step 1 of 2: the visibility flag ONLY.
--
-- Split from the row insert on purpose. The two halves want opposite deploy
-- orders and shipping them together opens a leak window whichever way you go:
--
--   * column before the app deploys  -> harmless, nothing references it yet
--   * chef ROW before the app deploys -> the deployed catalog.ts has no filter,
--     so a "Chef on Demand" tile with a GBP 0 span appears in the customer grid,
--     search and the sitemap
--   * app before the column exists   -> PostgREST answers 42703, categories
--     comes back null and the customer catalogue silently falls back to the
--     static taxonomy
--
-- So: this file, then deploy, then 20260922211024 inserts the row.
--
-- Default true leaves all 14 existing categories untouched. RLS cannot filter
-- columns and "categories public read" is using(true), so the customer surface
-- filters in code (apps/customer/lib/catalog.ts) against this flag.

alter table public.service_categories
  add column is_customer_visible boolean not null default true;

comment on column public.service_categories.is_customer_visible is
  'False = provider-side only. Customers reach those through a bespoke route (e.g. /services/chef-on-demand), never through the catalogue tree, search or sitemap.';
