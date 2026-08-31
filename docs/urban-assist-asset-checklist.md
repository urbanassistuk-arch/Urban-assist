# Urban Assist — Asset Production Checklist

Full inventory of every visual asset the app uses — with per-file status
verified against the files on disk (original audit 2026-08-22; asset
generation completed 2026-08-30 via the Antigravity batches in
`remaining-assets-antigravity-prompts.md`). Specs and art direction live in
`design-asset-guide.md`.

**Current state (re-audited 2026-08-31): every original image class is ✅
complete at the category and subcategory tiers. Open work: **§17
service-level photos — the largest remaining gap, 136 files**, video (§5,
§11, §12b), the founder-blocked chef portraits (§12), and the
trust/visual-accuracy batches — §14 photo-infographic banners, §15
empty-state illustrations, §16 promo art.**

**Repository root:** `apps/customer/public/`

**Status legend:**

- ✅ Done — delivered and passes spec
- 🟡 Delivered but temporary — works today, replace when possible
- ⛔ Delivered but fails spec — redo (details in the notes)
- ⬜ Not started — slot renders its designed fallback

## 1. Category badge icons (14 files) — ✅ complete

500 × 500 webp with transparency. All render. The old `.svg` twins were
retired; webp is the only format now (`ICON_SLUGS` manifest gates requests).

| # | Filename | Delivered | Status |
| ---: | --- | --- | --- |
| 1 | `images/services/cleaning.webp` | 500×500, 25 KB | ✅ |
| 2 | `images/services/plumbing.webp` | 500×500, 18 KB | ✅ |
| 3 | `images/services/electrical.webp` | 500×500, 22 KB | ✅ |
| 4 | `images/services/gardening.webp` | 500×500, 24 KB | ✅ |
| 5 | `images/services/appliance-repair.webp` | 500×500, 28 KB | ✅ |
| 6 | `images/services/handyman.webp` | 500×500, 20 KB | ✅ |
| 7 | `images/services/carpentry.webp` | 500×500, 23 KB | ✅ |
| 8 | `images/services/painting.webp` | 500×500, 32 KB | ✅ |
| 9 | `images/services/locksmith.webp` | 500×500, 27 KB | ✅ |
| 10 | `images/services/pest-control.webp` | 500×500, 25 KB | ✅ |
| 11 | `images/services/heating-gas.webp` | 500×500, 36 KB | ✅ |
| 12 | `images/services/air-conditioning.webp` | 500×500, 36 KB | ✅ |
| 13 | `images/services/roofing.webp` | 500×500, 39 KB | ✅ |
| 14 | `images/services/moving-services.webp` | 500×500, 39 KB | ✅ |

## 2. Category card art (15 files) — ✅ complete

800 × 600 (4:3), worker-in-home photo scenes, ≤ 60 KB each. All pass.

| # | Filename | Delivered | Status |
| ---: | --- | --- | --- |
| 1 | `images/services/cleaning-card.webp` | 800×600, 32 KB | ✅ |
| 2 | `images/services/plumbing-card.webp` | 800×600, 23 KB | ✅ |
| 3 | `images/services/electrical-card.webp` | 800×600, 21 KB | ✅ |
| 4 | `images/services/gardening-card.webp` | 800×600, 59 KB | ✅ |
| 5 | `images/services/appliance-repair-card.webp` | 800×600, 29 KB | ✅ |
| 6 | `images/services/handyman-card.webp` | 800×600, 34 KB | ✅ |
| 7 | `images/services/carpentry-card.webp` | 800×600, 34 KB | ✅ |
| 8 | `images/services/painting-card.webp` | 800×600, 36 KB | ✅ |
| 9 | `images/services/locksmith-card.webp` | 800×600, 46 KB | ✅ |
| 10 | `images/services/pest-control-card.webp` | 800×600, 30 KB | ✅ |
| 11 | `images/services/heating-gas-card.webp` | 800×600, 34 KB | ✅ |
| 12 | `images/services/air-conditioning-card.webp` | 800×600, 33 KB | ✅ |
| 13 | `images/services/roofing-card.webp` | 800×600, 45 KB | ✅ |
| 14 | `images/services/moving-services-card.webp` | 800×600, 48 KB | ✅ |
| 15 | `images/services/all-services-card.webp` | 800×600, 45 KB | ✅ |

