# Urban Company → Urban Assist UI adaptation plan

Goal: study Urban Company's product UI end-to-end — mobile-app-style small-screen web AND full desktop browser layouts — across every visual and structural dimension (typography, spacing, color usage, imagery, video, marketing/promo banners, header, footer, cards, rails, trust signals, motion, sheets, sticky CTAs), then **adapt the patterns that make UC convert into Urban Assist without copying its identity or its dishonest-for-us content**. This document is the working brief for the executing agent (Antigravity or Claude Code). Execute phases in order; each phase ends with the verification gate.

Reference: https://www.urbancompany.com (city pages, e.g. `/kolkata/homes`), plus their mobile-web experience at 375px. UA repo surfaces live under `apps/customer/app`.

---

## 0. Non-negotiables (read before analyzing anything)

These override anything observed on Urban Company. Violating them = rejected PR, regardless of how good UC looks.

1. **Identity is fixed.** Palette v2 tokens only (`docs/DESIGN-customer.md` §2 — Neutral `#F9F9F9`, Marine `#004E72`, Ink `#092634`, Ember `#FF6E42` + documented ramps). Fonts: Outfit + JetBrains Mono utility. Never introduce UC's purple/black branding, never use raw hex in components — tokens only. Primary CTA is Ember fill + Ink text (`text-on-accent`); white-on-accent is banned (2.8:1).
2. **Honest V1** (standing rejections, repeatedly re-litigated and always rejected — do not propose again):
   - No fabricated ratings, review counts, customer-scale claims ("12M+ customers"), or availability labels ("Same-day slots") — assignment is manual, availability data does not exist.
   - No fake service bundles/packages, no invented prices. All catalog content traces to Supabase (`getCatalogTree`, `getHomepageData`).
   - No DBS/vetting claims beyond what provider records support.
   - No autoplay video. Video only user-initiated, with poster + reduced-motion fallback. UC's autoplaying hero loops are explicitly rejected.
   - Surfaces hide rather than fabricate (pattern: top-pros section renders nothing without real rated pros; most-booked rail hides below 3 unique categories).
3. **UK positioning.** £ with pence, postcodes, UK service vocabulary (end-of-tenancy clean, flat-pack assembly, boiler service, garden tidy-up). Never carry over Indian content, ₹, PIN codes, or UC's service names verbatim.
4. **AA floor.** Contrast pairs per DESIGN §2.4; ≥11px text; 48px `tap` targets; `prefers-reduced-motion` honored; focus ring never removed.
5. **Process.** DESIGN-customer.md is law — extend it when a new pattern is adopted, in the same PR. Colors/spacing/motion via existing tokens (`tailwind-preset.js`). Typecheck all apps + `next build` customer before any PR. Run `graphify update .` after code changes. One PR per phase.

---

## 1. Capture pass (analysis input)

Build the reference inventory before changing anything. Output: `docs/uc-reference/` — screenshots + one `NOTES.md` per surface.

For each UC surface, capture **375×812** and **1440×900**, top-to-bottom (scrolled sections included):

| UC surface | Why |
|---|---|
| City home (`/kolkata/homes` or geolocated equivalent) | hero, search, category grid, most-booked rails, promo banners, trust strip |
| Category page (e.g. bathroom cleaning) | sub-service nav, service cards, price anchoring, sticky cart |
| Service detail / package sheet | option pickers, inclusions/exclusions, review presentation, FAQ |
| Checkout / slot selection | stepper, date/time picker, address entry, payment summary |
| Account / bookings list | order cards, status presentation |
| Footer (any page, desktop) | information architecture, link taxonomy, legal/trust rows |

