# Chef on Demand — Antigravity image prompt pack

**Date:** 2026-09-14 (rev 2) · **Surface:** `/services/chef-on-demand`

Save every file at the **exact path and filename** given. Do not run any git
command: drop the files in, tell the dev, the dev commits.

## What is left to generate — four menu photographs

The hero, safety and showcase images and four of the eight menu cards are done
and live (see "Already shipped" at the end). **Only these four are missing**, all
into `apps/customer/public/images/chef/`:

| File | Menu card |
| --- | --- |
| `modern-british.webp` | Modern British Dining — currently borrowing the Continental photo as a stand-in |
| `mediterranean.webp` | Mediterranean Sharing Feast — placeholder |
| `french.webp` | French-Inspired Dinner Party — placeholder |
| `vegetarian.webp` | Vegetarian Seasonal Table — placeholder |

**Ratio 4:3, 1200 × 900**, except `modern-british.webp`, which runs as the
featured card on desktop: **1600 × 1200**. WebP, under ~200 KB.

---

## Why the menu set changed

The previous eight cards leaned on four South Asian menus and read as
cuisine-narrow for a London & South East audience. The set is now eight
**hosting styles**: Modern British, Italian, Mediterranean, French-inspired,
Pan-Asian, live grill, vegetarian seasonal, and one broad South Asian
celebration card. The photographs must carry that breadth — each should look
like a different evening in a different British home, not eight plates on the
same table.

---

## The single most important instruction

**These must look like photographs taken in British homes.** Not "luxury",
not "global premium", not a hotel. A private chef cooking in someone's actual
kitchen in Clapham, Guildford or St Albans.

If a picture could be a US suburb, a hotel banquet suite, or a stock-library
"happy family dinner", it is wrong — regenerate it.

### UK cues that make a frame read as British

- **Kitchens:** integrated appliances, a Belfast or undermount sink, a kettle
  on the worktop, a range cooker or a standard 60cm oven — not a giant
  double-door American fridge, not a kitchen island the size of a car.
- **Rooms:** sash or uPVC windows, radiators under the sill, picture rails,
  original floorboards or engineered oak, a bay window in a Victorian
  terrace, moderate ceiling height.
- **Table:** British dinner-party styling — mismatched good glassware, linen
  napkins, a candle or two, serving dishes down the middle. Not a banquet
  set-up, not an American holiday table.
- **Scale:** premium but lived-in. A family home worth £800k in the South
  East, not a mansion and not a show home.
- **Light:** grey-blue British daylight, or warm lamp and candlelight in the
  evening. Overcast is fine and often more honest than golden hour.

### Craft direction for every image

Editorial hospitality photography. Full-frame camera, 35mm or 50mm prime,
shallow but not extreme depth of field, natural lens character. Realistic
food textures — steam, char, sauce that pools and catches light. Cinematic but
believable: a real evening, photographed well, not an advert.

### The menu-card constraint

All eight cards render the **title, a one-line pitch and a gold link over the
lower third**, on a dark gradient. **Keep the bottom third of every frame
visually quiet** — a plain tablecloth, a dark surface, shadow — so the type
stays legible. Food is the subject; people are optional and never the focus.

### Avoid in every image

No text, letters, numbers, logos, watermarks or signage. No distorted hands,
extra fingers, or fused cutlery. No plastic-looking food, no cartoon
saturation, no HDR crunch. No gold-palace clichés, no marble-and-gold "luxury"
set dressing. No crowds. No direct-to-camera smiling. No chef's whites with a
toque — a real private chef wears a dark apron over a plain shirt. No visible
brand names on appliances or packaging.

---

## The four briefs

### `modern-british.webp` — Modern British Dining · 1600 × 1200 (featured)

> A modern British main course being set down on a dining table in a
> Victorian terrace: roast rump of lamb sliced pink over spring greens and a
> glossy jus, a small dish of cured trout with cucumber and dill to one side.
> Plain white plates, a linen runner on a dark wood table, one candle, a glass
> of red. Evening; warm lamplight from a sideboard, the sash window behind gone
> blue. Shot at 50mm, slightly above the plate, subject just off-centre. Mood:
> seasonal, assured, unshowy — cooking that trusts its ingredients. The lower
> third is the bare table in shadow.

### `mediterranean.webp` — Mediterranean Sharing Feast · 1200 × 900

> A sharing feast laid down the middle of a long kitchen table in a South East
> family home: a whole roast sea bass on a board with salsa verde, charred
> halloumi drizzled with honey and thyme, a bowl of roasted peppers, torn bread.
> Hands reaching in from the edges of frame, no faces. Late-summer daylight
> through bifold doors onto a small garden, a slightly overcast British sky.
> Shot at 35mm from a standing angle across the table. Mood: generous, loud,
> everybody talking at once. Near edge of the table clear and in shadow.

### `french.webp` — French-Inspired Dinner Party · 1200 × 900

> A plated course at a candlelit dinner party in a London flat: duck breast
> fanned over potato fondant with a cherry jus, on a plain white plate, one
> more plate soft in the background. Heavy linen, silver cutlery mid-meal, a
> half-full glass of Burgundy, two candles low. Warm, low, intimate light —
> almost all candle. Shot at 50mm, three-quarter view, shallow depth of field.
> Mood: courses, patience, a chef who has done this before. Foreground table
> falls into darkness.

### `vegetarian.webp` — Vegetarian Seasonal Table · 1200 × 900

> A vegetarian spread on a pale oak table by a kitchen window: a wild mushroom
> and truffle risotto in a wide bowl, a plate of roasted beetroot with goat's
> curd and hazelnuts, a poached pear with brown-butter crumb waiting at the
> edge. A small jug of herbs, a linen napkin, grey British daylight from the
> left. Shot at 50mm, slightly overhead, close enough that the risotto's
> texture reads. Mood: seasonal abundance, not absence — nothing about this
> looks like a substitute. Lower third: bare pale wood, softly lit.

---

## Already shipped — do not regenerate

| Use | Path in repo |
| --- | --- |
| Hero | `images/chef/hero.webp` |
| Safety / vetting | `images/chef/safety.webp` |
| Chefs showcase | `images/chef/showcase.webp` |
| Italian Table | `images/chef/italian.webp` |
| Pan-Asian Small Plates | `images/chef/pan-asian.webp` |
| Live Grill & Summer Hosting | `images/chef/live-grill.webp` |
| South Asian Celebration Menu | `images/services/chef/cuisine-north-indian.webp` |
| Modern British (temporary stand-in) | `images/services/chef/cuisine-continental.webp` |

Retired from this page and no longer referenced by it — leave the files in
place, other surfaces may still use them: `cuisine-bengali.webp`,
`cuisine-mughlai.webp`, `cuisine-chinese.webp`.

---

## Accept only if

- exact path and filename, lowercase, `.webp`
- 4:3, 1200 × 900 — or 1600 × 1200 for `modern-british.webp`
- under ~200 KB after encoding
- **the bottom third is quiet enough for white text**
- no text, logos, watermarks or signage anywhere in frame
- hands, cutlery and food are anatomically and physically correct
- it could plausibly be a British home — apply the UK cue list and be honest
- all eight menu cards read as one commission: same lens language, same
  warmth, same restraint

> **Final check:** put all eight menu images side by side. If one looks like it
> came from a different shoot — brighter, glossier, more "advert" — it is the
> one to redo.
