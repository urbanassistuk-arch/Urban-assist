# Subcategory icons

Drop one icon per subcategory into this folder, named `subs/<sub-slug>.webp`,
and every subcategory slot in the app picks it up automatically — "Browse by
type" grids, subcategory page heroes, sibling tiles, the sticky sub-header, and
service cards that inherit their subcategory's icon.

Until a file exists the slot renders the subcategory's current lucide glyph —
identical to today, never a broken image — so you can deliver in any order.

## Spec

> 2026-08-22: the shipped set moved from badge-style icons to **photo art**
> (worker-in-home scenes, filled frame). New files must match the photo
> language below, not the old transparent-icon spec.

- Square, 512 × 512 px webp (quality ~80).
- **Filled photographic frame** — worker-in-home scene, Urban Assist navy
  uniform, warm natural light. Slots render it `object-cover` at 24–128 px
  (service rows are 96–128 px), so keep one clear subject near center.
- No text in the image.
- New slugs must ALSO be added to `SHIPPED_SUB_ART` in
  `apps/customer/components/subcategory-icon.tsx` — files not in that manifest
  are never requested (SSR-safe gate). Replacing an existing file needs no
  code change.
- 7 current files are temporary derived crops (see the Wanted-assets table in
  `../README.md`) — overwrite them with real shots when available.

After adding files, run `pnpm sync:images` to fan them out to the provider and
admin apps.

## The 48 slugs

| Slug | Subcategory |
|---|---|
| `home-cleaning` | Home Cleaning |
| `kitchen-cleaning` | Kitchen Cleaning |
| `bathroom-cleaning` | Bathroom Cleaning |
| `carpet-upholstery` | Carpet & Upholstery |
| `window-cleaning` | Window Cleaning |
| `plumbing-repairs` | Repairs |
| `plumbing-installations` | Installations |
| `emergency-plumbing` | Emergency Plumbing |
| `electrical-repairs` | Repairs |
| `electrical-installations` | Installations |
| `electrical-testing` | Testing & Certification |
| `furniture-assembly` | Furniture Assembly |
| `wall-mounting` | Wall Mounting |
| `general-handyman` | General Repairs |
| `interior-painting` | Interior Painting |
| `exterior-painting` | Exterior Painting |
| `carpentry-furniture` | Custom Furniture |
| `carpentry-doors` | Doors |
| `carpentry-flooring` | Flooring |
| `garden-maintenance` | Garden Maintenance |
| `landscaping` | Landscaping |
| `trees` | Tree Surgery |
| `rats-mice` | Rats & Mice |
| `wasps` | Wasps |
| `ants` | Ants |
| `cockroaches` | Cockroaches |
| `bed-bugs` | Bed Bugs |
| `fleas` | Fleas |
| `birds` | Birds |
| `appliance-repair` | Repair |
| `appliance-installation` | Installation |
| `boiler` | Boiler Services |
| `heating-services` | Central Heating |
| `gas-services` | Gas Safety |
| `ac-installation` | Installation |
| `ac-repair` | Repair |
| `ac-servicing` | Servicing |
| `ac-gas-recharge` | Gas Recharge |
| `roof-repair` | Roof Repair |
| `roof-replacement` | Roof Replacement |
| `chimney-gutter` | Chimney & Guttering |
| `lockout-service` | Lockout Service |
| `lock-replacement` | Lock Replacement |
| `door-repair-locksmith` | Door Repair |
| `security-upgrade` | Security Upgrade |
| `house-move` | House Move |
| `packing-services` | Packing |
| `man-van` | Man & Van |
