# Urban Assist — Asset Production Checklist

Full inventory of every visual asset the app uses — with per-file status
verified against the files on disk (original audit 2026-08-22; asset
generation completed 2026-08-30 via the Antigravity batches in
`remaining-assets-antigravity-prompts.md`). Specs and art direction live in
`design-asset-guide.md`.

**Verified against disk 2026-09-12: every image class is ✅ complete at the
category, subcategory AND service tiers, and video has been removed from the
product.**

**Nothing is left to produce. Every asset is delivered, probed, and wired —
with one deliberate exception named below.**

- **§13** why-us retina (4), **§14** photo-infographics (4, regenerated as v2),
  **§15** empty states (9), **§16** promo art (3) — all delivered and probed:
  dimensions exact, every size budget met, alpha present where required, no two
  files byte-identical.
- **Wiring is done too**, which is what actually makes art visible: all 9 empty
  states + the error boundaries (§15), all 3 promos (§16), and 3 of the 4
  infographics (§14).
- **The one unwired file is `images/infographics/become-provider.webp`** — the
  globe stays on the recruitment card by owner decision 2026-09-12. Recorded in
  §14; not an oversight.
- **§5 and §11 video: ❌ removed** from the product entirely. Owner decision
  2026-09-12. `VideoLoop`, `LOOP_SLUGS` / `hasLoop` and the last `.mp4` are
  deleted, and the old video slots now show the §4 category banners / §2 card
  art that was always rendering beneath them.
- Founder-blocked, never to be generated: real chef portraits (§12).

**Delivered but not yet wired (dev work, not art):** `images/infographics/`,
`images/empty/` and `images/promos/` are on disk but referenced by **no code at
all** — 13 files that currently render nowhere. §14/§15/§16 list the target
slots.

`docs/remaining-media-antigravity-prompts.md` is the prompt pack these were
generated from; its image batches are spent and its video batch is void.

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
`plumbing-solution-card.webp` and `electrical-repair-card.webp` (duplicate bytes of
their non-`-card` twins) and `painting-decor.webp` (98 KB unreferenced) have been deleted ✅.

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

## 5. Video — ❌ REMOVED from the product 2026-09-12 (owner decision)

**There is no video anywhere in the app.** The owner's call: this section shows
images, not video. Do not re-introduce a loop, an autoplay clip, or a "video-ready"
slot without a new decision.

What was removed in code:

| What | Where | Now |
| --- | --- | --- |
| `VideoLoop` component | `packages/ui/src/video-loop.tsx` | deleted, and its `export *` line dropped from `packages/ui/src/index.ts` |
| Category hero video layer | `services/[category]/page.tsx` | gone — the hero is `ServiceImage` (card on phones, 21:9 banner at sm+) |
| Service hero video layer | `services/[category]/[subcategory]/[service]/page.tsx` | gone — the hero is the card-class `ServiceImage` |
| `LOOP_SLUGS` + `hasLoop` | `apps/customer/lib/media-manifest.ts` | deleted |
| `cleaning-loop.mp4` | `public/media/loops/` | deleted — it was the last mp4 in the repo |

> **This also closed a live bug.** `LOOP_SLUGS` still listed `cleaning` after
> `cleaning-loop.mp4` was deleted, so `/services/cleaning` rendered a `<video>`
> whose `<source>` 404'd on first scroll into view. Removing the slot fixed it.

**`media/loops/` is deleted** — the whole folder, including its 7 orphaned
posters and the README describing the retired ffmpeg pipeline. The posters
duplicated what the §4 banners already do (a wide environmental scene per
category) at a different crop, so there was nothing to salvage.
`scripts/convert-to-webp.py` no longer lists the folder in `DEFAULT_TARGETS`.

### What the hero slots show instead

Nothing new had to be produced. `VideoLoop` was a transparent layer sitting
*on top of* the real art; removing it simply uncovers what was already
rendering underneath:

| Surface | Now renders | File |
| --- | --- | --- |
| `/services/<slug>` hero, phones | category card art in a 16:10 crop | `images/services/<slug>-card.webp` (§2) |
| `/services/<slug>` hero, sm+ | category banner, 21:9, title on the washed left third | `images/services/<slug>-banner.webp` (§4) |
| Service detail hero, lg | category card art, 4:3 column | `images/services/<slug>-card.webp` (§2) |
| Chef S2 hero | chef banner — this slot never had a shipped mp4 | `images/services/chef-on-demand-banner.webp` (§12b #12) |

All 15 banners and 15 card images are shipped and registered in
`BANNER_SLUGS` / `CARD_SLUGS` (`packages/ui/src/service-media.ts`), which
`ServiceImage` resolves banner → card → icon. So the old "video section" is a
banner section, drawn from art that was already produced and paid for.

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
fabricated content). The demo set wires all eight reviews to `avatar-01..08`.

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

## 11. Optional next video loops — ❌ CANCELLED 2026-09-12

