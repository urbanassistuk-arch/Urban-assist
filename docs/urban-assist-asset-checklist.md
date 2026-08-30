# Urban Assist — Asset Production Checklist

Full inventory of every visual asset the app uses — done AND not done — with
per-file status verified against the files on disk (audit 2026-08-22). Specs
and art direction live in `design-asset-guide.md`. Production priorities are at
the bottom; each batch is shippable on its own.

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

512 × 512 webp, filled photographic frame. All 48 exist and render; seven are
temporary crops derived from other art and should be replaced with real shots.

**Specification:** 512 × 512 px, transparent background (app tints the tile), ≤ 20 KB, WebP, badge-illustration style, ~15% padding. Fallback = current lucide glyph.

| # | Filename | Dimensions | Format | Status |
| ---: | --- | ---: | --- | --- |
| 1 | `images/services/subs/home-cleaning.webp` | 512 × 512 | WebP | ✅ Already done |
| 2 | `images/services/subs/kitchen-cleaning.webp` | 512 × 512 | WebP | ✅ Already done |
| 3 | `images/services/subs/bathroom-cleaning.webp` | 512 × 512 | WebP | ⬜ Not started |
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
| 18 | `images/services/subs/carpentry-doors.webp` | 512 × 512 | WebP | ⬜ Not started |
| 19 | `images/services/subs/carpentry-flooring.webp` | 512 × 512 | WebP | ⬜ Not started |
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
| 30 | `images/services/subs/appliance-repair.webp` | 512 × 512 | WebP | ⬜ Not started |
| 31 | `images/services/subs/appliance-installation.webp` | 512 × 512 | WebP | ⬜ Not started |
| 32 | `images/services/subs/boiler.webp` | 512 × 512 | WebP | ✅ Already done |
| 33 | `images/services/subs/heating-services.webp` | 512 × 512 | WebP | ✅ Already done |
| 34 | `images/services/subs/gas-services.webp` | 512 × 512 | WebP | ✅ Already done |
| 35 | `images/services/subs/ac-installation.webp` | 512 × 512 | WebP | ✅ Already done |
| 36 | `images/services/subs/ac-repair.webp` | 512 × 512 | WebP | ✅ Already done |
| 37 | `images/services/subs/ac-servicing.webp` | 512 × 512 | WebP | ⬜ Not started |
| 38 | `images/services/subs/ac-gas-recharge.webp` | 512 × 512 | WebP | ✅ Already done |
| 39 | `images/services/subs/roof-repair.webp` | 512 × 512 | WebP | ✅ Already done |
| 40 | `images/services/subs/roof-replacement.webp` | 512 × 512 | WebP | ✅ Already done |
| 41 | `images/services/subs/chimney-gutter.webp` | 512 × 512 | WebP | ✅ Already done |
| 42 | `images/services/subs/lockout-service.webp` | 512 × 512 | WebP | ✅ Already done |
| 43 | `images/services/subs/lock-replacement.webp` | 512 × 512 | WebP | ⬜ Not started |
| 44 | `images/services/subs/door-repair-locksmith.webp` | 512 × 512 | WebP | ✅ Already done |
| 45 | `images/services/subs/security-upgrade.webp` | 512 × 512 | WebP | ✅ Already done |
| 46 | `images/services/subs/house-move.webp` | 512 × 512 | WebP | ✅ Already done |
| 47 | `images/services/subs/packing-services.webp` | 512 × 512 | WebP | ✅ Already done |
| 48 | `images/services/subs/man-van.webp` | 512 × 512 | WebP | ✅ Already done |

**🟡 The 7 temporary stand-ins to replace:**

| # | Filename | Wanted scene |
| ---: | --- | --- |
| 7 | `images/services/subs/bathroom-cleaning.webp` | pro cleaning a bathroom (tiles/shower/basin) |
| 30 | `images/services/subs/appliance-repair.webp` | pro repairing a washing machine or oven |
| 31 | `images/services/subs/appliance-installation.webp` | pro installing/plumbing-in an appliance (must read differently from the repair shot) |
| 37 | `images/services/subs/ac-servicing.webp` | pro servicing a wall AC unit (filters/gauge) |
| 18 | `images/services/subs/carpentry-doors.webp` | pro fitting or planing an internal door |
| 19 | `images/services/subs/carpentry-flooring.webp` | pro laying wood/laminate flooring |
| 43 | `images/services/subs/lock-replacement.webp` | pro replacing a cylinder/mortice lock (not a lockout scene) |

**✅ The 41 that pass** (refresh only if the designer can beat them):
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
visually quiet** for overlay text. The 2026-08-14 delivery was rejected in full
(poster-style art, baked-in claims/logos/CTAs, off-brand palette, wrong
subjects) and never wired in; nothing has shipped since.