Record per screenshot in NOTES.md, measured not guessed (use devtools computed styles):
- **Typography**: family, sizes, weights, line-heights, letter-spacing per role (display, section head, card title, body, meta, price). Type scale ratio.
- **Spacing**: section vertical rhythm, card gaps, container max-width, side padding, safe-area handling.
- **Color usage**: how many hues per screen, what carries accent vs neutral, where price/rating colors sit.
- **Imagery**: photo aspect ratios, crop style, corner radii, when photo vs icon vs illustration is used, thumbnail sizes.
- **Video**: where used, autoplay or tap, dimensions (record it, then apply constraint 0.2 — we adapt the *slot*, not the autoplay).
- **Promo/marketing banners**: count per page, position in scroll order, layout (text/image split), CTA style.
- **Header**: heights (mobile vs desktop), what stays sticky, search prominence, location control.
- **Footer**: column count, link groups, app badges, trust logos, legal density.
- **Rails/cards**: card widths, cards-per-viewport, snap behavior, "See all" affordances.
- **Trust**: where ratings/counts/badges appear relative to price and CTA.
- **Motion**: transitions on sheet open, add-to-cart, tab switches (150–250ms class or slower?).
- **Sticky elements**: bottom CTA bars, cart pills, tab bars — trigger points and heights.

Tooling: chrome-devtools MCP (navigate, resize, screenshot, evaluate `getComputedStyle`). UC may geo-block or A/B: note variant seen; do not fight it.

## 2. Gap matrix (analysis output)

One table, `docs/uc-reference/GAP-MATRIX.md`. Every observed pattern gets a row:

| UC pattern | Evidence (screenshot) | UA current state (route/component) | Decision | Reason |
|---|---|---|---|---|

Decision ∈ **adopt** (pattern fits as-is, reskinned in UA tokens) / **adapt** (structure yes, content or behavior changed for UK/honest-V1) / **reject** (violates §0 or is noise). Every reject cites the §0 rule. Every adopt/adapt names the target UA file(s).

UA current state is discoverable via `graphify query` and the shipped surfaces: UC-style mobile home (`mobile-home.tsx`), services rail + location bar (`services/page.tsx`), UC-style select-a-service sheets (`catalog-client.tsx`), AppShell header/tab bar, footer (`footer.tsx`). Do not re-propose what already shipped.

## 3. Implementation phases

Ordered by user impact; one PR each; skip a phase if its gap-matrix rows are all "already shipped".

- **P1 — Typography & spacing normalization.** Apply the measured UC scale *lessons* (not values verbatim) to DESIGN §3/§4 and fix drift across customer routes: consistent section rhythm, card title/meta sizes, price treatment. Mostly class-level sweeps.
- **P2 — Category & service-detail pages.** The biggest UC-vs-UA gap: sub-service navigation, option/package sheet structure (real SKUs + inclusions/exclusions from Supabase — schema already has both), review presentation, FAQ accordion, sticky add/cart bar behavior.
- **P3 — Promo & marketing slots.** UC uses many; UA rule stays **max one promo band per page** (DESIGN §7), real `promo_codes` data only. Build the one reusable `PromoBanner` pattern from the best-measured UC layout; place on home + services only.
- **P4 — Header/footer parity.** Desktop header density, location control placement, footer IA (compare link taxonomy; UA footer recently rebuilt — adopt only structural wins). Mobile tab bar stays.
- **P5 — Media slots.** Photography crop/ratio standards from UC measurements applied to `ServiceImage`/tile components; video slots only where a real asset exists, tap-to-play (§0.2).
- **P6 — Motion pass.** UC's sheet/cart transitions mapped onto the existing motion tokens (150/250ms, `ease-out-soft`); nothing new unless the gap matrix shows a materially better pattern.

## 4. Verification gate (every phase)

1. `pnpm --filter @urban-assist/{customer,provider,admin} typecheck` + customer `next build`.
2. Screenshots 375px + 1440px of every touched route; side-by-side with the UC reference shot; check the *pattern* landed while identity stayed UA (palette-v2 tokens, Outfit, Ember CTA with Ink text).
3. Honest-V1 audit of the diff: grep for hardcoded ratings/counts/prices/availability strings; any hit = fix before PR.
4. AA spot-checks on new text/fill pairs (DESIGN §2.4 method).
5. E2E booking loop still passes for P2+ (recipe in `next-15-migration` memory).
6. `graphify update .`; PR per repo conventions.

---

## Scope notes

- Customer app only. Provider/admin inherit tokens; UC has no analogue for them.
- Logo artwork is a separate open item (raster logos, still navy) — not part of this plan.
- This plan supersedes the earlier one-page services brief; its surviving decisions (rail before directory, one search + one location control, no fake `services-data`) are already shipped.