Housekeeping (dev, not design): `home-cleaning-big-card.webp`,
`plumbing-solution-card.webp` and `electrical-repair-card.webp` are duplicate
bytes of their non-`-card` twins, and `painting-decor.webp` (98 KB) is
referenced by nothing. All four are deletable.

## 3. Subcategory photos (48 files) — ✅ complete (final 7 replaced 2026-08-30, AI-generated, all ≤ 20 KB)

512 × 512 webp ≤ 20 KB, filled photographic frame (`object-cover`, renders
24–128 px). All 48 exist, render, and pass — the last seven temp crops were
replaced 2026-08-30 with real UK worker scenes.

| # | Filename | Dimensions | Format | Status |
| ---: | --- | ---: | --- | --- |
| 1 | `images/services/subs/home-cleaning.webp` | 512 × 512 | WebP | ✅ Already done |
| 2 | `images/services/subs/kitchen-cleaning.webp` | 512 × 512 | WebP | ✅ Already done |
| 3 | `images/services/subs/bathroom-cleaning.webp` | 512 × 512 | WebP | ✅ Replaced 2026-08-30 |
| 4 | `images/services/subs/carpet-upholstery.webp` | 512 × 512 | WebP | ✅ Already done |
| 5 | `images/services/subs/window-cleaning.webp` | 512 × 512 | WebP | ✅ Already done |
| 6 | `images/services/subs/plumbing-repairs.webp` | 512 × 512 | WebP | ✅ Already done |
| 7 | `images/services/subs/plumbing-installations.webp` | 512 × 512 | WebP | ✅ Already done |
| 8 | `images/services/subs/emergency-plumbing.webp` | 512 × 512 | WebP | ✅ Already done |
| 9 | `images/services/subs/electrical-repairs.webp` | 512 × 512 | WebP | ✅ Already done |
| 10 | `images/services/subs/electrical-installations.webp` | 512 × 512 | WebP | ✅ Already done |
| 11 | `images/services/subs/electrical-testing.webp` | 512 × 512 | WebP | ✅ Already done |
| 12 | `images/services/subs/furniture-assembly.webp` | 512 × 512 | WebP | ✅ Already done |
| 13 | `images/services/subs/wall-mounting.webp` | 512 × 512 | WebP | ✅ Already done |
| 14 | `images/services/subs/general-handyman.webp` | 512 × 512 | WebP | ✅ Already done |
| 15 | `images/services/subs/interior-painting.webp` | 512 × 512 | WebP | ✅ Already done |
| 16 | `images/services/subs/exterior-painting.webp` | 512 × 512 | WebP | ✅ Already done |
| 17 | `images/services/subs/carpentry-furniture.webp` | 512 × 512 | WebP | ✅ Already done |
| 18 | `images/services/subs/carpentry-doors.webp` | 512 × 512 | WebP | ✅ Replaced 2026-08-30 |
| 19 | `images/services/subs/carpentry-flooring.webp` | 512 × 512 | WebP | ✅ Replaced 2026-08-30 |
| 20 | `images/services/subs/garden-maintenance.webp` | 512 × 512 | WebP | ✅ Already done |
| 21 | `images/services/subs/landscaping.webp` | 512 × 512 | WebP | ✅ Already done |
| 22 | `images/services/subs/trees.webp` | 512 × 512 | WebP | ✅ Already done |
| 23 | `images/services/subs/rats-mice.webp` | 512 × 512 | WebP | ✅ Already done |
| 24 | `images/services/subs/wasps.webp` | 512 × 512 | WebP | ✅ Already done |
| 25 | `images/services/subs/ants.webp` | 512 × 512 | WebP | ✅ Already done |
| 26 | `images/services/subs/cockroaches.webp` | 512 × 512 | WebP | ✅ Already done |
| 27 | `images/services/subs/bed-bugs.webp` | 512 × 512 | WebP | ✅ Already done |
| 28 | `images/services/subs/fleas.webp` | 512 × 512 | WebP | ✅ Already done |
| 29 | `images/services/subs/birds.webp` | 512 × 512 | WebP | ✅ Already done |
| 30 | `images/services/subs/appliance-repair.webp` | 512 × 512 | WebP | ✅ Replaced 2026-08-30 |
| 31 | `images/services/subs/appliance-installation.webp` | 512 × 512 | WebP | ✅ Replaced 2026-08-30 |
| 32 | `images/services/subs/boiler.webp` | 512 × 512 | WebP | ✅ Already done |
| 33 | `images/services/subs/heating-services.webp` | 512 × 512 | WebP | ✅ Already done |
| 34 | `images/services/subs/gas-services.webp` | 512 × 512 | WebP | ✅ Already done |
| 35 | `images/services/subs/ac-installation.webp` | 512 × 512 | WebP | ✅ Already done |
| 36 | `images/services/subs/ac-repair.webp` | 512 × 512 | WebP | ✅ Already done |
| 37 | `images/services/subs/ac-servicing.webp` | 512 × 512 | WebP | ✅ Replaced 2026-08-30 |
| 38 | `images/services/subs/ac-gas-recharge.webp` | 512 × 512 | WebP | ✅ Already done |
| 39 | `images/services/subs/roof-repair.webp` | 512 × 512 | WebP | ✅ Already done |
| 40 | `images/services/subs/roof-replacement.webp` | 512 × 512 | WebP | ✅ Already done |
| 41 | `images/services/subs/chimney-gutter.webp` | 512 × 512 | WebP | ✅ Already done |
| 42 | `images/services/subs/lockout-service.webp` | 512 × 512 | WebP | ✅ Already done |
| 43 | `images/services/subs/lock-replacement.webp` | 512 × 512 | WebP | ✅ Replaced 2026-08-30 |
| 44 | `images/services/subs/door-repair-locksmith.webp` | 512 × 512 | WebP | ✅ Already done |
| 45 | `images/services/subs/security-upgrade.webp` | 512 × 512 | WebP | ✅ Already done |
| 46 | `images/services/subs/house-move.webp` | 512 × 512 | WebP | ✅ Already done |
| 47 | `images/services/subs/packing-services.webp` | 512 × 512 | WebP | ✅ Already done |
| 48 | `images/services/subs/man-van.webp` | 512 × 512 | WebP | ✅ Already done |

