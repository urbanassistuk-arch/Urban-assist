# Chef on Demand — Landing & Mobile UI Upgrade Plan

**Revised 2026-08-30.** The original 2026-08-29 draft is superseded: it specified
the retired gold palette and fabricated review content. This revision keeps its
section architecture but conforms to the standing project decisions:

- **Ink/ember only** on customer chef surfaces. Gold (`#C9A227` family) is
  banned there (commit 9fd62f8); it survives solely as the tokenized
  admin-internal accent (`apps/admin/app/(app)/chef-requests/gold.ts`).
- **Honest-V1**: no fabricated chefs, reviews, ratings, stats, or badges.
  Review/proof sections render only from real founder-supplied content in
  `apps/customer/lib/chef-content.ts` (empty until then, sections hidden).
- Copy-coupled test suite: `apps/customer/__tests__/chef-e2e.ts` matches
  ChefBookingClient strings — rewording S4 requires updating the suite.
- Image inventory + specs live in `docs/urban-assist-asset-checklist.md` §12.

**Objective:** make `/services/chef-on-demand` a premium, image-led,
conversion-focused landing — mobile-first, since mobile is the primary funnel.

---

## 1. Iconography (unchanged from draft — it was correct)

Three-tier system per `docs/ARCTICONS-ICON-MAP.md`:

| Tier | Use | Source |
|---|---|---|
| 1 | Category badge art | webp via `ServiceImage` |
| 2 | Feature/trust/domain icons | `<ArcticonIcon />` 48×48 line art |
| 3 | Micro-chrome only (chevrons, close, phone) | Lucide |

Mapping (trust: `shield-check`, `banknote`, `receipt`, `calendar`; inclusions:
`package`, `palette`, `account`, `cleaner`; occasions: `gift`, `star`, `heart`,
`home`; steps: `chat`, Lucide `PhoneCall`, `clock`; chrome: `ChevronDown`,
`PhoneCall`). Current page uses Lucide for several feature slots — migrate to
Arcticons per this table.

## 2. Page section sequence

1. **Hero** — ink band (keep), dual CTA: primary `Request Free Callback` →
   `/services/chef-on-demand/book`; secondary ghost `View Sample Menus` →
   smooth-scroll `#sample-menus`. Trust chips stay (2 honest ones). Add
   micro-proof line `Ideal for 2–20+ guests · Restaurant-style dining at home`.
