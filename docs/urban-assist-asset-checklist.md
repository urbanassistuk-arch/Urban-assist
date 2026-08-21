# Urban Assist — Asset Production Checklist

Every file we need from design, with exact filenames. Specs and art direction
live in `design-asset-guide.md`. Ordered by priority; each batch is shippable
on its own.

## Priority 1 — replace temporary art (7 files)

These subcategory slots currently show cropped stand-ins. 512×512 webp,
photo language, filled frame.

- [ ] `bathroom-cleaning.webp` — pro cleaning a bathroom (tiles/shower/basin)
- [ ] `appliance-repair.webp` — pro repairing a washing machine or oven
- [ ] `appliance-installation.webp` — pro installing/plumbing-in an appliance (must read differently from the repair shot)
- [ ] `ac-servicing.webp` — pro servicing a wall AC unit (filters/gauge)
- [ ] `carpentry-doors.webp` — pro fitting or planing an internal door
- [ ] `carpentry-flooring.webp` — pro laying wood/laminate flooring
- [ ] `lock-replacement.webp` — pro replacing a cylinder/mortice lock (not a lockout scene)

## Priority 2 — faces and steps (11 files)

Reviewer avatars, 256×256 webp ≤15 KB each, UK-diverse, warm light:

- [ ] `avatar-01.webp` … [ ] `avatar-08.webp` (8 files)

How-it-works spot illustrations, square webp, transparent background,
brand palette:

- [ ] `step-1.webp` — choose a service (browsing/selecting motif)
- [ ] `step-2.webp` — pick a time (calendar/clock motif)
- [ ] `step-3.webp` — we match your pro (professional/checkmark motif)

## Priority 3 — category banners (14 files)

1680×720 (21:9) webp, wide environmental scene, left third visually quiet
for overlay text. One per category:

- [ ] `cleaning-banner.webp`
- [ ] `plumbing-banner.webp`
- [ ] `electrical-banner.webp`
- [ ] `gardening-banner.webp`
- [ ] `appliance-repair-banner.webp`
- [ ] `handyman-banner.webp`
- [ ] `carpentry-banner.webp`
- [ ] `painting-banner.webp`
- [ ] `locksmith-banner.webp`
- [ ] `pest-control-banner.webp`
- [ ] `heating-gas-banner.webp`
- [ ] `air-conditioning-banner.webp`
- [ ] `roofing-banner.webp`
- [ ] `moving-services-banner.webp`

## Priority 4 — video loops (optional, high-traffic categories first)

720p muted mp4 ≤2 MB, 10–20 s seamless loop, plus poster webp 1280×720.
Already have: cleaning, electrical, plumbing.

- [ ] `gardening-loop.mp4` + `gardening-loop-poster.webp`
- [ ] `handyman-loop.mp4` + `handyman-loop-poster.webp`
- [ ] `appliance-repair-loop.mp4` + `appliance-repair-loop-poster.webp`
- [ ] (further categories on request)

## Nice-to-have — subcategory photo refresh

The remaining 41 subcategory photos exist and ship today; refresh any that
the designer can improve, same spec. Full slug list:
`apps/customer/public/images/services/subs/README.md`.

## Already complete — do not produce

- 14 category card photos (`<slug>-card.webp`) + `all-services-card.webp`
- 14 category badge icons (`<slug>.webp`)
- Before/after pairs (cleaning, gardening, painting — the only categories
  that display them)
- 3 video loops (cleaning, electrical, plumbing)
- Logo, PWA icons, login background

## Delivery counts

| Batch | Files |
|---|---|
| P1 subcategory replacements | 7 |
| P2 avatars + steps | 11 |
| P3 banners | 14 |
| P4 loops (initial) | 6 |
| **Total core ask** | **38** |
