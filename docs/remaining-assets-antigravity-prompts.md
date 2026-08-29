# Urban Assist — Remaining Asset Generation (Antigravity Master Prompts)

Companion to `urban-assist-asset-checklist.md` (what + status) and
`design-asset-guide.md` (art direction). Chef assets are DONE and are the one
deliberate non-UK (Kolkata) set — everything below is UK.

Run the batches IN ORDER (highest visual impact first). Each batch is one
copy-paste prompt for Antigravity. Attach the logo reference
`apps/customer/public/icon-512.png` to every photographic batch (uniform mark).

## Shared photo style block (prepend to every photo prompt)

> Photorealistic editorial photography inside a real UK home (terraced house
> or flat interior), warm natural daylight, soft shadows, no HDR, no studio
> gloss. One Urban Assist professional mid-task, competent and unposed, never
> looking at camera, wearing a navy polo with the attached logo as a small
> chest mark. Subject inside an 8% safe margin. No text, no watermarks, no
> borders, no other logos. Match the warmth of the existing
> apps/customer/public/images/services/*-card.webp set.

## Shared conversion rule (paste at the end of every batch)

> After generating, save the raw PNGs to C:\workspace\urban-assist\chef-raw\
> (same folder as before, exact target filenames), then convert each with
> sharp to the exact size and byte budget listed, lowering webp quality from
> 82 in steps of 6 until under budget (write the encoded buffer directly, do
> not re-encode), save to the exact destination path listed, and finally
> print for every file: dimensions, KB, and (for transparent assets) hasAlpha.
> Fix any failure before finishing. Do not run git commands.

---

## Batch 1 — 7 subcategory photo replacements (temp crops today)

Square 1:1, generate 1024×1024. Convert: **512×512 webp, target ≤ 20 KB**
(these render as small as 24 px — one clear subject near centre, fills the
frame edge-to-edge). Destination: `apps/customer/public/images/services/subs/`

| File | Scene |
|---|---|
| `bathroom-cleaning.webp` | pro cleaning a UK bathroom: tiles, shower screen, basin |
| `appliance-repair.webp` | pro repairing a washing machine, tools out, drum visible |
| `appliance-installation.webp` | pro plumbing-in / levelling a NEW appliance (boxed packaging nearby so it reads different from repair) |
| `ac-servicing.webp` | pro servicing a wall-mounted AC unit: filter out, gauge in hand |
| `carpentry-doors.webp` | pro planing / fitting an internal white panel door |
| `carpentry-flooring.webp` | pro laying wood/laminate flooring, kneeling, spacers visible |
| `lock-replacement.webp` | pro replacing a euro-cylinder lock in a uPVC door (NOT a lockout scene) |

After this batch also run: `pnpm sync:images` in C:\workspace\urban-assist.

## Batch 2 — before/after pairs (cleaning + gardening)

THE HARD RULE: one scene, one locked-off camera. Generate the AFTER first,
then use image EDITING on that exact image to add only what the service
removes. Nothing else may change: same camera, lens, light, furniture,
plants. Reference for the standard: the existing painting pair.

Generate 4:3 at 1200×896. Convert: **800×600 webp ≤ 60 KB** each.
Destination: `apps/customer/public/images/services/`

1. `cleaning-after.webp` — a clean, tidy UK living room (sofa, rug, coffee
   table), warm daylight, no people.
2. `cleaning-before.webp` — EDIT of #1: add scattered clutter, dust, stains,
   full bin. Same sofa, same rug, same everything else.
3. `gardening-after.webp` — a small tidy UK back garden: mown lawn, trimmed
   hedge, neat border, no people.
4. `gardening-before.webp` — EDIT of #3: lawn overgrown, hedge shaggy, weeds
   in the border. Same fence, same shed, same camera.

(The existing `cleaning-before.webp` only failed on file size, but regenerate
the pair together so the frames genuinely match.)

## Batch 3 — desktop hero collage art (2 files)

Photo style block applies. Destination: `apps/customer/public/images/services/`
Frames crop hard — match ratios exactly.

1. `home-cleaning-big.webp` — PORTRAIT 4:5, generate 1024×1280, convert to
   **960×1200 webp ≤ 60 KB**. Scene: pro deep-cleaning a bright UK kitchen,
   vertical composition.
2. `plumbing-solution.webp` — SQUARE, generate 1024×1024, convert to
   **800×800 webp ≤ 60 KB**. Scene: pro fixing a chrome basin tap, tool bag
   open, tight square composition.

## Batch 4 — 3 how-it-works step illustrations (generic app, not chef)

Same flat style family as the shipped chef steps: flat vector spot
illustration, palette ONLY Marine #004E72, Ember deep #C84518, Sage #6B8F6B,
Amber #D9A441, white accents; rounded shapes, no gradients, no outlines, no
text, **TRANSPARENT background PNG**. Square 1024×1024. Convert: **640×640
webp ≤ 40 KB, alpha preserved (verify hasAlpha true)**.
Destination: `apps/customer/public/images/steps/`

1. `step-1.webp` — choosing a service: hand + phone with a category grid.
2. `step-2.webp` — picking a time: calendar page with a clock.
3. `step-3.webp` — matched professional: figure with a toolbox and a checkmark.

## Batch 5 — 8 reviewer avatars

Believable UK-diverse faces (mixed ages, ethnicities, genders), warm light,
plain neutral background, head-and-shoulders, friendly but not grinning at
camera, AI-generated (no real-person likeness). No uniform, these are
customers. Generate 512×512. Convert: **256×256 webp ≤ 15 KB** each.
Destination: `apps/customer/public/images/people/`

Files: `avatar-01.webp` … `avatar-08.webp` (each a different person).

## Batch 6 — login / Open Graph share image (1 file)

Photo style block applies. Scene: warm wide shot of a UK pro arriving at a
front door / working in a bright hallway, composition readable as a link
preview thumbnail. Generate 16:9-ish. Convert to **PNG 1200×630 ≤ 250 KB**
(this one stays PNG, it is the OG image) and save to
`apps/customer/public/login-bg.png` — tell the dev afterwards, the same file
is referenced twice and provider/admin carry synced copies.

## Batch 7 — 14 category banners (generate LAST)

No page renders these yet (dev must wire BANNER_SLUGS + a slot first), so do
this batch only after 1-6. Wide 21:9, generate 1680×720 directly if the tool
allows (else 16:9 1376×768 and the converter centre-crops). Convert:
**1680×720 webp ≤ 120 KB**. Destination: `apps/customer/public/images/services/`
Composition rule for every banner: **left third visually quiet** (plain wall,
soft shadow, out-of-focus area) — overlay text sits there. Single wide
environmental scene, mid-work or finished result, UK interiors/exteriors.

| File | Scene (right two-thirds) |
|---|---|
| `cleaning-banner.webp` | pro vacuuming a bright UK lounge |
| `plumbing-banner.webp` | pro under a kitchen sink, pipework visible |
| `electrical-banner.webp` | pro at an open consumer unit, tester in hand |
| `gardening-banner.webp` | pro edging a lawn, terraced-house garden |
| `appliance-repair-banner.webp` | pro with a pulled-out washing machine |
| `handyman-banner.webp` | pro assembling flat-pack in a living room |
| `carpentry-banner.webp` | pro fitting a shelf/door, wood shavings |
| `painting-banner.webp` | pro cutting-in a wall edge, dust sheets down |
| `locksmith-banner.webp` | pro at a front-door lock, UK street door |
| `pest-control-banner.webp` | pro inspecting skirting with a torch |
| `heating-gas-banner.webp` | pro servicing a wall-mounted combi boiler |
| `air-conditioning-banner.webp` | pro on a step-ladder at a wall AC unit |
| `roofing-banner.webp` | pro on a UK pitched roof, slate/tile |
| `moving-services-banner.webp` | two pros carrying a sofa to a van |

After this batch also run: `pnpm sync:images`.

---

## NOT covered here (different pipeline, not image generation)

- Video loop re-encodes (§5) + chef loop (§12b): ffmpeg work / video model,
  recipe in `apps/customer/public/media/loops/README.md`.
- Chef content (real chefs, reviews, phone): founder-supplied only, never
  generated (Honest-V1).

After each batch lands, tell Claude Code "check batch N" — verification
against budgets, sync fanout, code wiring (banners), and the commit are dev
steps, not designer steps.