| # | Filename | Status |
| ---: | --- | --- |
| 1 | `images/services/cleaning-banner.webp` | ⬜ |
| 2 | `images/services/plumbing-banner.webp` | ⬜ |
| 3 | `images/services/electrical-banner.webp` | ⬜ |
| 4 | `images/services/gardening-banner.webp` | ⬜ |
| 5 | `images/services/appliance-repair-banner.webp` | ⬜ |
| 6 | `images/services/handyman-banner.webp` | ⬜ |
| 7 | `images/services/carpentry-banner.webp` | ⬜ |
| 8 | `images/services/painting-banner.webp` | ⬜ |
| 9 | `images/services/locksmith-banner.webp` | ⬜ |
| 10 | `images/services/pest-control-banner.webp` | ⬜ |
| 11 | `images/services/heating-gas-banner.webp` | ⬜ |
| 12 | `images/services/air-conditioning-banner.webp` | ⬜ |
| 13 | `images/services/roofing-banner.webp` | ⬜ |
| 14 | `images/services/moving-services-banner.webp` | ⬜ |

Re-brief (unchanged from the rejection): a single wide environmental photograph
— a real room or exterior mid-work, or the finished result. No text, no logos,
no badges, no icon strips, no buttons. One image per category, named for the
category it actually depicts.

## 5. Video loops and posters (6 files) — ⛔ all mp4s fail, 1 poster over

**Spec:** mp4 H.264, **exactly 1280 × 720**, 10–20 s, ≤ 2 MB, seamless loop,
**no audio track** (`-an`), **web-optimised/faststart**. Poster webp 1280 × 720
≤ 50 KB from **frame 0 of the final encode**.

| # | Filename | Delivered | Status |
| ---: | --- | --- | --- |
| 1 | `media/loops/cleaning-loop.mp4` | 1920×1080, 3.5 s, 2.9 MB, audio, no faststart | ⛔ wrong size, too short, over budget, has audio |
| 2 | `media/loops/plumbing-loop.mp4` | 1920×1080, 10 s, 9.1 MB, audio, no faststart | ⛔ wrong size, 4.6× over budget, has audio |
| 3 | `media/loops/electrical-loop.mp4` | 1920×1080, 10 s, 9.2 MB, audio, no faststart | ⛔ wrong size, 4.6× over budget, has audio |
| 4 | `media/loops/cleaning-loop-poster.webp` | 1280×720, 69 KB | ⛔ over the 50 KB budget |
| 5 | `media/loops/plumbing-loop-poster.webp` | 1280×720, 50 KB | ✅ (re-export from frame 0 of the new encode) |
| 6 | `media/loops/electrical-loop-poster.webp` | 1280×720, 49 KB | ✅ (re-export from frame 0 of the new encode) |

**Re-encode, not re-shoot** — the source clips are fine. Recipe in
`media/loops/README.md`. Re-cut `cleaning-loop` to 10–20 s from the source
first. Export each poster from frame 0 of the final encode so the poster→video
handover is invisible.

## 6. Before/after pairs (6 files) — ✅ complete (cleaning + gardening regenerated 2026-08-30 as true locked-camera edit pairs, all ≤ 60 KB)

**Spec:** 800 × 600 (4:3) webp ≤ 60 KB each. One scene, one **locked-off
camera**, both frames: same position, lens, light, furniture. Only what the
service changes may differ — nothing added, replaced or grown.

| # | Filename | Delivered | Status |
| ---: | --- | --- | --- |
| 1 | `images/services/painting-before.webp` | 800×600, 31 KB | ✅ the reference pair — match this |
| 2 | `images/services/painting-after.webp` | 800×600, 27 KB | ✅ |
| 3 | `images/services/cleaning-before.webp` | 800×600, 67 KB | ⛔ frame is right, 7 KB over budget — re-export |
| 4 | `images/services/cleaning-after.webp` | 800×600, 58 KB | ⛔ redo — swaps the sofa and rug for different ones; must be the same room with only the mess removed |
| 5 | `images/services/gardening-before.webp` | 800×600, 158 KB | ⛔ redo — 2.6× over budget, and see the pair note |
| 6 | `images/services/gardening-after.webp` | 800×600, 160 KB | ⛔ redo — camera moves, light changes, and a hedge/lavender/tree appear that aren't in the "before" |

Only `cleaning`, `gardening`, `painting` display this slider; more categories
need a code change first (`TRANSFORM_CATEGORIES`).

## 7. Desktop hero collage art (2 files) — ✅ replaced 2026-08-30 at correct ratios (960×1200 + 800×800)

The home-page desktop hero shows two floating polaroid-style cards. Both files
exist but are landscape art crushed into portrait/square frames. Same
filenames — drop-in replace, no code change.

