# Service images

Drop art into this folder, named exactly per the convention below, and the
app picks it up automatically. Anything missing falls back down the chain to
the striped placeholder, so art can be added incrementally with zero code.

After adding files, run `pnpm sync:images` to fan them out to the provider
and admin apps.

## Asset classes

One class per slot, Urban-Company style — never mix.

| Class | File convention | Spec | Used by |
|---|---|---|---|
| Icon | `<slug>.svg` | square illustration; true vectors only (photo-style art → webp) | small square tiles |
| Card | `<slug>-card.webp` | 4:3, 800×600, scene (worker-in-home photo style), subject in 8% safe margins, no text | service cards, home grid |
| Banner | `<slug>-banner.webp` | 21:9, 1680×720, wide environmental scene, left third clear for overlay text | category + subcategory heroes |
| Poster | `media/loops/<slug>-loop-poster.webp` | 16:9, 1280×720, first-frame-style still | video-loop slots (before any mp4 exists) |
| Video | `media/loops/<slug>-loop.mp4` | ≤2MB, 720p H.264, muted, 10–20s loop | video-loop slots |
| Before/after | `<slug>-before.webp` / `<slug>-after.webp` | identical framing, 4:3 | before/after slider (cleaning, gardening, painting) |
| Avatar | `people/avatar-01..08.webp` | 256px square, diverse faces, warm light | testimonials, reviews |
| How-it-works | `steps/step-1..3.webp` | square spot illustrations, brand palette | How-it-works sections |
| Subcategory photo | `subs/<sub-slug>.webp` | 512px square, filled photographic frame (the set moved off badge style 2026-08-22); see `subs/README.md` for the 48-slug list and current spec | "Browse by type" grids, subcategory heroes, sibling tiles, service cards |
| Hero collage | `home-cleaning-big.webp` (960×1200, 4:5) · `plumbing-solution.webp` (800×800, 1:1) | fixed filenames, the frames crop hard so match the ratio exactly | the two floating cards in the desktop home hero |

Format rules:

- Photo-style art = **webp** (pre-sized at authoring; plain `<img>`, no
  next/image for local authored assets). True vector spots = svg.
- The legacy `<slug>.svg` icons are raster-wrapped exports; re-export with
  `python scripts/export-webp.py` to keep the webp twin (ServiceImage prefers
  webp, falls back to svg).
- File names are kebab-case, no spaces, no uppercase.
- Keep files self-contained (they're served as plain `<img>` sources).

## Fallback chain

`<slug>-banner.webp → <slug>-card.webp → icon on tinted tile → striped
placeholder`. Icons: `<slug>.webp → <slug>.svg → stripes`.

## Current category slugs (from the live catalog)

| File prefix | Category |
|---|---|
| `cleaning` | Home cleaning |
| `plumbing` | Plumbing |
| `electrical` | Electrical |
| `gardening` | Gardening |
| `appliance-repair` | Appliance repair |
| `handyman` | Handyman |
| `carpentry` | Carpentry |
| `painting` | Painting & decor |
| `locksmith` | Locksmith |
| `pest-control` | Pest Control |
| `heating-gas` | Heating & Gas |
| `air-conditioning` | Air Conditioning |
| `roofing` | Roofing |
| `moving-services` | Moving Services |

Optional extra: `all-services.webp` for the "All Services" browse tile.

## Other folders

`public/media/loops/` — customer-app-only promo/service video loops and their
posters (`<name>.mp4` + `<name>-poster.webp`). Not synced to provider/admin.

## Wanted assets (backlog, 2026-08-22)

Documented classes with zero or partial coverage. Everything below is
plug-and-play: drop the file, add the slug to the matching manifest, run
`pnpm sync:images`.

| Class | Have | Want | Manifest to update |
|---|---|---|---|
| Banner `<slug>-banner.webp` | 0 of 14 | one per category (21:9, 1680×720) | `BANNER_SLUGS` in `packages/ui/src/service-media.ts` |
| Before/after | 3 categories, but only painting passes spec (cleaning/gardening redo is P0 in the checklist) | fix the 2 failing pairs first; more categories need a code change (`TRANSFORM_CATEGORIES` in `subcategory-client.tsx` only renders cleaning/gardening/painting) | `TRANSFORM_CATEGORIES` for new categories |
| Video loops | 3 (cleaning, electrical, plumbing) | high-traffic categories next | `hasLoop` manifest (`lib/media-manifest.ts`) |
| Avatars `people/avatar-01..08.webp` | 0 | 8 | none |
| How-it-works `steps/step-1..3.webp` | 0 | 3 | none |
| Subcategory photo upgrades | 48 of 48 render, but 7 are derived crops | real shots for: `bathroom-cleaning`, `ac-servicing`, `appliance-repair`, `appliance-installation`, `carpentry-doors`, `carpentry-flooring`, `lock-replacement` (and `appliance-*` pair currently shares one scene) | already in `SHIPPED_SUB_ART` — just overwrite the file |

Photo direction for all new art: worker-in-home scene, Urban Assist navy
uniform with logo, warm natural light, no text in image (matches the existing
card set). 512×512 for `subs/`, 800×600 4:3 for `-card`, 1680×720 for
`-banner`.
