# Urban Assist — Remaining media: Antigravity prompt pack

**Date:** 2026-09-11
**Supersedes** the `N1`–`N4` batches in `docs/service-photos-antigravity-prompts.md`. That
file's `S1`–`S14` service-photo batches are **done** (136/136 shipped) — do not re-run them.
This pack is the only remaining generation work.

**Rules for whoever runs this**

- Save every file at the **exact path and exact filename** given. The app gates requests
  through build-time manifests: a file at the wrong name is never fetched and will look
  like nothing happened.
- All paths below are relative to `apps/customer/public/`.
- Do **not** run any git command. Drop the files, tell the dev, the dev commits.
- Do **not** generate anything for `images/chefs/` — see "Explicitly excluded" at the end.

---

## What is actually left

Verified against disk on 2026-09-11.

| Batch | What | Count | Destination |
| --- | --- | --- | --- |
| **V** | Category video loops + their posters | 4 mp4 + 4 webp | `media/loops/` |
| **N1** | Photo-infographic banners | 4 webp | `images/infographics/` |
| **N2** | Empty-state illustrations | 6 webp | `images/empty/` |
| **N3** | Promo tile art | 3 webp | `images/promos/` |
| **N4** | Why-us icon retina re-export | 4 webp | `images/why-us/` |
| | **Total** | **21 files** | |

`images/infographics/`, `images/empty/` and `images/promos/` **do not exist yet**. Create them.

---

## House style (applies to every image and every video frame)

Real UK homes, not showrooms. Natural daylight, slightly warm. Lived-in but tidy —
a kettle on the counter, a coat on a hook. Mid-range British interiors: uPVC windows,
radiators under sills, carpet on stairs. Genuine working posture, never a model posing
with a tool.

**Palette anchors** — the art must sit next to these without clashing:

- Ink `#092634` (headings, dark UI)
- Ember `#FF6E42` (primary accent), Ember deep `#C84518`
- Ember tint backgrounds `#FFF3EF` / `#FFE3D9`

**Hard bans**

- No text, no logos, no wordmarks, no numbers baked into any image. Ever.
- No fabricated trust signals: no badges, no star graphics, no "DBS checked" stamps,
  no fake certificates, no invented statistics.
- No stock-photo grins at camera. No teeth-out handshake shots.
- No US fixtures (no double-hung sashes, no US outlets, no drywall corner bead).

**Uniform note (unresolved):** existing shipped art (`cleaning-card.webp`,
`gardening-card.webp`) shows a navy "Urban Assist" polo, and `design-asset-guide.md` §4
mandates it — while the same section says "No text in images. Ever." These conflict and
the product owner has not ruled. **Default for this pack: plain navy workwear, no
wordmark.** If the owner rules the other way, only the video loops need a re-shoot.

---

# BATCH V — Video loops (`media/loops/`)

## Read this before generating video

Each loop needs **two** deliverables: the mp4 and a poster still cut from **frame 0 of
the final encoded mp4** (not a separate generation — the poster must match the first
frame exactly, or the video visibly jumps when it starts).

**If the generator cannot produce at least 10 seconds of usable footage for a given
subject: deliver the poster still only, at the poster spec, and flag that loop as
video-pending.** A good still beats a 3-second stutter. The app already falls back to
the poster.

### Mandatory encode step (run on every mp4, whatever produced it)

```
ffmpeg -i INPUT.mp4 -an -vf "scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720" -c:v libx264 -profile:v main -pix_fmt yuv420p -crf 26 -preset slow -movflags +faststart OUTPUT.mp4
```

Raise `-crf` (28, 30) until the file is under 2 MB. Then cut the poster from the
**encoded** file:

```
ffmpeg -i OUTPUT.mp4 -vframes 1 -vf scale=1280:720 -q:v 2 poster.png
```

…and convert `poster.png` → `.webp` at quality ~78, tuning down until it is **under 50 KB**.

**Accept only if all of these hold:**

- exactly `1280x720`
- duration **10–20 s**
- **no audio track** (`-an` above)
- file **≤ 2 MB**
- `moov` atom before `mdat` (that is what `+faststart` does — without it the video
  will not start until fully downloaded)
- poster `.webp` is 1280×720 and **≤ 50 KB**

### Loop craft

The clip must **loop seamlessly**: the last frame has to be able to cut back to the
first without a visible jump. Easiest way to guarantee it — lock the camera off
(no pan, no zoom, no handheld drift), and choose an action that is naturally cyclic
(wiping, rinsing, sweeping). Start and end with the subject in the same position.
Slow, calm motion. No fast cuts. No camera moves. No on-screen graphics.

---

### V1 — `media/loops/cleaning-loop.mp4` + `media/loops/cleaning-loop-poster.webp`

**Status: RE-DO, not a re-encode.** The file currently on disk is 1920×1080 and only
**3.53 s** long. 3.5 seconds of source cannot become 10–20 seconds — you need either
more footage from the original shoot, or a new generation. Do not just re-encode it.
The existing poster is also **69 KB, over the 50 KB budget** — regenerate it from the
new mp4.

> A locked-off medium shot of a UK kitchen in late-morning daylight. A cleaner in
> plain navy workwear wipes down a worktop with slow, even left-to-right strokes,
> then rinses the cloth in the sink and returns to the worktop. Warm light through a
> uPVC window over the sink, faint steam. Shallow depth of field — the worktop and
> hands are sharp, the far cabinets soft. Nobody looks at camera; frame shows torso
> and hands, head mostly out of frame. Natural colour, no orange grade. Camera
> completely still. The cleaner's position at the start and end of the clip is
> identical.

---

### V2 — `media/loops/plumbing-loop.mp4` + `media/loops/plumbing-loop-poster.webp`

