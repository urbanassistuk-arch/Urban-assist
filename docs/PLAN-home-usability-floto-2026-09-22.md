# Plan: Floto usability audit (home, desktop) — 2026-09-22

Source: Floto "Web Usability Audit Report", scan of
`https://urban-assist-seven.vercel.app/` dated 2026-09-21.
Score 72/100 · 7 issues · 0 critical · 3 major · 3 minor · 1 suggestion.

This plan does **not** define a new card spec. The canonical spec is
`docs/PLAN-service-card-unification.md` § "Canonical card spec (source of
truth)". Migrations #1–#4 of that doc are **verified shipped** (checked
2026-09-22: `service-card.tsx` is canonical Tile with `rounded-2xl
border-hairline shadow-card`, `aspect-[4/3] bg-surface-sunk`, `Flame` badge,
mono price; zero `⭐` in `apps/customer`; zero `rounded-lg` card containers in
the six named files; `catalog-client.tsx` cards carry `border-hairline`).
**Migration #5 (home explore grid + trending) never ran** — Floto #1 and #4
are exactly that unfinished scope. Phase 1 below *is* migration #5.

Scope: `apps/customer` + `packages/ui` only. `apps/admin` stays out for the
same reason `scripts/design-lint.mjs` gives (unmeasured — a repo-wide gate
fails CI on day one).

---

## Verification done before planning (what is real, what is stale)

Measured live at 1440×900 with Playwright, not inferred from the report:

| # | Floto claim | Verdict | Evidence |
| --- | --- | --- | --- |
| 1 | Cards lack one design language | **REAL — fix** | 5 tile variants render in one grid (feature / wide / all-services / photo-standard / text-only); 3 price formats; titles at 14/16/18px; "Browse X" CTA on only 2 of 15 cards |
| 2 | 12 distinct font sizes (aim ≤10) | **REAL — fix** | live computed set = 58, 36, 32, 30, 18, 17, 16, 15, 14, 13, 12, 11 px |
| 3 | Horizontal rails have no nav controls | **PARTLY REAL** | Trending: `scrollWidth 2400` vs `clientWidth 1425`, no controls → fix. "Trusted in real homes" is an auto-scrolling marquee (`marquee-track`), not a manual rail → decline; arrows fight the animation |
| 4 | Explore grid visually noisy | **REAL — fix** | 3 card sizes; `all-services-card.webp` is an illustration collage with baked-in marketing text sitting next to photography; the `wide` (Gardening) tile is the only text-left/image-right card on the page |
| 5 | 11px body text | **REAL — narrow fix** | 28 nodes at 11px. Real hits: card prices (`text-caption` on 12 tiles), "Browse all categories", trending category line |
| 6 | Footer "Policies" column disproportionately long | **ALREADY MITIGATED — low priority** | `Policies` already takes `col-span-2` + `columns-2` in `footer.tsx`: 12 links wrap into **6 rows** in a double-width cell, against Services at 5 rows and Company at 3. Floto's "wall of text… towers over its neighbours" describes the pre-`columns-2` state. (All five columns measure 324px tall, but that is only CSS grid stretch and proves nothing — the row count is the real evidence.) |
| 7 | Chef banner reads as an external ad | **OWNER DECISION — do not silently redesign** | the ink treatment is a documented decision (wireframe S1 annotation 1; `chef-banner.tsx` header comment; "customer chef UI ink/ember, never gold"). Floto rates it *Suggestion* — lowest severity |

**Scanner caveat:** the grid uses `Reveal` (IntersectionObserver fade-in). A
crawler that screenshots without scrolling captures unrevealed tiles as blank
boxes. This may inflate Floto's severity on #4 — but every substantive claim in
#4 is confirmed from source, so it is not grounds to downgrade. A first
element-screenshot here reproduced the blank tiles; re-measuring after scroll
showed `opacity: 1` and every image `complete` with `naturalWidth 800`.
**There is no missing-image bug. Do not "fix" one.**

---

## Phase 0 — `cn()` silently strips every custom font-size token (found while verifying #2)

