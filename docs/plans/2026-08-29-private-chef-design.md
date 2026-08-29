# Private Chef Service — Design

Date: 2026-08-29
Status: validated with founder (brainstorming session)

## Summary

Add a quote-based "Private Chef" flagship service. Unlike all existing fixed-price
services, pricing is custom: the customer submits an enquiry, an admin calls them,
agrees a price on the phone, and records it. No self-checkout, no Stripe, no
provider matching in V1. The enquiry row is the booking record.

Reference models: TopChef Agency and Fire Group UK — enquiry-based, no listed
prices, premium positioning.

## Decisions (founder-confirmed)

1. **Payment**: admin marks paid manually (cash/bank transfer arranged on the
   call). No Stripe quote-payment link in V1.
2. **Placement**: premium banner above the category grid AND a highlighted first
   tile in the grid, desktop and mobile.
3. **Landing page**: full `/private-chef` page (hero, how-it-works, event types,
   trust signals, enquiry form).
4. **Access**: logged-in customers only. No guest enquiries — reuses phone-OTP
   auth, admin always has a verified number to call.

## Data layer

One migration, one table. Deliberate cuts:

- No `booking_type` column on `service_categories` — the catalog lives in static
  `services-data.ts`; a `bookingType: 'quote'` flag there is sufficient.
- No guest columns — logged-in only.
- No `bookings` table integration — the bookings pipeline is built around SKUs,
  providers, the accept cascade, and payment intents. Forcing a quote service in
  would mean fake SKUs. The enquiry IS the booking for V1. A nullable
  `booking_id` column is kept as a future bridge, unused in V1.

```sql
create table chef_enquiries (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references profiles(id),
  event_type text not null check (event_type in
    ('dinner_party','birthday','corporate','wedding','meal_prep','other')),
  event_date date not null,
  guest_count int not null check (guest_count between 1 and 500),
  cuisine_preferences text,
  dietary_requirements text,
  budget_indication text,
  notes text,
  postcode text,
  status text not null default 'new' check (status in
    ('new','contacted','quoted','confirmed','completed','declined')),
  quoted_price_pence int,
  admin_notes text,
  booking_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
```

`text + check` rather than enums (matches newer migrations; no ALTER TYPE pain).

RLS: customers insert/select their own rows; admins read/update all via the
existing `has_permission` roles pattern. Mirror every grant/revoke in `seed.sql`
(the seed re-grants DML after migrations).

Status flow: `new → contacted → quoted → confirmed → completed`, or `declined`
at any point.

## Customer app

- **Catalog**: add `private-chef` category to `services-data.ts` with an
  optional `bookingType: 'quote'` field on the category type (defaults
  `'fixed'`). No subcategories, no SKUs. Links to `/private-chef`. Icon:
  `ChefHat` (lucide, already installed).
- **Desktop home**: new `PrivateChefBanner` component between hero and
  `CategoryGrid`. Dark card (`bg-ink`), Ember accent; CTA text uses
  `--on-accent` (white-on-accent is banned at 2.8:1).
- **Grid tile**: private-chef renders as the first tile with distinct
  treatment — dark background, "Bespoke quote" instead of "From £XX". One
  conditional branch on `bookingType === 'quote'` inside the existing card, not
  a parallel component.
- **Mobile home**: the same `PrivateChefBanner`, full-width at the top of the
  feed after the hero. One responsive component, not two.
- **Landing page** `/private-chef/page.tsx` inside the `(dashboard)` layout
  (authenticated, AppShell nav for free): hero, 3-step how-it-works
  (Enquire → We call within 2 hours → Chef arrives), event-type chips, trust
  signals, enquiry form.
- **Enquiry form**: single page (8 fields do not justify a wizard). Native
  `<input type="date">` with `min` = today. Submits via a server action (no API
  route). Insert through `getSupabaseServer()` (async, Next 15); RLS pins
  `customer_id = auth.uid()`. Server-side validation at the trust boundary:
  event date ≥ today, guest_count within bounds. Success redirects to
  `/private-chef/thanks` showing a short reference (id prefix).
- **Image**: `public/images/services/private-chef.webp`, same pipeline as the
  other service images.

Skipped: multi-step wizard, budget slider, cuisine multiselect taxonomy — free
text is fine because an admin calls anyway.

## Admin app

- **Nav** (`apps/admin/app/(app)/nav-links.tsx`): "Chef Enquiries" item with
  `ChefHat` icon and a badge showing the `new` count, fetched server-side at
  layout render. No realtime subscription in V1.
- **List** `/chef-enquiries/page.tsx`: server component table, newest first.
  Columns: customer (name + phone), event type, date, guests, budget, status
  pill, created. Status filter via `?status=` searchParam.
- **Detail** `/chef-enquiries/[id]/page.tsx`: full enquiry + customer contact
  block, then one form (server action) with status select, quoted price
  (pounds in UI, pence in DB via existing money helpers), and admin notes.
  Guard: cannot set `confirmed` without a quoted price (server-side).
- **Permissions**: existing `has_permission` pattern; page sits behind the
  admin MFA layout — no bare `getUser()` before MFA (known aal1 pitfall).
- **Customer visibility**: small "Your chef enquiries" status block on the
  customer account/bookings page — RLS already allows the read.

Skipped (add when needed): quote builder / chef assignment (no chef entities
exist yet), enquiry→booking conversion (enquiry is the booking until chefs
become providers), status timeline / audit rows (needed only when multiple
admins work enquiries), realtime badge, list quick-actions.

## Verification

- `pnpm typecheck` + `pnpm build` for customer and admin apps.
- Migration authored as a file in `supabase/migrations/` and applied via CLI
  (not MCP `apply_migration`, which renames versions). `supabase db reset`
  locally to prove seed.sql still works.
- One automated DB test: RLS — customer A cannot read customer B's enquiry;
  anon reads nothing (existing DB test harness).
- Manual E2E loop:
  1. Customer 447700900003 (OTP 123456) → home shows banner (desktop +
     mobile) → `/private-chef` → submit enquiry → thanks page.
  2. Past date and 0 guests rejected server-side.
  3. Admin: badge shows 1 → list → detail → contacted → quote £450 →
     confirmed. Confirm without price blocked.
  4. Customer sees status on account page.
  5. Regression: one normal fixed-price booking flow unaffected.
