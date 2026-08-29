# Chef on Demand — AI Image Generation Prompt Pack

Companion to `urban-assist-asset-checklist.md` §12/§12b (specs + filenames) and
the chef upgrade plan §4b (placement map). Written for Google Antigravity
(Nano Banana / Gemini image gen); works in any image model that accepts a
reference image.

## Branding rule (read first)

The Urban Assist logo appears **inside the scene, on the chef's apron or
uniform chest** — exactly like the wordmark on the workers' shirts in the
existing category card art. **Never** as a corner watermark or overlay: those
break under crops and read as stock.

**Attach the real logo as a reference image in every generation:**
`apps/customer/public/icon-512.png`. Then include the logo line from the
prompts below. If the model mangles the mark, generate the scene with a plain
dark apron instead and have the designer composite the logo in post — a wrong
logo is worse than no logo.

## Global style block (prepend to every photo prompt)

> Photorealistic editorial photography, warm domestic kitchen light with deep
> teal-ink shadows and subtle warm orange accents, shallow depth of field,
> natural skin tones, Indian home setting (Kolkata upper-middle-class flat),
> no text anywhere in the image, no captions, no watermarks, no brand names
> except the provided logo patch, nobody looking at camera.

**Logo line:** "The chef wears a charcoal apron with the attached logo as a
small embroidered patch on the chest, subtle and realistic."

**Negative:** text, watermark, extra fingers, distorted faces, restaurant
signage, price tags, neon, cartoonish color.

## 1. Hero / card — `chef-on-demand-card.webp` (generate at 4:3, ship 800×600 ≤60KB)

> [style block] A professional Indian chef in whites and charcoal apron
> plating an elegant dish on a dark counter in a modern home kitchen, copper
> pans in soft-focus background, steam rising, focused expression. [logo line]

## 2. Desktop banner — `chef-on-demand-banner.webp` (generate at 21:9, ship 1680×720 ≤120KB)

> [style block] Ultra-wide cinematic frame: a home dinner party mid-service —
> on the RIGHT two-thirds, a chef garnishing plates at a kitchen island while
> a warmly lit family table waits in the background; the LEFT third of the
> frame is a clean, dark, out-of-focus wall area with no detail (text will be
> overlaid there). [logo line]

## 3. Occasion photos (each 4:3, ship 800×600 ≤60KB, folder `images/services/chef/`)

- `occasion-dinner-party.webp`:
  > [style block] Overhead-angle of a styled home dining table set for eight,
  > multi-course Indian dinner being placed by a chef's hands, candles and
  > brass accents, lively but elegant.
- `occasion-birthday.webp`:
  > [style block] Festive home spread for a birthday dinner — colourful party
  > dishes, kids' favourites and a small cake as one element among many (no
  > writing on the cake), fairy lights bokeh, chef arranging the buffet. [logo line]
- `occasion-anniversary.webp`:
  > [style block] Intimate candlelit table for two on a Kolkata apartment
  > balcony at dusk, plated fine-dining course, wine glasses, chef discreetly
  > serving in the background. [logo line]
- `occasion-feast.webp`:
  > [style block] Large joint-family feast — a long table crowded with serving
  > bowls of Bengali dishes, multiple generations seated, chef and one helper
  > bringing final platters. [logo line]

## 4. Cuisine photos (each 4:3, ship 800×600 ≤60KB, same folder)

Food-forward, no people needed, so no logo line — pure dish photography:

- `cuisine-bengali.webp`:
  > [style block] Hero food shot: bhetki paturi in banana leaf, kosha mangsho
  > in a brass kadai, luchi stack and mishti doi in clay pots on a dark slate
  > surface, traditional Bengali presentation.
- `cuisine-mughlai.webp`:
  > [style block] Mutton biryani in a handi with saffron strands, shami kebabs
  > and chicken chaap on copperware, phirni in earthen bowls, dramatic warm
  > light.
- `cuisine-north-indian.webp`:
  > [style block] Butter naan, dal makhani in a copper pot, paneer tikka on a
  > sizzler, murgh makhani, gulab jamun — restaurant-style plating on dark
  > wood.
- `cuisine-continental.webp`:
  > [style block] Plated herb-grilled fish with sautéed vegetables, roast
  > pumpkin soup, chocolate mousse in glass — fine-dining minimal plating,
  > white ceramics on dark table.
- `cuisine-chinese.webp`:
  > [style block] Kolkata-Chinese spread: golden fried prawns, chilli chicken
  > glossy in sauce, hakka noodles in a wok, darsaan with ice cream —
  > vibrant, steam, dark background.

## 5. Step illustrations (each 1:1, ship 640×640 ≤40KB, transparent bg, folder `images/steps/`)

Different style block — flat illustration, NOT photo:

> Flat vector spot illustration, minimal, brand palette: deep ink navy-teal
> #092634, warm ember orange #FF6E42, off-white; rounded geometric shapes,
> no gradients, no outlines, no text, transparent background, consistent
> style across all three.

- `chef-step-1.webp`: > …a hand holding a phone showing a simple form with chips and a calendar.
- `chef-step-2.webp`: > …two speech bubbles over a phone handset, one bubble holding a fork-and-knife symbol, the other a checkmark.
- `chef-step-3.webp`: > …a chef figure with hat at a home stove, steam curling from a pan, small heart in the steam.

## 6. Video loop — `media/loops/chef-on-demand-loop.mp4` (Veo / any text-to-video, ship 1280×720 ≤2MB muted)

> Close-up cinematic b-roll, 16:9: a chef's hands tossing vegetables in a
> flaming wok, then plating and garnishing a dish with micro-herbs, warm
> kitchen light, teal-dark background, slow motion, seamless loopable motion,
> no faces, no text.

Then encode with the recipe in `media/loops/README.md` (scale to 1280×720,
strip audio, faststart) and export the poster from frame 0.

## 7. After generating — hand-off

Drop the RAW outputs (any size, png/jpg, named per target file) into
`chef-raw/` at the repo root and tell Claude Code — conversion to exact
dimensions/webp budgets, placement into all three apps (`pnpm sync:images`),
and the manifest/code wiring (BANNER_SLUGS, LOOP_SLUGS, step-rail swap) are
dev tasks, not designer tasks. Do not hand-resize.

Checklist before hand-off: correct aspect per asset · no text anywhere ·
logo only as apron patch and only where the prompt says · dishes match the
named cuisine (Bengali dishes must read Bengali, not generic curry).