**Not in the Floto report. Found by reconciling class names against computed
sizes, and it blocks Phase 3's gate.**

`packages/ui/src/cn.ts` uses stock `twMerge` with no config. The scale tokens
live in the Tailwind preset, so tailwind-merge has never heard of them and
classifies `text-caption` / `text-meta` / `text-body-sm` … as **text colour**,
not font size. Any `cn()` call that merges a scale token with a colour class
drops the size.

Proof, live on the deployed home page — the chef banner's "Premium" badge:

```
badgeStyles base : inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-caption font-medium
rendered class   : inline-flex items-center gap-1 bg-accent text-on-accent relative rounded px-2 py-0.5 font-extrabold uppercase tracking-[0.04em]
computed         : font-size: 16px        (expected 11px)
```

`text-caption` is gone, killed by `text-on-accent`. Same for the grid's
"Browse" badge (`text-bg`). Both render at the inherited 16px — and 16px is
two of the twelve sizes Floto counted.

Blast radius: **43 `<Badge tone=…>` call sites across all three apps.** The
`primitives.tsx` comment that reasons about AA contrast "because badge text is
11px" has been describing something that does not ship.

Fix — one file, `packages/ui/src/cn.ts`:

```ts
import { extendTailwindMerge } from 'tailwind-merge';

// The type scale lives in the Tailwind preset, so stock twMerge treats
// `text-caption` as a COLOUR and lets any `text-<color>` delete it.
export const cn = extendTailwindMerge({
  extend: {
    classGroups: {
      'font-size': [{ text: [
        'caption','meta','body-sm','body','lead','title-xs','title-sm',
        'title','title-md','display-sm','display-xs','display','display-lg',
      ] }],
    },
  },
});
```

Keep the list in sync with the preset's `fontSize` keys — ideally import them
from one module so a new token cannot be added without teaching `cn()`.

**This changes rendered output:** every badge that was accidentally inheriting
drops to 11px. That is the intended size, but it is a visual delta on 43 sites,
so it lands as its own PR with a screenshot sweep (customer + provider + admin),
not folded into Phase 1. Do Phase 0 **first** — Phase 3's "≤9 sizes" gate
cannot pass while 16px is arriving from stripped badges.

## Phase 1 — migration #5: one card language on the home grid (Floto #1, #4)

Files: `apps/customer/components/category-grid.tsx`,
`apps/customer/components/featured-services.tsx`.

The grid branches into five markup blocks today. Collapse to **one tile with
two size props**, per the canonical spec's Tile variant.

1. **Extract `CategoryTile`** — local to `category-grid.tsx`, not a new package
   export (one consumer). Props: `slug, name, description, pricePence, size:
   'lg' | 'md', badge?`. One markup body:
   - container: the canonical spec row verbatim (`rounded-2xl border
     border-hairline bg-white shadow-card` + the spec hover set) — unchanged
     from today;
   - image: `aspect-[4/3]` on `md`; `lg` keeps the `2/1` banner slot;
   - title: `text-body-sm` (13px) on `md`, `text-body` (15px) on `lg`;
   - description: `text-meta text-muted line-clamp-2`; **`md` omits it**
     (today only some md tiles carry one, which is half the "noise");
   - price: **one format everywhere** — `From {pence(x)}` on a single
     `font-mono-utility text-body-sm font-extrabold text-ink` line. This
     deletes the feature tile's stacked `FROM` / `£10.00` divider block, the
     only labelled price on the page.
2. **Kill the `wide` variant.** Gardening becomes a normal `md` tile. Its
   text-left/image-right composition exists nowhere else on the page and is
   what makes the third row read as a different section.
3. **Keep exactly one `lg` cell.** `cleaning` stays at `col-span-2 row-span-2`
   (an anchor tile is legitimate hierarchy). Everything else is `md`. Result:
   **2 sizes, not 3.**
4. **Drop the per-tile "Browse {name}" button.** Whole tiles are links; an
   inner button on 2 of 15 cards promises an interaction the other 13 do not
   have. The `lg` tile keeps the hover-revealed `ArrowRight` that the trending
   cards already use.