| # | Filename | Delivered | Frame needs | Status |
| ---: | --- | --- | --- | --- |
| 1 | `images/services/home-cleaning-big.webp` | 1024×410, 50 KB | **portrait 4:5** → produce 960×1200 | ⛔ shows a horizontal sliver |
| 2 | `images/services/plumbing-solution.webp` | 922×615, 37 KB | **square 1:1** → produce 800×800 | ⛔ cropped hard |

## 8. How-it-works step illustrations (3 files) — ✅ delivered 2026-08-30 (brand-palette flat art, transparent, ≤ 24 KB each)

Square webp ~640×640, ≤ 40 KB, flat spot illustration in the brand palette,
transparent background. Slot shows a designed tinted-square fallback today.

| # | Filename | Motif | Status |
| ---: | --- | --- | --- |
| 1 | `images/steps/step-1.webp` | choose a service (browsing/selecting) | ⬜ |
| 2 | `images/steps/step-2.webp` | pick a time (calendar/clock) | ⬜ |
| 3 | `images/steps/step-3.webp` | we match your pro (professional/checkmark) | ⬜ |

## 9. Reviewer avatars (8 files) — ✅ delivered 2026-08-30 (256×256, 6–9 KB each)

256 × 256 webp ≤ 15 KB each. UK-diverse, warm light, plain background,
AI-generated or licensed only. Slots degrade to initials circles today.

| # | Filename | Status |
| ---: | --- | --- |
| 1–8 | `images/people/avatar-01.webp` … `avatar-08.webp` | ⬜ all eight |

## 10. App chrome (3 files) — ✅ complete (icons fixed earlier 2026-08-30; login-bg/OG replaced with a real 1200×630 PNG, 242 KB)

Shared across customer / provider / admin apps (synced copies).

| # | Filename | Delivered | Status |
| ---: | --- | --- | --- |
| 1 | `login-bg.png` | actually a **JPEG** renamed `.png`; 1024×1024, 617 KB | ⛔ doubles as the Open Graph share image — re-export a real PNG (or JPEG named `.jpg` + dev updates two references) at **1200×630**, ≤ 250 KB |
| 2 | `icon-512.png` | 512×512, 81 KB | ✅ fixed 2026-08-30 (all 3 apps; webp twins added, manifests list webp + png fallback) |
| 3 | `icon-192.png` | 192×192, 15 KB | ✅ fixed 2026-08-30 |

## 11. Optional next video loops

After the P0 re-encodes land: `gardening`, `handyman`, `appliance-repair`
(`<slug>-loop.mp4` + `<slug>-loop-poster.webp`, same spec). Further categories
on request. New slugs also need adding to `LOOP_SLUGS` in
`apps/customer/lib/media-manifest.ts` (dev).

## 12. Chef on Demand art (added 2026-08-30) — 1 ⛔, 10 ⬜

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

## Production priorities

| Batch | What | Files |
| --- | --- | ---: |
| **P0** | Fix failing deliveries: 3 loop re-encodes + 3 posters, 4 before/after files (§5, §6) + chef hero re-export (§12 #1) | 11 |
| **P0b** | Chef occasion + cuisine photos (§12 #3–11) — unblocks the chef landing upgrade | 9 |
| **P1c** | Chef banner + 3 step illustrations (§12b #12, 15–17) | 4 |
| **P2b** | Chef video loop + poster (§12b #13–14) | 2 |
| **P1** | 7 subcategory temp-crop replacements (§3) | 7 |
| **P1b** | 2 hero collage replacements (§7) | 2 |
| **P2** | 8 avatars + 3 step illustrations (§8, §9) | 11 |
| **P3** | 14 category banners (§4) | 14 |
| **P4** | App chrome: login/OG image + 2 PWA icon masters (§10) | 3 |
| **P5** | Next 3 video loops (§11) | 6 |
| | **Total core ask** | **53** |

## Delivery checklist (verify before handing over)

- [ ] Every filename lowercase kebab-case, exactly as listed.
- [ ] No baked-in text, logos, prices, badges, CTAs, or watermarks
      (the uniform wordmark follows the existing card art until the standing
      branding decision says otherwise).
- [ ] File extension matches the actual format (no JPEGs named `.png`).
- [ ] Cards 800×600 ≤ 60 KB · banners 1680×720 ≤ 120 KB · subs 512×512 ·
      avatars 256×256 ≤ 15 KB · steps ≤ 40 KB.
- [ ] Videos exactly 1280×720, H.264, 10–20 s, ≤ 2 MB, seamless.
- [ ] Videos carry **no audio track** (`-an`) and are **web-optimised**
      (faststart).
- [ ] Loop posters are frame 0 of the final encode, ≤ 50 KB.
- [ ] Before/after pairs: one locked-off camera, identical light and props;
      only what the service changes differs.
- [ ] Run `pnpm sync:images` after adding or changing category/subcategory art.
- [ ] Check `/services/<slug>`, a subcategory page, and the home page on
      mobile and desktop; no subject, face, hand, or tool cropped.