Was: `gardening`, `handyman`, `appliance-repair` loops. Cancelled with the rest
of video — see §5. `LOOP_SLUGS` no longer exists, so there is nothing to
register even if a clip appeared. Posters for these three were generated before
the decision and were deleted with the rest of `media/loops/`.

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
| 13 | `media/loops/chef-on-demand-loop.mp4` | — | — | ❌ **CANCELLED 2026-09-12** — video removed product-wide, see §5. The S2 hero is the banner still (#12). |
| 14 | `media/loops/chef-on-demand-loop-poster.webp` | — | — | ❌ delivered 2026-09-11, then deleted 2026-09-12 with the whole `media/loops/` folder. |
| 15 | `images/steps/chef-step-1.webp` | 640×640 webp ≤ 40 KB, flat spot illustration, brand palette, transparent bg — motif: filling the event form (phone + form) | How-it-works step 1 | ✅ 2026-08-30, 18 KB transparent |
| 16 | `images/steps/chef-step-2.webp` | as #15 — motif: the callback (phone + menu/price agreed) | How-it-works step 2 | ✅ 18 KB |
| 17 | `images/steps/chef-step-3.webp` | as #15 — motif: chef cooking at a home hob | How-it-works step 3 | ✅ 24 KB |

The three step illustrations double as the page's "infographic": the
numbered how-it-works rail becomes an illustrated journey once they exist —
same style family as §8 so they can be produced in the same batch.

## 13. Why-us trust tiles (4 files) — ✅ shipped, 🟡 retina re-export open (batch N4)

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

> **Delivered 2026-09-11.** Per-file generation prompts:
> `docs/remaining-media-antigravity-prompts.md` → Batch N1.

> ⚠️ **All 4 v1 files are being REGENERATED — owner decision 2026-09-12.**
>
> The v1 prompt gave each file a "copy-safe side": the third the app lays its
> headline over, to be kept visually calm. **The generator drew the motif in
> that exact third, in all four files.** Verified by opening each one:
>
> | File | Motif sits at | Third named "copy-safe" |
> | --- | --- | --- |
> | `vetting-journey.webp` | ~8–35% (left) | left |
> | `fixed-price.webp` | ~8–35% (left) | left |
> | `referral-reward.webp` | ~10–33% (left) | left |
> | `become-provider.webp` | ~68–92% (right) | right |
>
> In the app the headline needs an opaque wash to hold AA, the wash lands on the
> motif, and the file degrades to an ordinary photograph — losing the one thing
> that defines this asset class. It cannot be fixed in CSS: motif and copy
> overlap on both axes.
>
> **Fix: regenerate with the motif opposite the copy zone.** Rewritten brief with
> explicit percentage zones is `docs/remaining-media-antigravity-prompts.md` →
> **Batch N1 v2**. Zone A (0–45%) empty, subject 45–72%, motif 72–96%. Overwrite
> the same filenames; no code change needed when they land.

### Wiring status (v2 art verified in place 2026-09-12)

| File | Surface | Status |
| --- | --- | --- |
| `fixed-price.webp` | `/services` catalogue hero background, `lg+` (`catalog-client.tsx`) | ✅ wired, motif visible |
| `referral-reward.webp` | Referrals hero background, `md+` (`referral-client.tsx`) | ✅ wired, motif visible |
| `vetting-journey.webp` | Home trust band behind "The details that build trust", `lg+` (`why-us.tsx`) | ✅ wired, motif visible |
| `become-provider.webp` | — | ⬛ **Deliberately NOT wired. The globe stays. Settled 2026-09-12 — see below.** |

**All three wired surfaces use the same rule:** wash solid through ~60% where
the copy sits, fully clear by ~72–74% so the motif survives, and the copy
column capped as a *percentage* so it cannot wander onto bare photograph at a
narrower breakpoint.

#### `become-provider.webp` — closed, do not re-open

**Owner decision 2026-09-12: the globe stays and this file is not wired.** Do
not propose swapping the globe for it again, and do not add it as a background
behind the globe — the measurements below are why.

The recruitment card already has a visual anchor: a lazily-mounted WebGL globe.
Measured on the rendered page at 1440 (card 1361 × 382):

| Element | Horizontal span |
| --- | --- |
| Text column | 3.6% – 36.5% |
| Empty flank | 36.5% – 67.1% |
| **Globe column** | **67.1% – 97.8%** |
| **Where the v2 motif sits** | **74% – 95%** |

The motif lands entirely behind the globe. The "empty flank" §14 originally
promised is real, but it is in the middle of the card, not where the diagram
is — so a background photo here would hide the diagram behind a spinning
canvas, which is the same defect the v2 regeneration existed to fix.

Putting a photo behind this card also cuts against a design decision recorded
in that component: the glow blobs, the paragraph, the eyebrow pill and the
feature chips were all deliberately removed because they "competed with the CTA
for the same glance". A 21:9 photograph is a bigger competitor than any of them.

**What was decided.** Replacing the globe with the photograph was offered and
**declined — the globe is wanted.** So the file stays on disk, unreferenced and
intentionally so, kept for a future recruitment surface (a dedicated landing
page, or the provider app's own signup, which has its own `public/`).

It is the one file in `images/infographics/` that nothing renders. That is a
recorded choice, not an oversight — if a future audit flags it as orphaned art,
this is the answer.

## 15. Empty-state and error illustrations — 6 delivered ✅, **3 still missing ⬜**, 1 orphaned

Flat spot illustration per state, same family as §8 step art: brand palette,
transparent background, one clear focal object, 640 × 640 webp ≤ 40 KB.

**Audited 2026-09-12 against every `<EmptyState>` in the customer app.** Batch N2
delivered 6 files, but the app renders **9 distinct empty states**. The audit is
the reason this section is no longer marked complete.

| # | Filename | State it dresses | Status |
| ---: | --- | --- | --- |
| 1 | `images/empty/no-bookings.webp` | bookings list (all 3 tabs) | ✅ 640×640, 33.5 KB, alpha |
| 2 | `images/empty/no-messages.webp` | messages, no conversations | ✅ 26.2 KB, alpha |
| 3 | `images/empty/no-notifications.webp` | notification centre, clear | ✅ 27.9 KB, alpha |
| 4 | `images/empty/error.webp` | error boundary screen | ✅ 36 KB, alpha |
| 5 | `images/empty/not-found.webp` | 404 page | ✅ 22.7 KB, alpha |
| 6 | ~~`images/empty/no-saved.webp`~~ | ~~saved pros~~ | 🗑️ **DELETED** — orphaned file removed per audit. |
| 7 | `images/empty/no-cart.webp` | "Your cart is empty" — `cart/page.tsx:76` | ✅ 640×640, 32.0 KB, alpha |
| 8 | `images/empty/no-reviews.webp` | "No reviews yet" — `reviews-client.tsx:126` | ✅ 640×640, 24.1 KB, alpha |
| 9 | `images/empty/no-results.webp` | "No services match those filters" — `browse-client.tsx:236`, and "No matching conversations" — `messages-client.tsx:245`/`:393` | ✅ 640×640, 17.1 KB, alpha |

> **Batch N5 complete (2026-09-12).** All 8 active empty-state illustrations delivered, verified against spec, and matching house style.

**None of the 6 delivered files is wired yet.** `images/empty/` is not referenced
anywhere in the codebase; every `<EmptyState>` still renders text plus a lucide
glyph. Wiring is a dev task: `EmptyState` needs an optional art slot with the
same probe-fallback pattern as `StepArt`.

## 16. Promo tile art (3 files) — ✅ DELIVERED + WIRED 2026-09-12

The three Spotlight cards on the mobile home reused generic category card art
(cleaning / plumbing / gardening). They now render their own scenes.
Card spec: 800 × 600 (4:3) webp ≤ 60 KB, worker-in-home photo language, no text.

> **Correction 2026-09-12: there is no desktop promo carousel.** An earlier
> draft of this section claimed one. Searching for the Spotlight copy finds
> exactly one surface — `Spotlight()` in `components/mobile-home.tsx`. Nothing
> else consumes these files.

| # | Filename | Promo it dresses | Scene |
| ---: | --- | --- | --- |
| 1 | `images/promos/end-of-tenancy.webp` | "End-of-tenancy essentials" | empty bright room, boxes by the door, pro steam-cleaning carpet |
| 2 | `images/promos/emergency-plumbing.webp` | "Emergency plumbing" | pro kneeling at an open sink cabinet at night, torch light — urgency without alarm |
| 3 | `images/promos/seasonal-garden.webp` | "Summer garden tidy" | sunlit lawn mid-mow, clippings bag, hedge trimmer |

**Wired 2026-09-12.** Each Spotlight item carries an `art` key
(`end-of-tenancy` / `emergency-plumbing` / `seasonal-garden`) rendered as a
plain `<img>` from `/images/promos/`. No manifest gate — these three files are
committed, so there is no missing-file case to fall back from. The category
grid further down the same file still uses `ServiceImage`, which does need its
fallback tier.

## 17. Service-level photos (136 files) — ✅ COMPLETE (all 136 delivered + registered; re-verified on disk 2026-09-11)

> **Closed 2026-09-11.** All 136 files are on disk in
> `apps/customer/public/images/services/items/` and every slug is registered in
> `SHIPPED_SERVICE_ART` (`apps/customer/components/subcategory-icon.tsx`), so
> `/browse` now renders distinct art per service. The problem statement below is
> kept as the record of *why* this batch existed — it is history, not an open
> task. Do not re-run the `S1`–`S14` batches in
> `service-photos-antigravity-prompts.md`.

**The catalogue is three tiers deep — 14 categories → 48 subcategories → 146
services — but art previously only existed for the top two.** Services inherited their
subcategory's photo, so `/browse` rendered its first 24 cards with **only 6
distinct pictures**: four identical cleaner-with-a-vacuum shots sat in one row
above four different service names, then four identical kitchen shots, then
three identical bathroom shots. It reads as broken and undercuts the page's
only job — showing customers what they are buying.

**Spec:** 512 × 512 webp ≤ 20 KB, filled photographic frame (`object-cover`), UK worker-in-home
scene in the navy uniform, warm natural light, no text. Identical to the `subs/` spec — same
camera, same pipeline, same budget — so it needs no new production setup.

**Drop location:** `apps/customer/public/images/services/items/<service-slug>.webp`

| Tier | What | Subcategories | Files |
| --- | --- | ---: | ---: |
| **P1** | 4+ services sharing one photo today | 19 | 85 |
| **P2** | exactly 3 sharing | 13 | 39 |
| **P3** | exactly 2 sharing | 6 | 12 |
| | **Total to produce** | **38** | **136** |

The remaining 10 of the 146 services need **no new file**: their subcategory holds
exactly one service, so the existing subcategory photo already reads as theirs
(`wasp-nest-removal`, `ant-treatment`, `cockroach-treatment`,
`bed-bug-treatment`, `flea-treatment`, `bird-proofing`, `ac-repair`,
`ac-service`, `ac-gas-recharge`, `emergency-lockout`).

**The acceptance rule:** each photo must be recognisably a *different job*, not
the same scene re-cropped. Within one subcategory, vary the subject of the work
— Oven Cleaning is hands in an open oven cavity, Extractor Hood Cleaning is a
filter coming out of the hood, Fridge Cleaning is an open emptied fridge. Same
kitchen is fine; same shot is not. If two files could be swapped without a
customer noticing, the pair fails.

**The full per-service designer brief** also lives in
`apps/customer/public/images/services/items/README.md`.

**Code is ready and shipped ahead of the art** (2026-08-31): all three surfaces
that render a service (browse card, subcategory service row, service detail
badge) now ask for service art first and fall back to the subcategory photo, so
files light up one at a time as they land. A dev adds each delivered slug to
`SHIPPED_SERVICE_ART` in `apps/customer/components/subcategory-icon.tsx`.

### 17.1 Cleaning Services (21 files)

| # | Filename | Subcategory | Service Name | Scene Description | Tier | Status |
| ---: | --- | --- | --- | --- | :---: | :---: |
| 1 | `images/services/items/regular-house-cleaning.webp` | Home Cleaning | Regular House Cleaning | Weekly, fortnightly or monthly maintenance cleaning | P1 | ✅ |
| 2 | `images/services/items/deep-cleaning.webp` | Home Cleaning | Deep Cleaning | Thorough top-to-bottom clean for a fresh start | P1 | ✅ |
| 3 | `images/services/items/end-of-tenancy-cleaning.webp` | Home Cleaning | End of Tenancy Cleaning | Guaranteed deposit-ready clean for moving out | P1 | ✅ |
| 4 | `images/services/items/move-in-move-out-cleaning.webp` | Home Cleaning | Move-in/Move-out Cleaning | Fresh start or spotless handover for your new home | P1 | ✅ |
| 5 | `images/services/items/spring-cleaning.webp` | Home Cleaning | Spring Cleaning | Seasonal deep refresh for the whole home | P1 | ✅ |
| 6 | `images/services/items/deep-kitchen-cleaning.webp` | Kitchen Cleaning | Deep Kitchen Cleaning | Complete kitchen degrease and sanitise | P1 | ✅ |
| 7 | `images/services/items/oven-cleaning.webp` | Kitchen Cleaning | Oven Cleaning | Professional oven, hob and extractor valet | P1 | ✅ |
| 8 | `images/services/items/extractor-hood-cleaning.webp` | Kitchen Cleaning | Extractor Hood Cleaning | Filter replacement and deep degrease | P1 | ✅ |
| 9 | `images/services/items/fridge-cleaning.webp` | Kitchen Cleaning | Fridge Cleaning | Deep clean and sanitise fridge/freezer | P1 | ✅ |
| 10 | `images/services/items/bathroom-deep-clean.webp` | Bathroom Cleaning | Bathroom Deep Clean | Full bathroom sanitise and shine | P2 | ✅ |
| 11 | `images/services/items/limescale-removal.webp` | Bathroom Cleaning | Limescale Removal | Specialist treatment for taps, tiles and shower screens | P2 | ✅ |
| 12 | `images/services/items/tile-grout-cleaning.webp` | Bathroom Cleaning | Tile & Grout Cleaning | Steam clean and restore grout lines | P2 | ✅ |
| 13 | `images/services/items/carpet-cleaning.webp` | Carpet & Upholstery | Carpet Cleaning | Hot water extraction for carpets and rugs | P1 | ✅ |
| 14 | `images/services/items/rug-cleaning.webp` | Carpet & Upholstery | Rug Cleaning | Delicate and oriental rug specialist clean | P1 | ✅ |
| 15 | `images/services/items/sofa-cleaning.webp` | Carpet & Upholstery | Sofa Cleaning | Fabric and leather sofa deep clean | P1 | ✅ |
| 16 | `images/services/items/mattress-cleaning.webp` | Carpet & Upholstery | Mattress Cleaning | Sanitise and remove stains from mattresses | P1 | ✅ |
| 17 | `images/services/items/curtain-cleaning.webp` | Carpet & Upholstery | Curtain Cleaning | In-situ or removal clean for curtains and blinds | P1 | ✅ |
| 18 | `images/services/items/internal-windows.webp` | Window Cleaning | Internal Windows | Streak-free clean for interior glass | P1 | ✅ |
| 19 | `images/services/items/external-windows.webp` | Window Cleaning | External Windows | Reach-and-wash system for exterior glass | P1 | ✅ |
| 20 | `images/services/items/conservatory-cleaning.webp` | Window Cleaning | Conservatory Cleaning | Roof and frame clean for conservatories | P1 | ✅ |
| 21 | `images/services/items/gutter-cleaning.webp` | Window Cleaning | Gutter Cleaning | Clear debris and flush downpipes | P1 | ✅ |

### 17.2 Plumbing (15 files)

| # | Filename | Subcategory | Service Name | Scene Description | Tier | Status |
| ---: | --- | --- | --- | --- | :---: | :---: |
| 22 | `images/services/items/tap-repair.webp` | Repairs | Tap Repair | Fix dripping, leaking or stiff taps | P1 | ✅ |
| 23 | `images/services/items/pipe-leak-repair.webp` | Repairs | Pipe Leak Repair | Locate and repair leaking pipes | P1 | ✅ |
| 24 | `images/services/items/toilet-repair.webp` | Repairs | Toilet Repair | Fix running, leaking or blocked toilets | P1 | ✅ |
| 25 | `images/services/items/shower-repair.webp` | Repairs | Shower Repair | Fix electric, mixer or power showers | P1 | ✅ |
| 26 | `images/services/items/sink-repair.webp` | Repairs | Sink Repair | Unblock, reseal or replace kitchen/bathroom sinks | P1 | ✅ |
| 27 | `images/services/items/tap-installation.webp` | Installations | Tap Installation | Fit new kitchen or bathroom taps | P1 | ✅ |
| 28 | `images/services/items/toilet-installation.webp` | Installations | Toilet Installation | Supply and fit new WC suite | P1 | ✅ |
| 29 | `images/services/items/basin-installation.webp` | Installations | Basin Installation | Fit pedestal, countertop or wall-hung basin | P1 | ✅ |
| 30 | `images/services/items/shower-installation.webp` | Installations | Shower Installation | Electric, mixer or digital shower fitting | P1 | ✅ |
| 31 | `images/services/items/dishwasher-installation.webp` | Installations | Dishwasher Installation | Plumb in and connect new dishwasher | P1 | ✅ |
| 32 | `images/services/items/washing-machine-installation.webp` | Installations | Washing Machine Installation | Connect and level new washing machine | P1 | ✅ |
| 33 | `images/services/items/burst-pipe.webp` | Emergency Plumbing | Burst Pipe | Emergency pipe repair and water damage mitigation | P1 | ✅ |
| 34 | `images/services/items/blocked-drain.webp` | Emergency Plumbing | Blocked Drain | High-pressure jetting and drain clearance | P1 | ✅ |
| 35 | `images/services/items/overflow.webp` | Emergency Plumbing | Overflow | Fix overflowing tanks, cisterns or gullies | P1 | ✅ |
| 36 | `images/services/items/water-leak.webp` | Emergency Plumbing | Water Leak | Trace and repair hidden water leaks | P1 | ✅ |

### 17.3 Electrical (13 files)

| # | Filename | Subcategory | Service Name | Scene Description | Tier | Status |
| ---: | --- | --- | --- | --- | :---: | :---: |
| 37 | `images/services/items/socket-repair.webp` | Repairs | Socket Repair | Fix loose, cracked or non-working sockets | P1 | ✅ |
| 38 | `images/services/items/light-repair.webp` | Repairs | Light Repair | Fix faulty switches, fittings or circuits | P1 | ✅ |
| 39 | `images/services/items/circuit-fault.webp` | Repairs | Circuit Fault | Diagnose and repair tripping circuits | P1 | ✅ |
| 40 | `images/services/items/fuse-box-repair.webp` | Repairs | Fuse Box Repair | Repair or upgrade consumer units | P1 | ✅ |
| 41 | `images/services/items/light-fitting-installation.webp` | Installations | Light Fitting Installation | Fit pendant, spotlights, ceiling lights | P1 | ✅ |
| 42 | `images/services/items/ceiling-fan-installation.webp` | Installations | Ceiling Fan | Supply and install ceiling fan with light | P1 | ✅ |
| 43 | `images/services/items/smart-doorbell-installation.webp` | Installations | Smart Doorbell | Wire and configure video doorbell | P1 | ✅ |
| 44 | `images/services/items/cctv-installation.webp` | Installations | CCTV Installation | Multi-camera security system setup | P1 | ✅ |
| 45 | `images/services/items/ev-charger-installation.webp` | Installations | EV Charger Installation | Home EV charge point supply and fit | P1 | ✅ |
| 46 | `images/services/items/additional-sockets.webp` | Installations | Additional Sockets | Add new power points or USB sockets | P1 | ✅ |
| 47 | `images/services/items/electrical-inspection.webp` | Testing & Certification | Electrical Inspection (EICR) | Full electrical condition report for landlords/homeowners | P2 | ✅ |
| 48 | `images/services/items/pat-testing.webp` | Testing & Certification | PAT Testing | Portable appliance testing for businesses/landlords | P2 | ✅ |
| 49 | `images/services/items/smoke-alarm-installation.webp` | Testing & Certification | Smoke Alarm Installation | Fit and test mains/battery smoke and heat alarms | P2 | ✅ |

### 17.4 Handyman (12 files)

| # | Filename | Subcategory | Service Name | Scene Description | Tier | Status |
| ---: | --- | --- | --- | --- | :---: | :---: |
| 50 | `images/services/items/ikea-furniture-assembly.webp` | Furniture Assembly | IKEA Furniture Assembly | Wardrobes, beds, desks, shelving units | P1 | ✅ |
| 51 | `images/services/items/wardrobe-assembly.webp` | Furniture Assembly | Wardrobe Assembly | Sliding door, hinged or walk-in wardrobes | P1 | ✅ |
| 52 | `images/services/items/bed-assembly.webp` | Furniture Assembly | Bed Assembly | Bed frames, divans, ottoman storage beds | P1 | ✅ |
| 53 | `images/services/items/office-furniture-assembly.webp` | Furniture Assembly | Office Furniture | Desks, chairs, filing cabinets, workstations | P1 | ✅ |
| 54 | `images/services/items/tv-mounting.webp` | Wall Mounting | TV Mounting | Bracket supply and wall mount with cable management | P1 | ✅ |
| 55 | `images/services/items/shelf-installation.webp` | Wall Mounting | Shelf Installation | Floating, bracketed or built-in shelving | P1 | ✅ |
| 56 | `images/services/items/mirror-hanging.webp` | Wall Mounting | Mirror Hanging | Heavy mirror and artwork installation | P1 | ✅ |
| 57 | `images/services/items/curtain-pole-installation.webp` | Wall Mounting | Curtain Pole Installation | Track, pole or tension wire fitting | P1 | ✅ |
| 58 | `images/services/items/door-handle-repair.webp` | General Repairs | Door Handle Repair | Fix loose, broken or stiff handles | P1 | ✅ |
| 59 | `images/services/items/lock-replacement.webp` | General Repairs | Lock Replacement | Change cylinder, mortice or digital locks | P1 | ✅ |
| 60 | `images/services/items/minor-repairs.webp` | General Repairs | Minor Repairs | Loose hinges, squeaky floors, small plaster patches | P1 | ✅ |
| 61 | `images/services/items/picture-hanging.webp` | General Repairs | Picture Hanging | Art, photos and gallery wall arrangement | P1 | ✅ |

### 17.5 Painting & Decorating (8 files)

| # | Filename | Subcategory | Service Name | Scene Description | Tier | Status |
| ---: | --- | --- | --- | --- | :---: | :---: |
| 62 | `images/services/items/room-painting.webp` | Interior Painting | Room Painting | Single room walls, ceiling and woodwork | P1 | ✅ |
| 63 | `images/services/items/whole-house-painting.webp` | Interior Painting | Whole House Painting | Complete interior redecoration | P1 | ✅ |
| 64 | `images/services/items/wallpaper-installation.webp` | Interior Painting | Wallpaper Installation | Hang paste-the-wall or traditional wallpaper | P1 | ✅ |
| 65 | `images/services/items/wallpaper-removal.webp` | Interior Painting | Wallpaper Removal | Strip old paper and prep walls for paint | P1 | ✅ |
| 66 | `images/services/items/exterior-house-painting.webp` | Exterior Painting | Exterior House Painting | Full exterior masonry, render and woodwork | P1 | ✅ |
| 67 | `images/services/items/fence-painting.webp` | Exterior Painting | Fence Painting | Stain or paint garden fencing | P1 | ✅ |
| 68 | `images/services/items/deck-painting.webp` | Exterior Painting | Deck Painting | Oil, stain or paint wooden decking | P1 | ✅ |
| 69 | `images/services/items/garage-painting.webp` | Exterior Painting | Garage Painting | Interior/exterior garage doors and walls | P1 | ✅ |

### 17.6 Carpentry (9 files)

| # | Filename | Subcategory | Service Name | Scene Description | Tier | Status |
| ---: | --- | --- | --- | --- | :---: | :---: |
| 70 | `images/services/items/custom-shelves.webp` | Custom Furniture | Custom Shelves | Floating, alcove or floor-to-ceiling shelving | P2 | ✅ |
| 71 | `images/services/items/wardrobes.webp` | Custom Furniture | Wardrobes | Fitted sliding or hinged door wardrobes | P2 | ✅ |
| 72 | `images/services/items/cabinets.webp` | Custom Furniture | Cabinets | Kitchen, bathroom or utility cupboards | P2 | ✅ |
| 73 | `images/services/items/door-hanging.webp` | Doors | Door Hanging | Fit new internal or external doors | P2 | ✅ |
| 74 | `images/services/items/door-repair.webp` | Doors | Door Repair | Plane, adjust hinges, fix sticking doors | P2 | ✅ |
| 75 | `images/services/items/lock-installation.webp` | Doors | Lock Installation | Mortice, cylinder or smart lock fitting | P2 | ✅ |
| 76 | `images/services/items/laminate-flooring.webp` | Flooring | Laminate Flooring | Click-lock laminate supply and fit | P2 | ✅ |
| 77 | `images/services/items/hardwood-flooring.webp` | Flooring | Hardwood Flooring | Solid or engineered wood floor fitting | P2 | ✅ |
| 78 | `images/services/items/skirting-boards.webp` | Flooring | Skirting Boards | Supply, fit and finish new skirting | P2 | ✅ |

### 17.7 Gardening & Outdoor (11 files)

| # | Filename | Subcategory | Service Name | Scene Description | Tier | Status |
| ---: | --- | --- | --- | --- | :---: | :---: |
| 79 | `images/services/items/grass-cutting.webp` | Garden Maintenance | Grass Cutting | Lawn mowing, edging and clippings removal | P1 | ✅ |
| 80 | `images/services/items/hedge-trimming.webp` | Garden Maintenance | Hedge Trimming | Shape and reduce hedges of all sizes | P1 | ✅ |
| 81 | `images/services/items/weed-removal.webp` | Garden Maintenance | Weed Removal | Clear weeds from beds, paths and drives | P1 | ✅ |
| 82 | `images/services/items/garden-clearance.webp` | Garden Maintenance | Garden Clearance | Full garden tidy and green waste removal | P1 | ✅ |
| 83 | `images/services/items/turf-installation.webp` | Landscaping | Turf Installation | New lawn preparation and turf laying | P1 | ✅ |
| 84 | `images/services/items/patio-installation.webp` | Landscaping | Patio Installation | Slab, porcelain or stone patio laying | P1 | ✅ |
| 85 | `images/services/items/decking.webp` | Landscaping | Decking | Timber or composite deck construction | P1 | ✅ |
| 86 | `images/services/items/fencing.webp` | Landscaping | Fencing | Panel, closeboard or post-and-rail fencing | P1 | ✅ |
| 87 | `images/services/items/tree-pruning.webp` | Tree Surgery | Tree Pruning | Crown reduction, thinning and deadwood removal | P2 | ✅ |
| 88 | `images/services/items/tree-removal.webp` | Tree Surgery | Tree Removal | Sectional felling or straight drop | P2 | ✅ |
| 89 | `images/services/items/stump-grinding.webp` | Tree Surgery | Stump Grinding | Grind out tree stumps below ground level | P2 | ✅ |

### 17.8 Pest Control (2 files to produce · 6 covered by subcategory photos)

| # | Filename | Subcategory | Service Name | Scene Description | Tier | Status |
| ---: | --- | --- | --- | --- | :---: | :---: |
| 90 | `images/services/items/rat-treatment.webp` | Rats & Mice | Rat Treatment | Baiting, trapping and entry point proofing | P3 | ✅ |
| 91 | `images/services/items/mouse-treatment.webp` | Rats & Mice | Mouse Treatment | Rapid eradication and prevention | P3 | ✅ |

*Single-service subcategories in Pest Control (already covered 1:1, no new item file needed):*
- `wasps` → `wasp-nest-removal` (uses `images/services/subs/wasps.webp` ✅)
- `ants` → `ant-treatment` (uses `images/services/subs/ants.webp` ✅)
- `cockroaches` → `cockroach-treatment` (uses `images/services/subs/cockroaches.webp` ✅)
- `bed-bugs` → `bed-bug-treatment` (uses `images/services/subs/bed-bugs.webp` ✅)
- `fleas` → `flea-treatment` (uses `images/services/subs/fleas.webp` ✅)
- `birds` → `bird-proofing` (uses `images/services/subs/birds.webp` ✅)

### 17.9 Appliance Services (10 files)

| # | Filename | Subcategory | Service Name | Scene Description | Tier | Status |
| ---: | --- | --- | --- | --- | :---: | :---: |
| 92 | `images/services/items/washing-machine-repair.webp` | Repair | Washing Machine | Drum, pump, motor, control board faults | P1 | ✅ |
| 93 | `images/services/items/dishwasher-repair.webp` | Repair | Dishwasher | Drain, heating, spray arm, electronics | P1 | ✅ |
| 94 | `images/services/items/tumble-dryer-repair.webp` | Repair | Tumble Dryer | Heating, belt, sensor, condenser issues | P1 | ✅ |
| 95 | `images/services/items/oven-repair.webp` | Repair | Oven | Element, thermostat, fan, door seal faults | P1 | ✅ |
| 96 | `images/services/items/fridge-freezer-repair.webp` | Repair | Fridge Freezer | Cooling, defrost, compressor, seals | P1 | ✅ |
| 97 | `images/services/items/microwave-repair.webp` | Repair | Microwave | Magnetron, turntable, control panel | P1 | ✅ |
| 98 | `images/services/items/washing-machine-install.webp` | Installation | Washing Machine | Plumb in, level and test new machine | P1 | ✅ |
| 99 | `images/services/items/dishwasher-install.webp` | Installation | Dishwasher | Connect water, waste and power | P1 | ✅ |
| 100 | `images/services/items/electric-cooker-install.webp` | Installation | Electric Cooker | Hardwire and commission cooker/oven | P1 | ✅ |
| 101 | `images/services/items/integrated-appliances.webp` | Installation | Integrated Appliances | Built-in fridge, freezer, wine cooler fitting | P1 | ✅ |

### 17.10 Heating & Gas (9 files)

| # | Filename | Subcategory | Service Name | Scene Description | Tier | Status |
| ---: | --- | --- | --- | --- | :---: | :---: |
| 102 | `images/services/items/boiler-repair.webp` | Boiler Services | Boiler Repair | Fault diagnosis and repair for all brands | P2 | ✅ |
| 103 | `images/services/items/boiler-installation.webp` | Boiler Services | Boiler Installation | New combi, system or heat-only boiler | P2 | ✅ |
| 104 | `images/services/items/boiler-service.webp` | Boiler Services | Boiler Service | Annual Gas Safe service and safety check | P2 | ✅ |
| 105 | `images/services/items/radiator-installation.webp` | Central Heating | Radiator Installation | New or replacement radiator fitting | P2 | ✅ |
| 106 | `images/services/items/radiator-bleeding.webp` | Central Heating | Radiator Bleeding | Remove air from heating system | P2 | ✅ |
| 107 | `images/services/items/thermostat-installation.webp` | Central Heating | Thermostat Installation | Smart or programmable thermostat fitting | P2 | ✅ |
| 108 | `images/services/items/gas-safety-certificate.webp` | Gas Safety | Gas Safety Certificate (CP12) | Landlord annual gas safety check | P2 | ✅ |
| 109 | `images/services/items/gas-leak-inspection.webp` | Gas Safety | Gas Leak Inspection | Emergency leak detection and repair | P2 | ✅ |
| 110 | `images/services/items/cooker-installation.webp` | Gas Safety | Gas Cooker Installation | Connect and commission gas hob/oven | P2 | ✅ |

### 17.11 Air Conditioning (3 files to produce · 3 covered by subcategory photos)

| # | Filename | Subcategory | Service Name | Scene Description | Tier | Status |
| ---: | --- | --- | --- | --- | :---: | :---: |
| 111 | `images/services/items/ac-split-install.webp` | Installation | Split System Installation | Wall-mounted unit with outdoor condenser | P2 | ✅ |
| 112 | `images/services/items/ac-multi-install.webp` | Installation | Multi-Split Installation | Multiple indoor units from one outdoor | P2 | ✅ |
| 113 | `images/services/items/ac-ducted-install.webp` | Installation | Ducted Installation | Concealed central air conditioning | P2 | ✅ |

*Single-service subcategories in Air Conditioning (already covered 1:1, no new item file needed):*
- `ac-repair` → `ac-repair` (uses `images/services/subs/ac-repair.webp` ✅)
- `ac-servicing` → `ac-service` (uses `images/services/subs/ac-servicing.webp` ✅)
- `ac-gas-recharge` → `ac-gas-recharge` (uses `images/services/subs/ac-gas-recharge.webp` ✅)

### 17.12 Roofing (8 files)

| # | Filename | Subcategory | Service Name | Scene Description | Tier | Status |
| ---: | --- | --- | --- | --- | :---: | :---: |
| 114 | `images/services/items/roof-leak-repair.webp` | Roof Repair | Roof Leak Repair | Trace and fix roof leaks | P1 | ✅ |
| 115 | `images/services/items/tile-replacement.webp` | Roof Repair | Tile/Slate Replacement | Replace broken or missing roof tiles | P1 | ✅ |
| 116 | `images/services/items/flashing-repair.webp` | Roof Repair | Lead Flashing Repair | Chimney, valley and abutment flashing | P1 | ✅ |
| 117 | `images/services/items/repointing.webp` | Roof Repair | Ridge Repointing | Re-bed and point ridge tiles | P1 | ✅ |
| 118 | `images/services/items/full-roof-replacement.webp` | Roof Replacement | Full Roof Replacement | Strip and re-cover complete roof | P3 | ✅ |
| 119 | `images/services/items/flat-roof.webp` | Roof Replacement | Flat Roof | EPDM, GRP or felt flat roof systems | P3 | ✅ |
| 120 | `images/services/items/chimney-repair.webp` | Chimney & Guttering | Chimney Repair | Repoint, flaunch, pot and cowl work | P3 | ✅ |
| 121 | `images/services/items/gutter-replacement.webp` | Chimney & Guttering | Gutter Replacement | uPVC, aluminium or cast iron gutters | P3 | ✅ |

### 17.13 Locksmith (8 files to produce · 1 covered by subcategory photo)

| # | Filename | Subcategory | Service Name | Scene Description | Tier | Status |
| ---: | --- | --- | --- | --- | :---: | :---: |
| 122 | `images/services/items/cylinder-change.webp` | Lock Replacement | Euro Cylinder Change | Anti-snap, 3-star security cylinders | P2 | ✅ |
| 123 | `images/services/items/mortice-lock-change.webp` | Lock Replacement | Mortice Lock Change | 5-lever BS3621 insurance-approved locks | P2 | ✅ |
| 124 | `images/services/items/smart-lock-install.webp` | Lock Replacement | Smart Lock Installation | Keyless entry with app control | P2 | ✅ |
| 125 | `images/services/items/door-alignment.webp` | Door Repair | Door Alignment | Adjust hinges, strikers and closers | P3 | ✅ |
| 126 | `images/services/items/door-frame-repair.webp` | Door Repair | Door Frame Repair | Repair split or damaged frames | P3 | ✅ |
| 127 | `images/services/items/security-assessment.webp` | Security Upgrade | Security Assessment | Home security survey and recommendations | P2 | ✅ |
| 128 | `images/services/items/door-reinforcement.webp` | Security Upgrade | Door Reinforcement | London bars, hinge bolts, viewers | P2 | ✅ |
| 129 | `images/services/items/window-locks.webp` | Security Upgrade | Window Locks | Keyed and push-button window locks | P2 | ✅ |

*Single-service subcategory in Locksmith (already covered 1:1, no new item file needed):*
- `lockout-service` → `emergency-lockout` (uses `images/services/subs/lockout-service.webp` ✅)

### 17.14 Moving Services (7 files)

| # | Filename | Subcategory | Service Name | Scene Description | Tier | Status |
| ---: | --- | --- | --- | --- | :---: | :---: |
| 130 | `images/services/items/local-move.webp` | House Move | Local Move | Same city/town house removal | P3 | ✅ |
| 131 | `images/services/items/long-distance-move.webp` | House Move | Long Distance Move | UK-wide relocation service | P3 | ✅ |
| 132 | `images/services/items/packing-service.webp` | Packing | Packing Service | Full or part packing with materials | P3 | ✅ |
| 133 | `images/services/items/unpacking-service.webp` | Packing | Unpacking Service | Unpack and organise at new home | P3 | ✅ |
| 134 | `images/services/items/single-item.webp` | Man & Van | Single Item | Sofa, bed, appliance or large item | P2 | ✅ |
| 135 | `images/services/items/student-move.webp` | Man & Van | Student Move | Budget move for student accommodation | P2 | ✅ |
| 136 | `images/services/items/furniture-transport.webp` | Man & Van | Furniture Transport | Delivery/collection for purchased items | P2 | ✅ |

## Remaining work — none

| Batch | What | Status |
| --- | --- | --- |
| **S1–S3** | Service photos (§17) | ✅ 136 / 136 |
| **N1 v2** | Photo-infographic banners (§14) | ✅ 4 / 4 regenerated, motif off the copy zone |
| **N2 + N5** | Empty state + error illustrations (§15) | ✅ 9 / 9 |
| **N3** | Promo tile art (§16) | ✅ 3 / 3 |
| **N4** | Why-us retina re-exports (§13) | ✅ 4 / 4 at 416×416 |
| **V1–V3** | All video loops (§5, §11, §12b) | ❌ cancelled — not produced, not wanted |
| | **Left to produce** | **nothing** |

Every file was probed rather than taken on trust: exact dimensions, size under
budget, alpha present where the spec requires it, and no two files in a batch
byte-identical.

**Wiring is done as well**, which is the part that actually puts art on screen:

| Class | Wired into |
| --- | --- |
| §15 empty states (8 files, 9 states) | `EmptyState` / `ErrorState` gained an opt-in `art` prop; 9 empty-state call sites + 8 customer error boundaries |
| §16 promo art (3) | `Spotlight()` in `mobile-home.tsx` |
| §14 infographics (3 of 4) | `/services` hero, referrals hero, home trust band |
| §13 why-us (4) | already wired; re-exported at 2× |

Two deliberate exceptions, both recorded, neither an oversight:

1. **`images/infographics/become-provider.webp` is not wired.** The globe stays
   on the recruitment card — owner decision 2026-09-12, reasoning and
   measurements in §14.
2. **Blocked on the founder** (never to be generated): real chef portraits +
   names for `chef-content.ts` (§12), ops phone / WhatsApp numbers.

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
- [ ] **No video.** There is no video in this product (§5). Any `.mp4`, `<video>`
      tag, or autoplay slot in a delivery is out of spec by definition.
- [ ] Transparent classes really carry alpha — §13 why-us and §15 empty states.
      Open each on a dark background: a white box means the alpha was flattened.
- [ ] New folders exist before delivery: `images/infographics/`, `images/empty/`,
      `images/promos/`.
- [ ] Before/after pairs: one locked-off camera, identical light and props;
      only what the service changes differs.
- [ ] Run `pnpm sync:images` after adding or changing category/subcategory art
      (service photos in `items/` are customer-only — no sync needed).
- [ ] Register every new slug in its manifest — an unlisted file is never
      requested and silently does nothing, however correct the art is.
      Which manifest depends on the class:
      `STEP_ART` → `apps/customer/lib/media-manifest.ts` (its only remaining
      export, now that the loop gate is gone);
      `BANNER_SLUGS` / `CARD_SLUGS` / `ICON_SLUGS` → `packages/ui/src/service-media.ts`;
      `SHIPPED_SERVICE_ART` / `SHIPPED_SUB_ART` → `apps/customer/components/subcategory-icon.tsx`
      (both already fully populated — §3 and §17 are closed).
      The §14/§15/§16 classes have no manifest yet; each needs its slot wired
      once the art lands.
- [ ] Check `/services/<slug>`, a subcategory page, `/browse`, and the home
      page on mobile and desktop; no subject, face, hand, or tool cropped, and
      no two cards in one viewport carrying the same picture.
