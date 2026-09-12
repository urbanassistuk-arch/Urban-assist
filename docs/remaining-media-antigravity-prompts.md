# Urban Assist — Remaining media: Antigravity prompt pack

**Date:** 2026-09-11, amended 2026-09-12 · **Status: N1–N4 spent, Batch V void,
Batch N5 OPEN** — 3 empty-state illustrations still to generate.

> **Read this first (2026-09-12).**
> - **N1, N2, N3, N4 are DONE.** All 24 files were delivered and probed against
>   spec on 2026-09-12: **24 pass, 0 fail** — dimensions exact, every size budget
>   met, alpha present on N2/N4, no two files byte-identical. Do not re-run them.
> - **Batch V is VOID.** Video was removed from the product entirely.
> - **Batch N5, at the bottom of this file, is the one OPEN batch** — 3
>   empty-state illustrations that N2 missed, found by auditing every
>   `<EmptyState>` in the app against the art on disk.
> - The N1–N4 prompts are kept as the record of what was asked for, and as the
>   starting point if a file ever needs regenerating.

**Rules for whoever runs this**

- Save every file at the **exact path and exact filename** given. The app gates requests
  through build-time manifests: a file at the wrong name is never fetched and will look
  like nothing happened.
- All paths below are relative to `apps/customer/public/`.
- Do **not** run any git command. Drop the files, tell the dev, the dev commits.
- Do **not** generate anything for `images/chefs/` — see "Explicitly excluded" at the end.

---

## What was asked for, and what happened

| Batch | What | Count | Destination | Outcome |
| --- | --- | --- | --- | --- |
| **V** | Category video loops + posters | 4 mp4 | `media/loops/` | ❌ **void** — video cancelled |
| **N1** | Photo-infographic banners | 4 webp | `images/infographics/` | ✅ 4/4, 1680×720, 53–112 KB |
| **N2** | Empty-state illustrations | 6 webp | `images/empty/` | ✅ 6/6, 640×640, 22–36 KB, alpha ✓ |
| **N3** | Promo tile art | 3 webp | `images/promos/` | ✅ 3/3, 800×600, 28–59 KB |
| **N4** | Why-us icon retina re-export | 4 webp | `images/why-us/` | ✅ 4/4, 416×416, 8.5–12.5 KB, alpha ✓ |
| | **Images total** | **17 files** | | **✅ all delivered and verified** |

The three new folders were created and populated. The 7 posters generated for
Batch V before it was cancelled were deleted along with `media/loops/` itself.

---

## House style (applies to every image)

Real UK homes, not showrooms. Natural daylight, slightly warm. Lived-in but tidy —
a kettle on the counter, a coat on a hook. Mid-range British interiors: uPVC windows,
radiators under sills, carpet on stairs. Genuine working posture, never a model posing
with a tool.

**Two palettes — do not mix them up.**

*Illustrated assets* (Batch N2 empty states, Batch N4 why-us, and the overlay
motifs in Batch N1) use the **guide §3 illustration palette**, because they have
to match the step art already shipped in `images/steps/`:

| Name | Hex | Use |
| --- | --- | --- |
| Marine | `#004E72` | primary illustration colour, uniforms |
| Ember deep | `#C84518` | accents, energy |
| Sage | `#6B8F6B` | greenery, calm secondary |
| Amber | `#D9A441` | warmth, highlights |

*Photographic assets* only need to sit next to the UI without clashing — that UI
is Ink `#092634`, Ember `#FF6E42`, on ember tints `#FFF3EF` / `#FFE3D9`. Those
are interface tokens, not paint: do not colour an illustration with them.

**Hard bans**

- No text, no numbers, no captions baked into any image. Ever. The **only** permitted
  mark anywhere is the Urban Assist logo on the uniform itself — see the uniform note
  below. No other logo, on a tool, a van, a packet or a wall.
- No fabricated trust signals: no badges, no star graphics, no "DBS checked" stamps,
  no fake certificates, no invented statistics.
- No stock-photo grins at camera. No teeth-out handshake shots.
- No US fixtures (no double-hung sashes, no US outlets, no drywall corner bead).

**Uniform — settled, use the mark.** `design-asset-guide.md` §2 reads: "Uniform:
navy polo/tee with the Urban Assist logo… **No text in the image. No logos other
than the uniform mark.**" The uniform mark is an explicit carve-out from the
no-text rule, not a contradiction of it, and the shipped `cleaning-card.webp` /
`gardening-card.webp` already follow it. So: **navy Urban Assist polo, work
trousers, gloves where the trade calls for them.** The ban still covers
everything else — no captions, no price tags, no third-party brands on tools
or vans.

---

# ~~BATCH V — Video loops~~ — ❌ VOID

**Cancelled 2026-09-12 by owner decision: the product shows images, not video.**

Do not generate any mp4. The whole video path is gone from the code — `VideoLoop`,
the `LOOP_SLUGS` gate, and the last `.mp4` were all deleted. The original Batch V
briefs have been removed from this file so nobody runs them by accident.