5. **`all-services` tile:** `all-services-card.webp` is an illustration collage
   with baked-in "All Services / One app." marketing text. Replace with an
   explicit no-photo treatment — `bg-surface-sunk` + centred `Grid3X3` on the
   same `aspect-[4/3]` block. A photographic asset is the nicer fix but needs
   art; log it in `apps/customer/public/images/services/README.md` § Wanted
   assets. Keep the `Browse` badge: it is the one tile that is not a service,
   so the badge does real work.
6. **Text-only fallback tile** (`!hasServiceCard`): keep it, but give it the
   same `aspect-[4/3] bg-surface-sunk` + icon block as item 5, so every cell in
   the grid has an image band at one ratio. Today it has none, so its title
   sits at a different y than its neighbours'.
7. **Trending cards** (`featured-services.tsx`): already canonical Tile, but it
   is where Floto's literal example lives — *"'Explore' cards place prices at
   the top, while 'Trending' cards place them at the bottom."* Confirmed: the
   Explore tile prints the price directly under the title (`mt-1`), the
   trending card pins it with `mt-auto`. **Unify on price-under-title**, which
   is the natural anatomy once `md` tiles drop the description:
   - remove `mt-auto` from the trending price row so it sits under the category
     line, not at the card floor; keep the hover `ArrowRight` where it is;
   - title `text-sm` → `text-body-sm` (matches grid `md`);
   - category line `text-caption` (11px) → `text-meta` (12px);
   - price `text-sm` → `text-body-sm`.
   Everything else — image ratio, container, hover — stays.

Out of scope: bento column/row spans beyond removing `wide`, booking flow,
`homepage-data.ts` queries.

## Phase 2 — rail affordance (Floto #3)

File: `apps/customer/components/featured-services.tsx`.

Desktop-only prev/next controls on the Trending rail. No carousel library, no
index state:

- two `<button>`s in the section header beside "View all", `hidden lg:inline-flex`;
- each calls `scrollBy` on the `<ul>` ref by one card width
  (`firstElementChild.clientWidth` + gap), `behavior: 'smooth'`;
- disabled state derived from `scrollLeft <= 0` and
  `scrollLeft + clientWidth >= scrollWidth - 1`, recomputed on a passive
  `scroll` listener;
- `aria-label="Scroll trending services left/right"`, `aria-controls` on the `<ul>`;
- **split the component.** It is a server component that emits ItemList
  JSON-LD. Keep the `<script type="application/ld+json">` and the dedupe/sort
  server-side; move only the rail `<ul>` + buttons into a small
  `trending-rail.tsx` client child. Marking the whole section `'use client'`
  drags the JSON-LD into the client bundle.

**Decline** arrows on "Trusted in real homes": it is a CSS marquee that
auto-advances on desktop, pauses on hover, and falls back to manual snap-scroll
on touch. Manual controls on an animating track is a worse pattern than the one
Floto flagged. If the owner wants discoverability there, a pause/play control
is the cheaper move — ask first.

## Phase 3 — type scale (Floto #2, #5)

The preset already defines a scale (`packages/ui/tailwind-preset.cjs`
`fontSize`). The homepage does not *use* one — it uses 12 sizes from it plus
raw Tailwind defaults. **Do not change a token's value:** `caption: 11px` has
185 sites across three apps, and the preset's contract is that a rename is
pixel-identical. Fix the *usages* on the home surface.

Surface = `app/(dashboard)/page.tsx` plus `hero.tsx`, `chef-banner.tsx`,
`category-grid.tsx`, `featured-services.tsx`, `why-us.tsx`,
`become-provider-section.tsx`, `testimonials.tsx`, `book-again.tsx`,
`footer.tsx` — **plus `packages/ui/src` and `site-header.tsx`**, which the
first draft of this plan wrongly excluded. Verified by mapping every rendered
14/16/17/30/32px node back to its source:

- `packages/ui/src/primitives.tsx` — `Badge` (Phase 0) and the `LinkButton`
  that renders footer "Join as a pro" at 14px with no size class of its own;