**✅ The original 41** (refresh only if the designer can beat them):
`ac-gas-recharge` `ac-installation` `ac-repair` `ants` `bed-bugs` `birds`
`boiler` `carpentry-furniture` `carpet-upholstery` `chimney-gutter`
`cockroaches` `door-repair-locksmith` `electrical-installations`
`electrical-repairs` `electrical-testing` `emergency-plumbing`
`exterior-painting` `fleas` `furniture-assembly` `garden-maintenance`
`gas-services` `general-handyman` `heating-services` `home-cleaning`
`house-move` `interior-painting` `kitchen-cleaning` `landscaping`
`lockout-service` `man-van` `packing-services` `plumbing-installations`
`plumbing-repairs` `rats-mice` `roof-repair` `roof-replacement`
`security-upgrade` `trees` `wall-mounting` `wasps` `window-cleaning`

## 4. Banner art (14 files) — ✅ delivered + WIRED 2026-08-30 (category hero band on sm+, title overlays the quiet left third; all ≤ 108 KB)

1680 × 720 (21:9) webp ≤ 120 KB, wide environmental scene, **left third
visually quiet** for overlay text. All 14 (`<slug>-banner.webp` for every §1
category) delivered 2026-08-30 at 31–108 KB and pass the quiet-third rule.
Wired the same day: category pages render the banner as a hero band on `sm+`
with the title overlaid on the quiet third (phones keep the 4:3 card); slugs
registered in `BANNER_SLUGS` (`packages/ui/src/service-media.ts`).

## 5. Video loops and posters — 1 mp4 on disk (⛔ fails spec), 2 slots poster-only

**Spec:** mp4 H.264, **exactly 1280 × 720**, 10–20 s, ≤ 2 MB, seamless loop,
**no audio track** (`-an`), **web-optimised/faststart**. Poster webp 1280 × 720
≤ 50 KB from **frame 0 of the final encode**.