The 7 loop posters generated before the cancellation were deleted together with
the `media/loops/` folder. The hero slots they were meant for now show the
category banner / card art that was always underneath — see checklist §5.

---

# BATCH N1 — Photo-infographic banners (`images/infographics/`)

**Create the folder.** 4 files.

**Spec, all four:** `1680×720` webp, **≤ 120 KB**, no alpha.

A photo-infographic is a **real photograph** with a small, restrained illustrated
overlay on one side — dotted connector lines and 2–3 simple line-icon nodes in **Ember
deep `#C84518`** (illustration palette, same as the step art) over a soft ink-tinted
scrim. The overlay must be *legible as diagram*, not
decoration, and the photo must still read as a photo. **No words, no numbers.** The
empty third named below is where the app will place real copy — keep it visually calm
there (plain wall, sky, worktop), not busy.

| # | Exact path | Photo | Overlay | Copy-safe side |
| --- | --- | --- | --- | --- |
| 1 | `images/infographics/vetting-journey.webp` | A pro at a UK front door, daylight, being let in | 3 dotted-line nodes: ID card → document with a tick → shield with a checkmark | **left third** |
| 2 | `images/infographics/fixed-price.webp` | A customer and a pro side by side reviewing a tablet at a kitchen table | price-tag icon → equals sign → receipt icon, connected by a dotted line | **left third** |
| 3 | `images/infographics/become-provider.webp` | A pro loading tools into a plain navy van, early morning light | a gentle upward dotted arc with a calendar node and a coin node on it | **right third** |
| 4 | `images/infographics/referral-reward.webp` | Two neighbours talking over a low garden fence, sunny | a gift icon in the middle with two-way dotted arrows out to each side | **left third** |

Overlay discipline: line weight consistent across all four, icons the same size, nodes
on a straight or gently curved path. If the overlay ever reads as clip-art pasted on a
stock photo, it has failed.

---

# BATCH N2 — Empty-state illustrations (`images/empty/`)

**Create the folder.** 6 files.

**Spec, all six:** `640×640` webp, **transparent background (alpha required — verify it,
a white square will look broken on a tinted card)**, **≤ 40 KB**.

**Style:** flat line illustration, no photography — the same family as the step art
already in `images/steps/`, which these will sit beside. Two colours only: **Marine
`#004E72`** for the line and **Ember deep `#C84518`** for a single small accent per
illustration. Consistent stroke
weight across all six. Rounded caps. Generous white space inside the 640 box — the
subject occupies roughly the middle 70%. Calm and friendly; an empty state is not an
error, and even the error and 404 ones must not feel alarming. No faces. No text.

| # | Exact path | Where it shows | Subject |
| --- | --- | --- | --- |
| 1 | `images/empty/no-bookings.webp` | Bookings list, first visit | An open wall calendar with blank squares; one small Ember-deep star in a corner |
| 2 | `images/empty/no-saved.webp` | Saved pros, none yet | An outline heart resting against a closed toolbox; Ember-deep on the heart |
| 3 | `images/empty/no-messages.webp` | Messages, no conversations | Two empty overlapping chat bubbles; the smaller one Ember-deep |
| 4 | `images/empty/no-notifications.webp` | Notification centre, all clear | A bell at rest, tilted slightly, no motion lines; Ember-deep clapper |
| 5 | `images/empty/error.webp` | Error boundary | An unplugged cable, the two ends near each other, lying calmly — **not** a warning triangle, **not** a broken robot; Ember-deep on one connector |
| 6 | `images/empty/not-found.webp` | 404 page | A magnifying glass held over a simple floor-plan outline; Ember-deep on the lens rim |

---

# BATCH N3 — Promo tile art (`images/promos/`)

**Create the folder.** 3 files.

**Spec, all three:** `800×600` webp, **≤ 60 KB**, no alpha. Photography, house style above.

These sit under a headline the app renders in HTML. **Leave the top-left quadrant calm**
(wall, sky, plain floor) so overlaid text stays readable, and remember: no words in the image.

| # | Exact path | Headline it sits under (do NOT draw this) | Scene |
| --- | --- | --- | --- |
| 1 | `images/promos/end-of-tenancy.webp` | "End-of-tenancy essentials" | An empty, bright UK flat — bare walls, stacked flat-pack boxes by the door, a pro steam-cleaning the carpet mid-stroke. Late-morning light, no curtains up yet. |
| 2 | `images/promos/emergency-plumbing.webp` | "Emergency plumbing" | A plumber kneeling at an open kitchen sink cabinet at night, torch propped throwing light into the cabinet, kitchen dark behind. Urgency without alarm — no flood, no panic, no spraying water. |
| 3 | `images/promos/seasonal-garden.webp` | "Summer garden tidy" | A sunlit UK back garden mid-mow — half the lawn striped, half not. A clippings bag and a hedge trimmer resting on the patio. Fence panels, a shed corner. |