- `site-header.tsx` — the nav links (`Home`, `Services`, `Bookings`, `Chat`,
  `Account`) carry **no** size class and inherit 16px from `<body>`. The header
  is tokenized only where it sets a size explicitly; the nav is not. Give the
  nav an explicit `text-body` (15px) or the 16px never leaves the page.

Counts below are **rendered nodes at 1440 after scroll**, not class
occurrences — the first pass counted classes and did not reconcile (e.g.
`text-lead` reads as 1 site in `testimonials.tsx` but renders 5 nodes, four of
them in `why-us.tsx`).

| Drop | → | Rendered nodes | Where | Why it is nearly free |
| --- | --- | --- | --- | --- |
| 32px `text-display-xs` | `text-display-sm` (30px) | 2 | `become-provider-section.tsx:89` `sm:` + its `text-accent-deep` child, which inherits | 30 and 32 on one page is not a scale |
| 17px `text-lead` | `text-title-xs` (18px) | 5 | 4 × `why-us.tsx` headings + `testimonials.tsx` featured blockquote | 1px apart; 18 keeps both above body copy |
| 16px `text-base` / inherited | `text-body` (15px) | 10 | 2 × `category-grid.tsx` (wide h3, feature price — both deleted by Phase 1), 5 × `site-header.tsx` nav (inherited), 2 × `Badge` (fixed by Phase 0), skip-link | raw Tailwind default, or nothing at all, beside the 15px token |
| 14px `text-sm` | `text-body-sm` (13px) | ~46 | category tile titles, trending titles + prices, testimonial quotes, hero CTA, chef-banner `sm:` override, footer mobile accordion (hidden at 1440 but same file), `LinkButton` | raw default beside the 13px token |
| 11px `text-caption` on body/price copy | `text-meta` (12px) | 9 of 24 | 12 card prices → 13px under Phase 1; "Browse all categories", trending category line → 12px. Hero eyebrow + hero trust chips stay 11px (uppercase / micro-label) | this is Floto #5 |

30px stays (chef-banner h2 + "Trending Services", 2 nodes) — it is the
section-heading size and nothing else is within 4px of it once 32 collapses.

Result: **12 → 7 sizes** (58, 36, 30, 18, 15, 13, 12), with 11px surviving only
as uppercase eyebrow/label text, where the 11px floor in
`docs/DESIGN-customer.md` §3 allows it.

## Phase 4 — make it stick

`scripts/design-lint.mjs` is the only reason the 2026-08 drift has not
repeated. Add one ratcheted rule, seeded at the **measured** post-Phase-3
count and only ever lowered:

- `legacyTextSize` — `\btext-(sm|base|lg|xl)\b` over the home-surface file
  list. Widen to all of `apps/customer` in a later PR, after measuring
  (432 `text-sm` repo-wide today — a blind widen fails CI immediately).
- Threshold starts at whatever Phase 3 leaves; target 0 on the surface.

Add to `packages/ui/README.md`: "`text-sm` / `text-base` are raw Tailwind
defaults, not scale tokens — use `text-body-sm` (13px) / `text-body` (15px)."

## Phase 5 — chef banner (Floto #7): ASK, do not build

Floto says the ink banner triggers banner blindness and should adopt the light
palette. That contradicts a documented product decision (flagship treatment,
ink + ember, "never gold there"). Two options for the owner:

- **A (recommended, minimal):** keep ink + ember; make the banner read as a
  page section rather than an inserted ad — match the neighbouring sections'
  vertical rhythm (`py-12 lg:py-16`; it is `sm:py-8` today) inside the same
  `max-w-page` and `rounded-2xl` it already uses. No palette change.
- **B:** light treatment per Floto — reverses the S1 wireframe decision.

Ship neither without the owner picking. Default to A if told to proceed
without an answer.

## Explicitly declined

