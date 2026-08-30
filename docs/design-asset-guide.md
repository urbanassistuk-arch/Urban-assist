# Urban Assist — Design Asset Guide

A self-contained brief for producing visual assets for the Urban Assist
customer app. Pair this with `urban-assist-asset-checklist.md`, which lists
every file we need with exact names and sizes.

## 1. Brand direction

Urban Assist is a UK home-services marketplace: customers book a fixed-price
service; we assign a vetted professional. The brand is **premium, warm,
trustworthy, calm**. Customers are letting a stranger into their home, so
every image must feel safe, professional, and real.

Never: urgency devices, discount clutter, stock-photo gloss, text baked into
images, watermarks.

## 2. The photo language (applies to every photographic asset)

- **Scene:** one Urban Assist professional (occasionally two) working inside a
  real UK home. Terraced-house and flat interiors, daylight.
- **Uniform:** navy polo/tee with the Urban Assist logo. Work trousers,
  gloves where the trade calls for them.
- **Light:** warm natural light, soft shadows. No studio strobes, no HDR.
- **Framing:** subject clearly readable at small sizes; keep the subject
  inside an 8% safe margin from every edge.
- **Tone:** mid-task, competent, unposed. No camera-aware grinning.
- **No text in the image. No logos other than the uniform mark.**

Existing reference set: `apps/customer/public/images/services/*-card.webp` —
match this exactly (same uniform, same warmth).

## 3. Palette (for illustrated assets: icons, step art)

| Name | Hex | Use |
| --- | --- | --- |
| Marine | `#004E72` | primary illustration colour, uniforms |
| Ember deep | `#C84518` | accents, energy |
| Sage | `#6B8F6B` | greenery, calm secondary |
| Amber | `#D9A441` | warmth, highlights |

Illustrated assets follow the existing category badge style
(`images/services/<slug>.webp` — round, bold, flat shapes).

## 4. Asset classes and specs

| Class | Format | Size | Notes |
| --- | --- | --- | --- |
| Category card photo | webp q80 | 800×600 (4:3) | worker-in-home scene; used on catalog and home cards |
| Category banner | webp q80 | 1680×720 (21:9) | wide environmental scene; **left third kept visually quiet** for overlay text |
| Subcategory photo | webp q80 | 512×512 (1:1) | fills the frame edge-to-edge (`object-cover`); renders 24–128 px, one clear subject near centre |
| Reviewer avatar | webp, ≤15 KB | 256×256 | believable UK-diverse faces, warm light, plain background |
| How-it-works step art | webp | square, ~640×640 | flat spot illustration in the palette above, transparent background |
| Video loop | mp4 H.264, ≤2 MB | **exactly 1280×720**, 10–20 s seamless loop | **no audio track** (`-an` — it always plays muted) and **web-optimised/faststart** on; poster webp 1280×720 ≤ 50 KB exported from **frame 0 of the final encode** |
| Before/after pair | webp q80, ≤ 60 KB each | 800×600 (4:3) | one scene, one **locked-off camera**, both frames: same position/lens/light/furniture. Only what the service changes may differ (dirt, clutter, overgrowth) — nothing added, replaced or grown. Reference: the painting pair |
| Hero collage art | webp q80 | `home-cleaning-big` 960×1200 (4:5) · `plumbing-solution` 800×800 (1:1) | the two floating cards in the desktop home hero; frames crop hard, so match the ratio exactly |
| Photo-infographic banner | webp q80, ≤ 120 KB | 1680×720 (21:9) | photograph + **flat illustrated overlay motifs from the step-art family composed into the image** (dotted journey lines, icon nodes, arrows — brand palette). The photo carries warmth, the illustration carries the explanation. **Zero baked-in text**; keep the specified text zone visually quiet. Only visualise real processes — nothing invented |
| Empty-state / error illustration | webp, ≤ 40 KB | 640×640, transparent | same flat spot-illustration family as step art; one clear focal object; calm, never alarming |
| Promo tile art | webp q80, ≤ 60 KB | 800×600 (4:3) | dedicated scene per promotional offer, same worker-in-home photo language as cards |

## 5. File naming and delivery

- Filenames are exact and case-sensitive, kebab-case: see the checklist.
- Deliver webp (or lossless masters + webp exports). No spaces, no uppercase.
- Drop-in locations (for the dev who installs them):
  - Category art: `apps/customer/public/images/services/`
  - Subcategory art: `apps/customer/public/images/services/subs/`
  - Avatars: `apps/customer/public/images/people/`
  - Step art: `apps/customer/public/images/steps/`
  - Loops + posters: `apps/customer/public/media/loops/`
- The app tolerates missing files (renders a fallback), so assets can be
  delivered in any order and in batches.

## 6. Sign-off criteria

An asset is accepted when:

1. It matches the photo language / palette above.
2. It reads clearly at its smallest rendered size (subcategory art at 24 px,
   avatars at 32 px).
3. No embedded text, no borders, no drop shadows baked in.
4. File size within spec (webp q~80; avatars ≤15 KB; loops ≤2 MB).