> Updated 2026-08-30: the oversized `plumbing-loop.mp4` / `electrical-loop.mp4`
> were **deleted from the repo** in the mobile perf pass (78dce19) — those slots
> now render their posters as stills, and `LOOP_SLUGS` in
> `apps/customer/lib/media-manifest.ts` lists only `cleaning`. Delivering fresh
> spec-compliant mp4s (from the editor's source clips) re-lights them; dev
> re-adds the slugs to the manifest.

| # | Filename | Delivered | Status |
| ---: | --- | --- | --- |
| 1 | `media/loops/cleaning-loop.mp4` | 1920×1080, 3.5 s, 2.9 MB, audio, no faststart | ⛔ wrong size, too short, over budget, has audio — re-cut 10–20 s + re-encode |
| 2 | `media/loops/plumbing-loop.mp4` | — (deleted; poster-only slot) | ⬜ deliver fresh to spec from the source clip |
| 3 | `media/loops/electrical-loop.mp4` | — (deleted; poster-only slot) | ⬜ deliver fresh to spec from the source clip |
| 4 | `media/loops/cleaning-loop-poster.webp` | 1280×720, 69 KB | ⛔ over the 50 KB budget |
| 5 | `media/loops/plumbing-loop-poster.webp` | 1280×720, 50 KB | ✅ (re-export from frame 0 once the new encode exists) |
| 6 | `media/loops/electrical-loop-poster.webp` | 1280×720, 49 KB | ✅ (re-export from frame 0 once the new encode exists) |

**Re-encode, not re-shoot** — the source clips are with the editor and are
fine. Recipe in `media/loops/README.md`. Export each poster from frame 0 of
the final encode so the poster→video handover is invisible.

## 6. Before/after pairs (6 files) — ✅ complete (cleaning + gardening regenerated 2026-08-30 as true locked-camera edit pairs, all ≤ 60 KB)

**Spec:** 800 × 600 (4:3) webp ≤ 60 KB each. One scene, one **locked-off
camera**, both frames: same position, lens, light, furniture. Only what the
service changes may differ — nothing added, replaced or grown.

| # | Filename | Delivered | Status |
| ---: | --- | --- | --- |
| 1 | `images/services/painting-before.webp` | 800×600, 31 KB | ✅ the reference pair |
| 2 | `images/services/painting-after.webp` | 800×600, 27 KB | ✅ |
| 3 | `images/services/cleaning-before.webp` | 800×600, 57 KB | ✅ regenerated 2026-08-30 (after-frame edited to add mess — same room, same camera) |
| 4 | `images/services/cleaning-after.webp` | 800×600, 58 KB | ✅ |
| 5 | `images/services/gardening-before.webp` | 800×600, 55 KB | ✅ same edit workflow — same garden, camera, shed |
| 6 | `images/services/gardening-after.webp` | 800×600, 58 KB | ✅ |

Only `cleaning`, `gardening`, `painting` display this slider; more categories
need a code change first (`TRANSFORM_CATEGORIES`).

## 7. Desktop hero collage art (2 files) — ✅ replaced 2026-08-30 at correct ratios (960×1200 + 800×800)

The home-page desktop hero shows two floating polaroid-style cards.

| # | Filename | Delivered | Status |
| ---: | --- | --- | --- |
| 1 | `images/services/home-cleaning-big.webp` | 960×1200 (4:5), 57 KB — kitchen deep-clean, vertical composition | ✅ |
| 2 | `images/services/plumbing-solution.webp` | 800×800 (1:1), 53 KB — tap repair, square composition | ✅ |

## 8. How-it-works step illustrations (3 files) — ✅ delivered 2026-08-30 (brand-palette flat art, transparent, ≤ 24 KB each)

Square webp 640×640, ≤ 40 KB, flat spot illustration in the brand palette,
transparent background. Indexes 1–3 registered in `STEP_ART`
(`apps/customer/lib/media-manifest.ts`) — the home how-it-works rail shows
them in its `sm+` tiles (mobile stays numeral-only by design).

| # | Filename | Motif | Status |
| ---: | --- | --- | --- |
| 1 | `images/steps/step-1.webp` | choose a service (phone + category grid) | ✅ 19 KB |
| 2 | `images/steps/step-2.webp` | pick a time (calendar + clock) | ✅ 19 KB |
| 3 | `images/steps/step-3.webp` | we match your pro (figure + toolbox + check) | ✅ 23 KB |

## 9. Reviewer avatars (8 files) — ✅ delivered 2026-08-30 (256×256, 6–9 KB each)

256 × 256 webp ≤ 15 KB each. UK-diverse, warm light, plain background,
AI-generated. Note: only the FALLBACK demo reviews use these — real customer
reviews keep initials circles (attaching AI faces to real people would be
fabricated content). 2026-08-30: the demo set was expanded from 3 to 6
reviews, wiring `avatar-01..06`; `07`/`08` stay spare.

| # | Filename | Status |
| ---: | --- | --- |
| 1–8 | `images/people/avatar-01.webp` … `avatar-08.webp` | ✅ all eight, 6–9 KB |

## 10. App chrome (3 files) — ✅ complete (icons fixed earlier 2026-08-30; login-bg/OG replaced with a real 1200×630 PNG, 242 KB)

Shared across customer / provider / admin apps (synced copies).

| # | Filename | Delivered | Status |
| ---: | --- | --- | --- |
| 1 | `login-bg.png` | real PNG, 1200×630, 242 KB — UA pro arriving at a terraced front door | ✅ replaced 2026-08-30 (doubles as the OG share image) |
| 2 | `icon-512.png` | 512×512, 81 KB | ✅ fixed 2026-08-30 (all 3 apps; webp twins added, manifests list webp + png fallback) |
| 3 | `icon-192.png` | 192×192, 15 KB | ✅ fixed 2026-08-30 |

## 11. Optional next video loops

After the P0 re-encodes land: `gardening`, `handyman`, `appliance-repair`
(`<slug>-loop.mp4` + `<slug>-loop-poster.webp`, same spec). Further categories
on request. New slugs also need adding to `LOOP_SLUGS` in
`apps/customer/lib/media-manifest.ts` (dev).

## 12. Chef on Demand art — ✅ all 11 delivered + wired 2026-08-30

The flagship quote-based service. Section plan and slot wiring live in
`docs/plans/2026-08-29-chef-on-demand-wireframe-upgrade-plan.md`. Chef section
images are wired per-component (not through the `ServiceImage` manifest), so
new files here also need the matching component from that plan — coordinate
with dev.

**No gold, no baked-in text/badges/prices** — chef customer UI is ink/ember.

| # | Filename | Spec | Status |
| ---: | --- | --- | --- |
| 1 | `images/services/chef-on-demand-card.webp` | 800×600 (4:3) webp ≤ 60 KB — chef plating, warm kitchen | ✅ 2026-08-30, 47 KB (AI-generated, UA logo on apron) |
| 2 | `images/services/chef-on-demand.webp` | fallback twin of #1 | ✅ 47 KB (proper webp now; still unused by any slot) |
| 3 | `images/services/chef/occasion-dinner-party.webp` | 800×600 ≤ 60 KB — plated multi-course table, 6–18 guests feel | ✅ 58 KB |
| 4 | `images/services/chef/occasion-birthday.webp` | 800×600 ≤ 60 KB — festive home spread (no banners/text in shot) | ✅ 60 KB |
| 5 | `images/services/chef/occasion-anniversary.webp` | 800×600 ≤ 60 KB — candlelit two-cover home dinner | ✅ 48 KB |
| 6 | `images/services/chef/occasion-feast.webp` | 800×600 ≤ 60 KB — big family table, many dishes | ✅ 59 KB |
| 7 | `images/services/chef/cuisine-bengali.webp` | 800×600 ≤ 60 KB — recognisable Bengali dishes | ✅ 57 KB |
| 8 | `images/services/chef/cuisine-mughlai.webp` | 800×600 ≤ 60 KB | ✅ 58 KB |
| 9 | `images/services/chef/cuisine-north-indian.webp` | 800×600 ≤ 60 KB | ✅ 60 KB |
| 10 | `images/services/chef/cuisine-continental.webp` | 800×600 ≤ 60 KB | ✅ 60 KB |
| 11 | `images/services/chef/cuisine-chinese.webp` | 800×600 ≤ 60 KB — Kolkata-Chinese (hakka noodles/chilli chicken reads right) | ✅ 57 KB |

**Blocked on founder, not the designer:** real chef portrait photos for
`images/chefs/<slug>.webp` (512×512 ≤ 30 KB). Honest-V1 forbids stock "chefs" —
these must be the actual chefs, supplied with consent, alongside their names
for `chef-content.ts`. Do not generate or source stand-ins.

### 12b. Chef banner, video loop, infographic steps (added 2026-08-30)

Placement map + dev wiring live in the chef upgrade plan (§7 Media placement
map). Same global rules: no baked-in text/logos/prices, ink/ember world.

| # | Filename | Spec | Used at | Status |
| ---: | --- | --- | --- | --- |
| 12 | `images/services/chef-on-demand-banner.webp` | **1680×720 (21:9) webp ≤ 120 KB** — wide kitchen scene mid-service, left third visually quiet (ink overlay text sits there) | S2 desktop hero **background** (shipped as full-bleed hero bg with ink gradient; mobile keeps the 4:3 card and never fetches the banner) | ✅ 2026-08-30, 70 KB (16:9 source upscaled 1.22× to 21:9 — acceptable; reshoot at true 21:9 only if a designer beats it) |
| 13 | `media/loops/chef-on-demand-loop.mp4` | **mp4 H.264, exactly 1280×720, 10–20 s, ≤ 2 MB, no audio (`-an`), faststart, seamless loop** — hands-only cooking b-roll: flame toss, plating, garnish; no faces needed, no text | S2 hero video slot (upgrades the still when present) | ⬜ |
| 14 | `media/loops/chef-on-demand-loop-poster.webp` | 1280×720 webp ≤ 50 KB, **frame 0 of the final encode** | poster for #13 | ⬜ |
| 15 | `images/steps/chef-step-1.webp` | 640×640 webp ≤ 40 KB, flat spot illustration, brand palette, transparent bg — motif: filling the event form (phone + form) | How-it-works step 1 | ✅ 2026-08-30, 18 KB transparent |
| 16 | `images/steps/chef-step-2.webp` | as #15 — motif: the callback (phone + menu/price agreed) | How-it-works step 2 | ✅ 18 KB |
| 17 | `images/steps/chef-step-3.webp` | as #15 — motif: chef cooking at a home hob | How-it-works step 3 | ✅ 24 KB |

Video re-encode recipe is in `media/loops/README.md` (same ffmpeg line, chef
slug). The three step illustrations double as the page's "infographic": the
numbered how-it-works rail becomes an illustrated journey once they exist —
same style family as §8 so they can be produced in the same batch.

## 13. Why-us trust tiles (4 files) — ✅ shipped, 🟡 low-res refresh optional

The home "details that build trust" row renders four transparent spot
illustrations inside gradient cards (`images/why-us/`). They exist and work,
but at 208 × 208 they are below the card's retina render size.

| # | Filename | Delivered | Status |
| ---: | --- | --- | --- |
| 1 | `images/why-us/vetted.webp` | 208×208 +alpha, 6 KB | ✅ (🟡 re-export at 416×416 for retina when convenient) |
| 2 | `images/why-us/fixed-price.webp` | 208×208 +alpha, 8 KB | ✅ (🟡 same) |
| 3 | `images/why-us/support.webp` | 208×208 +alpha, 8 KB | ✅ (🟡 same) |
| 4 | `images/why-us/free-changes.webp` | 208×208 +alpha, 8 KB | ✅ (🟡 same) |

## 14. Photo-infographic banners (4 files) — ⬜ NEW class, the next trust upgrade

A new asset class: a wide photographic scene with **flat illustrated overlay
motifs from the step-art family** (dotted journey line, small icon nodes,
arrows — same brand palette, same rendering style as §8) composed INTO the
image. The photo carries warmth, the illustration carries the explanation.
**Still zero baked-in text** — every word is overlaid by the app, so keep a
clear text zone as specified per file. These visualise real, existing
processes only — nothing invented (honest-V1).

**Spec:** 1680 × 720 (21:9) webp ≤ 120 KB, photo + flat overlay motifs, text
zone kept visually quiet. Slots need dev wiring after delivery — produce in
any order.

| # | Filename | Scene + overlay | Text zone |
| ---: | --- | --- | --- |
| 1 | `images/infographics/vetting-journey.webp` | pro at a doorstep (photo) + 3-node dotted journey: ID card → document check → checkmark shield (illustrated, no words) | left third |
| 2 | `images/infographics/fixed-price.webp` | customer + pro reviewing a tablet at a kitchen table (photo) + illustrated price-tag → equals → receipt motif | left third |
| 3 | `images/infographics/become-provider.webp` | pro loading a branded van, morning light (photo) + subtle upward dotted arc with calendar and coin nodes | right third |
| 4 | `images/infographics/referral-reward.webp` | two neighbours talking over a garden fence (photo) + illustrated gift + two-way arrows motif | left third |

Placements (dev wiring, after art lands): 1 → home trust band above why-us;
2 → services catalog header band; 3 → become-provider section (replaces the
globe-only panel's empty flank); 4 → referrals page hero.

## 15. Empty-state and error illustrations (6 files) — ⬜ NEW

Today every empty state and error screen is text + a lucide glyph. One flat
spot-illustration per state, same family as §8 step art: brand palette,
transparent background, one clear focal object, 640 × 640 webp ≤ 40 KB.

| # | Filename | State it dresses | Motif |
| ---: | --- | --- | --- |
| 1 | `images/empty/no-bookings.webp` | bookings list, first visit | empty calendar with a small ember star |
| 2 | `images/empty/no-saved.webp` | saved pros, none yet | outline heart + toolbox |
| 3 | `images/empty/no-messages.webp` | messages, no conversations | two empty chat bubbles |
| 4 | `images/empty/no-notifications.webp` | notification centre, clear | resting bell |
| 5 | `images/empty/error.webp` | error boundary screen | unplugged cable, calm not alarming |
| 6 | `images/empty/not-found.webp` | 404 page | magnifying glass over a floor plan |

Slots need dev wiring after delivery (each state's component gains the same
probe-fallback pattern as `StepArt`).

## 16. Promo tile art (3 files) — ⬜ NEW

The mobile-home promo tiles and desktop promo carousel currently reuse
generic category card art. Dedicated scenes make the offers legible at a
glance. Card spec: 800 × 600 (4:3) webp ≤ 60 KB, worker-in-home photo
language, no text.

| # | Filename | Promo it dresses | Scene |
| ---: | --- | --- | --- |
| 1 | `images/promos/end-of-tenancy.webp` | "End-of-tenancy essentials" | empty bright room, boxes by the door, pro steam-cleaning carpet |
| 2 | `images/promos/emergency-plumbing.webp` | "Emergency plumbing" | pro kneeling at an open sink cabinet at night, torch light — urgency without alarm |
| 3 | `images/promos/seasonal-garden.webp` | "Summer garden tidy" | sunlit lawn mid-mow, clippings bag, hedge trimmer |

Dev wiring: the promo data's `artSlug` becomes an art path — small change,
after files land.

## 17. Service-level photos (136 files) — ⬜ NEW, the biggest visual gap

**The catalogue is three tiers deep — 14 categories → 48 subcategories → 146
services — but art only exists for the top two.** Services inherit their
subcategory's photo, so `/browse` renders its first 24 cards with **6
distinct pictures**: four identical cleaner-with-a-vacuum shots sit in one row
above four different service names, then four identical kitchen shots, then
three identical bathroom shots. It reads as broken and it undercuts the page's
only job — showing customers what they are buying.

**Spec:** 512 × 512 webp ≤ 20 KB, filled photographic frame, UK worker-in-home
scene in the navy uniform, no text. Identical to the `subs/` spec — same
camera, same pipeline, same budget — so it needs no new production setup.

**Drop location:** `apps/customer/public/images/services/items/<service-slug>.webp`

| Tier | What | Subcategories | Files |
| --- | --- | ---: | ---: |
| **P1** | 4+ services sharing one photo today | 19 | 85 |
| **P2** | exactly 3 sharing | 13 | 39 |
| **P3** | exactly 2 sharing | 6 | 12 |
| | **Total** | **38** | **136** |

The remaining 10 of the 146 services need **no file**: their subcategory holds
exactly one service, so the existing photo already reads as theirs
(`wasp-nest-removal`, `ant-treatment`, `cockroach-treatment`,
`bed-bug-treatment`, `flea-treatment`, `bird-proofing`, `ac-repair`,
`ac-service`, `ac-gas-recharge`, `emergency-lockout`).

**The acceptance rule:** each photo must be recognisably a *different job*, not
the same scene re-cropped. Within one subcategory, vary the subject of the work
— Oven Cleaning is hands in an open oven cavity, Extractor Hood Cleaning is a
filter coming out of the hood, Fridge Cleaning is an open emptied fridge. Same
kitchen is fine; same shot is not. If two files could be swapped without a
customer noticing, the pair fails.

**The full per-service brief** — all 136 filenames grouped by category and by
the photo they currently share, each with the scene its catalogue description
promises — lives in
`apps/customer/public/images/services/items/README.md`. That is the
designer's working file; this section is the status summary.

**Code is ready and shipped ahead of the art** (2026-08-31): all three surfaces
that render a service (browse card, subcategory service row, service detail
badge) now ask for service art first and fall back to the subcategory photo, so
files light up one at a time as they land. A dev adds each delivered slug to
`SHIPPED_SERVICE_ART` in `apps/customer/components/subcategory-icon.tsx`.

## Remaining work

| Batch | What | Files |
| --- | --- | ---: |
| **S1** | Service photos P1 — 4+ services per shared photo (§17) | 85 |
| **S2** | Service photos P2 — 3 per shared photo (§17) | 39 |
| **S3** | Service photos P3 — 2 per shared photo (§17) | 12 |
| **N1** | Photo-infographic banners (§14) | 4 |
| **N2** | Empty-state + error illustrations (§15) | 6 |
| **N3** | Promo tile art (§16) | 3 |
| **N4** | Why-us retina re-exports (§13, optional) | 4 |
| **V1** | Loops to spec: re-encode cleaning, deliver plumbing/electrical fresh, frame-0 posters (§5) | 6 |
| **V2** | Chef hero loop + poster (§12b #13–14 — prompt in `chef-image-prompts.md` §6) | 2 |
| **V3** | Optional next loops: gardening, handyman, appliance-repair (§11) | 6 |
| | **Total** — 136 service photos + 17 other images + 14 video | **167** |

Plus, blocked on the founder (never generated): real chef portraits + names
for `chef-content.ts` (§12), ops phone / WhatsApp numbers.

## Delivery checklist (verify before handing over)

- [ ] Every filename lowercase kebab-case, exactly as listed.
- [ ] No baked-in text, logos, prices, badges, CTAs, or watermarks
      (the uniform wordmark follows the existing card art until the standing
      branding decision says otherwise).
- [ ] File extension matches the actual format (no JPEGs named `.png`).
- [ ] Cards 800×600 ≤ 60 KB · banners 1680×720 ≤ 120 KB · subs 512×512 ·
      service photos 512×512 ≤ 20 KB · avatars 256×256 ≤ 15 KB · steps ≤ 40 KB.
- [ ] Service photos are tellable apart: no two files within one subcategory
      could be swapped without a customer noticing (§17).
- [ ] Videos exactly 1280×720, H.264, 10–20 s, ≤ 2 MB, seamless.
- [ ] Videos carry **no audio track** (`-an`) and are **web-optimised**
      (faststart).
- [ ] Loop posters are frame 0 of the final encode, ≤ 50 KB.
- [ ] Before/after pairs: one locked-off camera, identical light and props;
      only what the service changes differs.
- [ ] Run `pnpm sync:images` after adding or changing category/subcategory art
      (service photos in `items/` are customer-only — no sync needed).
- [ ] Register each delivered service slug in `SHIPPED_SERVICE_ART`
      (`apps/customer/components/subcategory-icon.tsx`) — an unlisted file is
      never requested and silently does nothing.
- [ ] Check `/services/<slug>`, a subcategory page, `/browse`, and the home
      page on mobile and desktop; no subject, face, hand, or tool cropped, and
      no two cards in one viewport carrying the same picture.
