# Plan: one service-card design system (for Codex execution)

Goal: every card that represents a bookable service or a service group uses ONE
visual language. Today there are six divergent treatments. This plan defines the
canonical spec (derived from the incumbent majority + docs/DESIGN-customer.md's
premium/warm/calm direction) and lists the exact migrations.

## Canonical card spec (source of truth)

All values already exist in the codebase — this standardizes, it does not invent.

| Token | Value |
| --- | --- |
| Container | `rounded-2xl border border-hairline bg-white shadow-card overflow-hidden` |
| Hover | `transition duration-base hover:-translate-y-0.5 hover:shadow-hero hover:border-accent/40` |
| Tap (interactive) | `tap` utility + `active:scale-[0.98]` on buttons only, not on link cards |
| Image block | `aspect-[4/3] w-full object-cover bg-surface-sunk` (photo) — icon fallback centered on the same `bg-surface-sunk` block, never a gradient tile |
| Title | `text-[13px]`–`text-[16px]` `font-extrabold text-ink` (size by variant), hover `group-hover:text-accent-deep` |
| Description | `text-[11px]`–`text-[13px] text-muted`, `line-clamp-1/2` |
| Price | `font-mono-utility font-extrabold text-ink` — pattern `From {pence(x)}`; accent-colored price is NOT canonical |
| Badge (Popular etc.) | pill `rounded-md bg-accent/10 px-2 py-1 text-[11px] font-extrabold uppercase text-accent-deep` *(erratum 2026-08-23: originally specified `text-[10px]`, which contradicted DESIGN-customer §3’s 11px floor and the ui README ban on `text-[10px]`. The floor wins; shipped badges are 11px.)* with a lucide glyph (`Flame`), **never an emoji** |
| Content padding | `p-4` (tiles), `p-4 sm:p-5` (rows) |
| Inner image radius (when image is inset, not full-bleed) | `rounded-xl` |

Variant taxonomy (same skin, three layouts):

1. **Tile** — image top (4:3 full-bleed), text below. Used by: catalog category
   cards, home explore grid, Browse-by-type, ServiceCard grids.
2. **Row** — image left (`h-24 w-24 sm:h-32 sm:w-32 rounded-xl` inset), content
   middle, price/CTA right. Used by: subcategory service list.
3. **Mini** — thumb left (`aspect-[4/3] w-[38%] rounded-xl` inset), text right.
   Used by: "Most booked near you", trending rows.

## Migrations (ordered)

### 1. `apps/customer/components/services/service-card.tsx` (the outlier — main work)

Currently: `rounded-lg`, no shadow, gradient icon tile
(`bg-gradient-to-br from-accent/10`), `⭐ Popular` EMOJI badge, accent-colored
price, `hover:border-accent hover:shadow-sm hover:shadow-accent/20`.
Rebuild to canonical **Tile**:

- Container/hover per spec table.
- Image block: `aspect-[4/3]` `bg-surface-sunk` (drop the sm:aspect-square and
  the gradient), `SubcategoryIcon` unchanged inside.
- Badge: `Flame` lucide pill per spec (import from lucide-react), delete the ⭐.
- Price: `font-mono-utility text-[12px] font-extrabold text-ink`,
  drop the accent-deep colored span.
- Keep props, href logic, line-clamps.

### 2. `apps/customer/app/(dashboard)/services/[category]/[subcategory]/subcategory-client.tsx`

Service rows already match Row variant. Only deltas:

- Ensure hover state matches spec (`hover:border-accent/40` exists; add
  `hover:-translate-y-0.5 hover:shadow-hero`? NO — rows with in-card buttons do
  not lift; keep border-accent hover only. This is the one deliberate variant
  difference; note it in code comment).
- Badge pill: already `rounded-md bg-accent/10 … text-accent-deep` — confirm
  matches spec exactly (10px, extrabold, uppercase, Flame for popular).
- Price: confirm `font-mono-utility` on the `From £x` line; fix if plain font.

### 3. `apps/customer/app/(dashboard)/services/[category]/page.tsx` (Browse-by-type tiles)

Already near-canonical Tile. Deltas: confirm hover set matches spec exactly and
title uses `group-hover:text-accent-deep` (it does); no other change.

### 4. `apps/customer/app/(dashboard)/services/catalog-client.tsx`

Category cards + Most-booked minis: add `border border-hairline` (currently
borderless shadow-only) so every card shares one edge treatment. Keep
`hover:shadow-hero -translate-y-0.5`; add `hover:border-accent/40`.

### 5. Home page cards (`apps/customer/lib/homepage-data.ts` consumers / explore grid + trending)

Locate the home "Explore our services" and "Trending Services" card markup
(grep `Explore our services` / `Trending Services` under apps/customer). Apply
the same deltas as #4 (border-hairline + unified hover). Do not change layout
composition (big card + small cards rhythm stays).

### 6. `apps/customer/components/services/browse-client.tsx` + `provider-profile-client.tsx`

Provider cards and provider service rows are provider surfaces, not service
cards — only align the shared skin: `rounded-xl` → `rounded-2xl` on card
containers, badge pills to spec. No layout change.

### Bans to enforce while touching these files

- No emoji in UI (⭐ etc.) — lucide glyphs only.
- No gradient image tiles — photos on `bg-surface-sunk`.
- No `rounded-lg` card containers.
- White-on-accent text stays banned (use `text-on-accent` tokens as-is).

## Verification (Claude runs after Codex)

1. `pnpm typecheck` && `pnpm test` && `pnpm --filter @urban-assist/customer build`.
2. Screenshot sweep: `/` (explore + trending), `/services`, `/services/cleaning`,
   `/services/cleaning/home-cleaning`, `/services/cleaning/home-cleaning/<any service>`
   detail page grid — every card shares radius/border/shadow/hover/badge/price.
3. Grep gates: zero `⭐` in apps/customer; zero `rounded-lg` on card containers
   in the six files above; every `From {pence` line inside a card is
   `font-mono-utility`.

## Out of scope

- Booking flow, cart, provider matching logic.
- Asset generation (tracked separately in
  `apps/customer/public/images/services/README.md` § Wanted assets).
- `.agents/.claude/.cursor/.opencode`, `supabase/`.