---

# BATCH N4 — Why-us icon retina re-export (`images/why-us/`)

Folder exists. 4 files, **overwrite in place**.

Confirmed on disk today: all four are `208×208` with alpha, 6–8 KB. They render at 208 CSS
px, so on a 2× screen they are soft. Re-export at 2×.

**Spec, all four:** `416×416` webp, **transparent (alpha required)**, **≤ 15 KB**.

**This is a re-export, not a redesign.** Same subject, same composition, same colours,
same stroke ratio as the existing 208×208 files — just drawn at 416. Open the current
file side by side and match it. If the vector source still exists, re-export from that;
generating a fresh one that merely resembles the old will break the visual set.

| # | Exact path | Current |
| --- | --- | --- |
| 1 | `images/why-us/vetted.webp` | 208×208, alpha, 6 KB |
| 2 | `images/why-us/fixed-price.webp` | 208×208, alpha, 8 KB |
| 3 | `images/why-us/support.webp` | 208×208, alpha, 8 KB |
| 4 | `images/why-us/free-changes.webp` | 208×208, alpha, 8 KB |

---

## Explicitly excluded — do not generate

**`images/chefs/` — real chef portraits.** The folder does not exist and must stay that
way until the founder supplies real photographs of real chefs. Generating stand-ins would
attach invented faces to named people on a live marketplace. This is a founder/legal
blocker, not a capacity one. Leave it alone.

---

## Developer follow-ups — both now DONE (2026-09-12)

1. ~~`LOOP_SLUGS` needs the new slugs~~ — moot. The loop gate and the whole video
   path were deleted; `media-manifest.ts` now exports only `hasStepArt`.
2. ~~Dead export `hasBanner` / `BANNER_SLUGS` in `apps/customer/lib/media-manifest.ts`~~
   — deleted in the same pass. Banners were never broken: `packages/ui/src/service-media.ts`
   holds the real `BANNER_SLUGS` with all 15 category slugs, consumed by `service-image.tsx`
   via `hasServiceBanner`. The empty duplicate was leftover scaffolding and is gone, so
   nobody else will conclude the banners are unwired.

# BATCH N5 — Three missing empty states (`images/empty/`) — ⬜ OPEN

**Found 2026-09-12 by auditing every `<EmptyState>` in the customer app against
the art in `images/empty/`.** Batch N2 shipped 6 illustrations, but the app has
9 distinct empty states. Three of them have no art at all:

| App state | Where it fires | Art |
| --- | --- | --- |
| "Your cart is empty" | `app/(dashboard)/cart/page.tsx:76` | ❌ none |
| "No reviews yet" | `app/(dashboard)/reviews/reviews-client.tsx:126` | ❌ none |
| "No services match those filters" | `components/services/browse-client.tsx:236` | ❌ none |
| "No matching conversations" | `messages-client.tsx:245` and `:393` | ❌ none — shares the file above |

**Spec — identical to Batch N2, since these sit in the same set:**
`640×640` webp, **transparent background (alpha required)**, **≤ 40 KB**.

Flat line illustration, no photography, same family as the step art in
`images/steps/`. Two colours only: **Marine `#004E72`** for the line and
**Ember deep `#C84518`** for one small accent. Match the stroke weight and
rounded caps of the six files already in `images/empty/` — open those alongside
while drawing; a seventh that reads as a different illustrator has failed.
Subject fills the middle ~70% of the box. Calm and friendly, never alarming.
No faces. No text. No star graphics (honest-V1: nothing that reads as a rating).

| # | Exact path | Subject |
| --- | --- | --- |
| 1 | `images/empty/no-cart.webp` | An open, empty tote basket seen at a slight angle, nothing inside, one small blank service tag tied to the handle. Ember deep on the tag. Not a supermarket trolley — this is a services basket. |
| 2 | `images/empty/no-reviews.webp` | A blank quote card lying flat with a pen resting across its lower corner, waiting to be written on. Ember deep on the pen. **No stars anywhere.** |
| 3 | `images/empty/no-results.webp` | A filter funnel, upright and empty, nothing falling from its spout — the filters are too narrow. Ember deep on the funnel rim. **Do not use a magnifying glass:** `not-found.webp` already owns that motif and the two must never be confusable. |

> **Also delete, do not replace: `images/empty/no-saved.webp`.** It was drawn for
> the `/saved` route, which no longer exists — the audit found zero references to
> `/saved` anywhere in the app. That file is orphaned art.

---

## Acceptance pass

Before telling the dev it is done, check each file:

- exact path, exact filename, exact extension (`.webp`, lowercase)
- dimensions match the spec **exactly** (not "about")
- file size under the stated budget
- alpha present where the spec says transparent (N2, N4) — open it on a dark background
  and confirm you do not see a white box
- no text, no logos, no badges, no numbers in any image
- **not interchangeable with its neighbours** — if two files in the same batch could be
  swapped without anyone noticing, the pair is rejected. Vary the subject, not the angle.