2. **Trust strip** — existing guarantees row, icons migrated to Arcticons.
3. **Occasion cards** — existing `ChefOccasionGrid` upgraded to image-led 2×2
   bento (occasion photos, checklist §12 #3–6). Each card CTA deep-links
   `/services/chef-on-demand/book?occasion=<event_type>` (values: dinner_party,
   birthday, corporate, wedding, meal_prep, other — DB check constraint).
4. **Signature menus** (`#sample-menus`) — existing `ChefSampleMenus` upgraded:
   cuisine imagery (§12 #7–11), tab/chip switcher on mobile (scroll-snap row),
   course markers, per-cuisine CTA `?cuisine=<name>`. Keep the "illustrative
   sample menus" honesty line.
5. **How it works** — existing 3 steps, Arcticon step icons.
6. **What's included** — existing 4 tiles, Arcticon icons, one-line body copy
   from the draft (it is accurate).
7. **Reviews & event proof** — NO invented testimonials. Wire to
   `CHEF_REVIEWS` in `chef-content.ts`; renders nothing until the founder
   supplies real quotes (occasion + guest-count metadata fields already typed).
   Keep the dashed placeholder until then.
8. **FAQ** — NEW `chef-faq.tsx`, accessible accordion, 5 objections (ingredient
   sourcing, dietary customization, no advance payment, helpers, cancellation).
   Draft copy is honest and matches real policy — use as written.
9. **Final conversion block** — ink card with ember radial glow (not gold/amber),
   headline `Plan Your Private Chef Experience`, single CTA.
10. **Sticky mobile CTA bar** — already exists with env-gated "Call us" link;
    optionally split into primary + square call button when
    `NEXT_PUBLIC_SUPPORT_PHONE` is set. Global mobile CTA is already excluded
    on chef routes — do not re-add.

## 3. Mobile-first requirements

- **LCP:** hero image is the mobile LCP. Blocked on the §12 #1 re-export
  (current file is a 745 KB JPEG-as-webp). Until it lands, do not add more
  above-the-fold imagery.
- **Grids:** occasions 2×2 → 1-col under 360px; cuisine tabs horizontal
  scroll-snap chips; inclusions 2×2 on mobile.
- **Tap targets** ≥ 44px; accordion rows full-width tappable.
- **Motion:** existing utilities only (`cta-pulse`, `select-flash`,
  `dot-pulse`) — global reduced-motion clamp already covers them; no new
  bespoke animation.
- **No double bottom bars:** the sticky CTA is the only fixed bottom element on
  chef routes (regression-tested in `global-mobile-cta.test.ts`).

## 4. Book-form prefill (small dev task, unblocks §2.3/§2.4)

`book/page.tsx` reads `searchParams` (`occasion`, `cuisine`), validates against
`OCCASIONS` / `CUISINES` in `lib/chef.ts`, and passes defaults into
`BookChefForm`. Invalid values silently ignored.

## 4b. Media placement map (added 2026-08-30)

Where every chef asset renders, its exact spec, and the dev wiring it needs.
File specs + status are tracked in `docs/urban-assist-asset-checklist.md`
§12/§12b — this table is the "where and how".

| Placement | Asset | Size / budget | Dev wiring needed |
|---|---|---|---|
| S2 hero, mobile + fallback | `chef-on-demand-card.webp` | 800×600 (4:3) ≤ 60 KB | none (live; re-export pending §12 #1) |
| S2 hero, desktop ≥ lg | `chef-on-demand-banner.webp` | 1680×720 (21:9) ≤ 120 KB, left third quiet | add slug to `BANNER_SLUGS` (`packages/ui/src/service-media.ts`) + switch the hero frame to `variant="banner"` on lg |
| S2 hero, video upgrade | `media/loops/chef-on-demand-loop.mp4` + `-poster.webp` | 1280×720 H.264, 10–20 s, ≤ 2 MB, no audio, faststart · poster ≤ 50 KB frame 0 | add `'chef-on-demand'` to `LOOP_SLUGS` (`apps/customer/lib/media-manifest.ts`) + render `<VideoLoop>` in the hero frame when `hasLoop()` (pattern: `services/[category]/page.tsx:89`) |
| Home flagship banner | `chef-on-demand-card.webp` | as card | none (live) |
| Occasion cards (2×2) | `chef/occasion-*.webp` ×4 | 800×600 ≤ 60 KB | Phase B: image-led card layout |
| Sample-menu cards | `chef/cuisine-*.webp` ×5 | 800×600 ≤ 60 KB | Phase B: image header on each menu card |
| How-it-works rail | `steps/chef-step-{1..3}.webp` | 640×640 ≤ 40 KB, flat illustration, transparent | swap the numbered counters for illustration+number pairs once all 3 exist (all-or-nothing — a mixed rail looks broken) |
| Chef profile cards (S2) | `images/chefs/<slug>.webp` | 512×512 ≤ 30 KB | none (chef-trust.tsx renders once `chef-content.ts` is filled) — founder-blocked, real chefs only |

Rules for every asset: no baked-in text/logos/prices/badges; video is
atmosphere b-roll (hands, flame, plating — implies nothing false); `VideoLoop`
already respects `prefers-reduced-motion` and poster-first loading, so the
video never costs mobile LCP.

## 5. Implementation order

| Phase | Work | Status |
|---|---|---|
| A | FAQ section, dual-CTA hero, micro-proof line, final conversion block, Arcticon migration, prefill params | ✅ shipped ad0d29d |
| B | Image-led occasion cards + cuisine menu imagery | ✅ shipped 2026-08-30 (AI-generated set, checklist §12 all green) |
| C | Hero imagery: card re-export + 21:9 banner as desktop hero background | ✅ shipped 2026-08-30 (banner is lazy + `lg`-only, never fetched on mobile) |
| D | Reviews/proof + chef profile cards go live | blocked on founder content in `chef-content.ts` + `images/chefs/` |
| E | Hero video loop + illustrated step rail | blocked on checklist §12b #13–17 (step-1 raw delivered, needs 2+3) |

## 6. Validation gates

- `pnpm --filter @urban-assist/customer build` (build apps sequentially —
  parallel `pnpm build` OOMs this machine)
- `pnpm vitest run apps/customer/__tests__/chef-e2e.ts` (12 tests, live remote;
  copy-coupled — see header)
- `pnpm vitest run apps/customer/lib/global-mobile-cta.test.ts`
- Visual pass via `next start` + browser at 390px and 1280px (never `next dev`
  for this — it OOMs)
- `graphify update .` after code changes