**Status: mp4 absent.** A poster exists (`plumbing-loop-poster.webp`, 1280×720, 50 KB)
but it predates any video. Regenerate the poster from the new mp4 — do not keep the old one.

> A locked-off shot under a UK bathroom basin, cabinet doors open. A plumber in plain
> navy workwear tightens a compression fitting on a chrome trap with an adjustable
> spanner, slow quarter-turns, then runs a hand along the pipe to check for damp. Small
> LED work light on the cabinet floor throwing soft light upward; cool daylight from a
> frosted window behind. Hands and pipework sharp, tiled wall soft behind. Head out of
> frame. No dramatic leak, no water spraying — calm, competent, unhurried. Camera still.
> Hands return to their starting position at the end of the clip.

---

### V3 — `media/loops/electrical-loop.mp4` + `media/loops/electrical-loop-poster.webp`

**Status: mp4 absent.** Same as V2 — the existing poster (49 KB) predates any video;
regenerate it from the new mp4.

> A locked-off medium shot of a UK hallway consumer unit at chest height, cover off.
> An electrician in plain navy workwear seats a UK-style MCB onto the DIN rail,
> then runs a screwdriver tip gently along the terminal row, checking. Daylight from a
> front door glass panel to the left; a neat loom of grey twin-and-earth cable. UK
> fittings only — white plastic consumer unit, British cable colours. Hands and the unit
> sharp, hallway soft behind. Head out of frame. No sparks, no exposed live copper, no
> hazard drama. Camera still. Start and end position identical.

---

### V4 — `media/loops/chef-on-demand-loop.mp4` + `media/loops/chef-on-demand-loop-poster.webp`

**Status: both absent.**

> A locked-off medium shot of a private chef at a domestic UK kitchen island, evening.
> Warm pendant light overhead, dusk blue through the window behind. The chef in a plain
> dark apron plates a dish with a spoon — slow, deliberate placements, then a wipe of
> the plate rim with a cloth, then back to the pan. Steam rising. Ingredients in small
> bowls around the board. Hands and plate sharp, kitchen soft behind. Head out of frame.
> Domestic kitchen, not a restaurant pass — this is someone cooking in a customer's home.
> Camera still. Hands return to their start position.

**Grade note:** the chef surface uses warm evening light and ember accents. Keep it
warmer than V1–V3 but do not push it gold — gold belongs to the admin app only.

### Dev wiring for Batch V (developer task, not the generator's)

`apps/customer/lib/media-manifest.ts` currently reads `const LOOP_SLUGS = new Set(['cleaning']);`
Each new loop needs its slug added there (`plumbing`, `electrical`, `chef-on-demand`) or
the file is never requested, no matter that it is on disk.

---

# BATCH N1 — Photo-infographic banners (`images/infographics/`)

**Create the folder.** 4 files.

**Spec, all four:** `1680×720` webp, **≤ 120 KB**, no alpha.

A photo-infographic is a **real photograph** with a small, restrained illustrated
overlay on one side — dotted connector lines and 2–3 simple line-icon nodes in Ember
`#FF6E42` over a soft ink-tinted scrim. The overlay must be *legible as diagram*, not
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

**Style:** flat line illustration, no photography. Two colours only — Ink `#092634` for
the line, Ember `#FF6E42` for a single small accent per illustration. Consistent stroke
weight across all six. Rounded caps. Generous white space inside the 640 box — the
subject occupies roughly the middle 70%. Calm and friendly; an empty state is not an
error, and even the error and 404 ones must not feel alarming. No faces. No text.

| # | Exact path | Where it shows | Subject |
| --- | --- | --- | --- |
| 1 | `images/empty/no-bookings.webp` | Bookings list, first visit | An open wall calendar with blank squares; one small Ember star in a corner |
| 2 | `images/empty/no-saved.webp` | Saved pros, none yet | An outline heart resting against a closed toolbox; Ember on the heart |
| 3 | `images/empty/no-messages.webp` | Messages, no conversations | Two empty overlapping chat bubbles; the smaller one Ember |
| 4 | `images/empty/no-notifications.webp` | Notification centre, all clear | A bell at rest, tilted slightly, no motion lines; Ember clapper |
| 5 | `images/empty/error.webp` | Error boundary | An unplugged cable, the two ends near each other, lying calmly — **not** a warning triangle, **not** a broken robot; Ember on one connector |
| 6 | `images/empty/not-found.webp` | 404 page | A magnifying glass held over a simple floor-plan outline; Ember on the lens rim |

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

## Developer follow-ups (not generation work)

1. **`BANNER_SLUGS` is empty.** `apps/customer/lib/media-manifest.ts` has
   `const BANNER_SLUGS = new Set<string>([]);` while **15 `*-banner.webp` files sit on
   disk**. The checklist claims banners were wired on 2026-08-30; they were not. Every
   one of those 15 banners is currently dead weight — shipped, paid for, never requested.
   Populate the set.
2. **`LOOP_SLUGS`** needs the three new slugs once Batch V lands (see Batch V footnote).
3. **Checklist §17 is stale** — it calls the 136 service photos "the largest remaining
   gap". They are delivered and registered. Correct the header when this pack is filed.

## Acceptance pass

Before telling the dev it is done, check each file:

- exact path, exact filename, exact extension (`.webp`, lowercase)
- dimensions match the spec **exactly** (not "about")
- file size under the stated budget
- alpha present where the spec says transparent (N2, N4) — open it on a dark background
  and confirm you do not see a white box
- for mp4s: 1280×720, 10–20 s, no audio, ≤ 2 MB, faststart, poster matches frame 0
- no text, no logos, no badges, no numbers in any image
- **not interchangeable with its neighbours** — if two files in the same batch could be
  swapped without anyone noticing, the pair is rejected. Vary the subject, not the angle.
