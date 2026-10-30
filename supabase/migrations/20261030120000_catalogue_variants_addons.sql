-- Catalogue L4: SKU variants and add-ons (packages/domain/src/catalogue.ts).
--
--   service_sku_variants  mutually exclusive size/type of one SKU; replaces the
--                         SKU price + duration when chosen (pick exactly one).
--   service_sku_addons    optional extras stacked on a SKU, 0..max_quantity each.
--
-- booking_items grows to carry the chosen variant and an add-on receipt, so one
-- SKU can appear twice on a booking in different variants. price_pence /
-- duration_mins on a booking_items row become the LINE totals (variant or SKU
-- base + add-ons), still written only by createBooking via service_role.
--
-- Pricing rules stay in pricing_modifiers (region/time %, applied on top).
-- Questions stay in service_attributes (per SKU); input_type gets a CHECK now
-- that it is the dynamic-question schema (0 live rows at authoring, 2026-10-30).
--
-- ponytail: add-ons are a jsonb snapshot on booking_items, not a child table.
-- It is a receipt, never queried relationally. Promote to booking_item_addons
-- when reporting needs add-on joins.

create table public.service_sku_variants (
  id uuid primary key default gen_random_uuid(),
  sku_id uuid not null references public.service_skus(id) on delete cascade,
  slug text not null,
  name text not null,
  price_pence integer not null check (price_pence >= 0),
  duration_mins integer not null check (duration_mins > 0),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  unique (sku_id, slug)
);

create table public.service_sku_addons (
  id uuid primary key default gen_random_uuid(),
  sku_id uuid not null references public.service_skus(id) on delete cascade,
  slug text not null,
  name text not null,
  price_pence integer not null check (price_pence >= 0),
  duration_mins integer not null default 0 check (duration_mins >= 0),
  max_quantity integer not null default 1 check (max_quantity between 1 and 20),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  unique (sku_id, slug)
);

create index service_sku_variants_sku_idx on public.service_sku_variants (sku_id);
create index service_sku_addons_sku_idx on public.service_sku_addons (sku_id);

-- Same model as service_skus: public catalogue read (inactive rows filtered in the
-- tree query, not RLS), service_role writes. Hosted default ACL grants DML to
-- anon/authenticated on new tables, so name the roles.
alter table public.service_sku_variants enable row level security;
alter table public.service_sku_addons enable row level security;

create policy "catalog sku variants readable" on public.service_sku_variants
  for select to anon, authenticated using (true);
create policy "catalog sku addons readable" on public.service_sku_addons
  for select to anon, authenticated using (true);

revoke all on public.service_sku_variants, public.service_sku_addons from anon, authenticated;
grant select on public.service_sku_variants, public.service_sku_addons to anon, authenticated;
grant all on public.service_sku_variants, public.service_sku_addons to service_role;

-- Dynamic questions: pin the input types the app renders (SkuQuestionInputType).
alter table public.service_attributes
  add constraint service_attributes_input_type_check
  check (input_type in ('text', 'number', 'select', 'boolean'));

-- booking_items: variant + add-on receipt. Existing rows (no variant, no add-ons)
-- stay valid. on delete restrict (default) on variant_id: deactivate, don't delete.
alter table public.booking_items
  add column variant_id uuid references public.service_sku_variants(id),
  -- [{ "addon_id", "name", "price_pence", "duration_mins", "quantity" }, ...]
  add column addons jsonb not null default '[]'::jsonb
    check (jsonb_typeof(addons) = 'array');

create index booking_items_variant_idx on public.booking_items (variant_id) where variant_id is not null;

-- One row per (sku, variant) per booking. NULLS NOT DISTINCT keeps the old
-- one-row-per-sku guarantee for variant-less lines.
alter table public.booking_items
  drop constraint if exists booking_items_booking_id_service_sku_id_key;
alter table public.booking_items
  add constraint booking_items_booking_sku_variant_key
  unique nulls not distinct (booking_id, service_sku_id, variant_id);