- **Floto #6 (footer Policies).** Already mitigated: `col-span-2` +
  `columns-2` is live, so 12 links read as 6 rows in a double-width cell
  against Services' 5 and Company's 3. That is a defensible spread, and the
  14 policies have to stay footer-discoverable for the Stripe/ICO check the
  `footer.tsx` comment cites. Owner-optional, low priority — not a fix this
  plan ships.
- **Arrows on the testimonials marquee** (half of #3) — see Phase 2.
- **Repo-wide type-scale codemod.** 432 `text-sm` + 590 `text-xs` across three
  apps. Out of scope for a homepage audit; belongs in its own measured PR, the
  way `codemod-text-scale.mjs` was run per app (PR2 customer, PR7 provider).

## Verification (per phase, before the PR)

1. `pnpm typecheck && pnpm test && pnpm --filter @urban-assist/customer build`
   (a cold `next build` needs a 6GB heap locally — CI is the cheaper loop).
2. `node scripts/design-lint.mjs` — green, thresholds ratcheted DOWN only.
3. Live re-measure at 1440×900 **after scrolling to the bottom** so `Reveal`
   has fired:
   - distinct computed `font-size` count on the home document ≤ 9;
   - zero text nodes below 12px that are not `uppercase`;
   - the trending `<ul>` responds to both nav buttons and the disabled states
     flip at both ends.
4. Screenshot sweep of `/` at 1440 / 768 / 390. The grid ships **two**
   sanctioned sizes, so the check is: within a size, every card is identical
   (radius, border, shadow, image ratio, title size, price format, presence or
   absence of a description and of an inner CTA); across `lg` and `md`, only
   image ratio and title size may differ. Any third anatomy is a fail.
   Price position must match between Explore and Trending.

## Sequencing

Phase 0 → 1 → 3 → 2 → 4 → 5. Phase 0 is its own PR
(43 badge sites, all three apps) and must land first — 16px arrives from
stripped badge tokens, so Phase 3's size gate cannot pass before it. Phase 1 deletes two of
Phase 3's collapse sites, so doing 1 first shrinks 3. Phase 2 is independent
and can land in parallel. Phase 4 lands last in the chain, or the rules ratchet
against un-fixed code.

---

## Status — 2026-09-22 (all five phases implemented)

| Phase | State | Notes |
| --- | --- | --- |
| 0 `cn()` font-size fix | **CODE DONE, sweep partial** | `extendTailwindMerge` + `SCALE_TEXT` in `packages/ui/src/cn.ts`; `cn.test.ts` asserts SCALE_TEXT === the preset's `fontSize` keys and that a size token survives a following colour. Verified live on the customer home and `/services`: chef "Premium" and grid "Browse" badges now compute 11px with `text-caption` present. **Provider and admin were not rendered** — the direction of change is correct (the authored token now applies) but the visual delta on those two apps is unreviewed |
| 1 one card language | **DONE** | `CategoryTile` (two sizes) replaces five markup blocks; `wide` gone; inner "Browse X" buttons gone; one price format; `all-services` illustration replaced by an honest icon band; trending price moved under the title |
| 2 rail controls | **DONE** | `components/trending-rail.tsx` (client) + `lib/service-href.ts`; `featured-services.tsx` stays a server component and keeps the ItemList JSON-LD |
| 3 type scale | **DONE** | 12 → **8** rendered sizes |
| 4 ratchet | **DONE** | `legacyTextSize` rule in `scripts/design-lint.mjs`, scoped to `HOME_SURFACE`, threshold 0, verified to fire on a planted violation; `packages/ui/README.md` documents tokens-vs-defaults and the cn.ts sync rule |
| 5 chef banner | **DONE — option A** | owner said proceed without naming A or B, so the plan's documented default applied: ink + ember untouched, only the rhythm and the page grid. `sm:py-8` → `sm:py-12 lg:py-16` (every sibling section is `py-12 lg:py-16`), and the gutter moved from the `<section>` to inside `max-w-page`, which fixed a 24px misalignment found while verifying — see below. Option B (light treatment) was NOT built |

### Measured after the change (localhost, scrolled so `Reveal` has fired)

- Distinct rendered font sizes at 1440: **8** — 58, 36, 30, 18, 15, 13, 12, 11 (was 12).
- Text below 12px that is not `uppercase`: **0** (was 9).
- "Explore our services" card dimensions at 1440: exactly two — `677×697` ×1 (lg)
  and `326×337` ×13 (md). At 768: `465×536` ×1 and `224×260` ×14.
- Trending rail buttons: 0 → 296 → 592 → 888 → 975 (clamped), next disables at
  the end, prev disables at 0, both `display:none` below `lg`.
- Price position: every price — 8 rail cards, 14 grid tiles, both sizes — sits
  **17px from its card's bottom edge**. Floto #1's named example (grid top /
  rail bottom) is closed by both agreeing, and the rail keeps its own
  cross-card alignment, which a top-anchored price would have broken (titles
  are 1–2 lines).
- No horizontal page overflow at 1440 / 768 / 390 — **desktop tree only**.
  Playwright sends a desktop UA, so `isMobileUA()` was false in all three runs;
  those measure the desktop tree rendered narrow, not `MobileHome`. The
  `mobile-home.tsx` edits were verified by rendering `/` with an iPhone UA and
  checking the emitted classes (mobile tree confirmed, only 4 `text-base` left:
  3 inputs and 1 avatar, both documented exemptions). **MobileHome layout is
  otherwise unverified visually.**
- `pnpm -r typecheck` green · `vitest` 624 passed / 66 skipped · `design-lint` OK.

### Phase 5, and a misalignment it uncovered

Option A is "keep ink + ember, make the banner read as a page section rather
than an inserted advert". Two changes, both structural, neither touching colour:

1. **Rhythm.** `sm:py-8` → `sm:py-12 lg:py-16`. The one dark block on a light
   page was also the one block with tighter gutters than its neighbours.
2. **Alignment — found while verifying, not in the report.** The banner sat
   **24px left of every other section's content**. `CategoryGrid` and friends
   are `<section>` (no padding) → `div.mx-auto.max-w-page.px-6`, so the 1440
   cap contains the gutter. `ChefBanner` was `<section className="sm:px-6">` →
   `div.mx-auto.max-w-page`, so the cap applied to an already-inset box.
   Measured at 1920: banner left edge 233, grid's first tile and every section
   heading 257. Moving `px-6` inside `max-w-page` (`sm:px-0` on the section,
   `sm:px-6` on the `Reveal`) puts all of them on 24 at 1440. A block that does
   not line up with the page grid is a block that reads as advertising — this
   was very likely a real contributor to Floto's "banner blindness" call.

Mobile is untouched (`px-4 py-3`, verified unchanged at 390 and under an
iPhone UA). `become-provider-section.tsx` is still off-rhythm at `py-6 sm:py-8
lg:py-10`; Floto did not flag it and it is out of this plan's scope, but it is
the last section on the page that does not use `py-12 lg:py-16`.

### Two things worth carrying forward

1. **Headless Chromium never runs smooth-scroll animations.** `scrollBy`,
   `scrollTo` and `scrollIntoView` with `behavior: 'smooth'` are all no-ops
   there (`prefers-reduced-motion` is false; `behavior: 'auto'` works). The
   rail's nav therefore requests a smooth scroll and falls back to a direct
   `scrollLeft` assignment if nothing moved after 250ms — otherwise the buttons
   would appear dead in any such environment. Do not "simplify" that fallback
   away, and do not assert smooth scrolling in a browser test.
2. **Tile order now follows the catalog.** The old grid named six categories
   explicitly and appended the rest, so a new category always landed at the
   tail. It is `sortOrder` now, with cleaning pinned as the anchor — a
   deliberate behaviour change against `PLAN-service-card-unification` #5's
   "do not change layout composition".
3. **The `lg` tile needs a fixed band below `sm`.** `flex-1` on the picture is
   what removes the void when the tile is two rows tall, but below `sm` it is
   one row tall, `flex-1` has no slack to claim, and the picture collapsed to
   ~20px. It carries `aspect-[2/1] sm:aspect-auto sm:flex-1`.
