# Urban Assist — Service Photos + Trust Batches (Antigravity Master Prompts)

Companion to `urban-assist-asset-checklist.md` §13–§17 and
`design-asset-guide.md`. This pack covers everything left after the
2026-08-30 batches: the 136 service-level photos (§17), photo-infographic
banners (§14), empty-state illustrations (§15), promo tiles (§16), and the
optional why-us retina re-exports (§13). Run batches in order. Each batch is
one copy-paste prompt for Antigravity. Attach the logo reference
`apps/customer/public/icon-512.png` to every photographic batch.

## Shared photo style block (prepend to every photo prompt)

> Photorealistic editorial photography inside a real UK home (terraced house
> or flat interior), warm natural daylight, soft shadows, no HDR, no studio
> gloss. One Urban Assist professional mid-task, competent and unposed, never
> looking at camera, wearing a navy polo with the attached logo as a small
> chest mark. Subject centred with margin on all four sides. No text, no
> watermarks, no borders, no other logos. Match the warmth of the existing
> apps/customer/public/images/services/subs/*.webp set.

## Shared conversion rule (paste at the end of every batch)

> After generating, save the raw PNGs to C:\workspace\urban-assist\service-raw\
> (exact target filenames), then convert each with sharp to the exact size and
> byte budget listed, lowering webp quality from 82 in steps of 6 until under
> budget (write the encoded buffer directly, do not re-encode), save to the
> exact destination path listed, and finally print for every file:
> dimensions, KB, and (for transparent assets) hasAlpha. Fix any failure
> before finishing. Do not run git commands.

## THE rule for service photos (paste into every Batch S prompt)

> Each photo in this batch must read as a recognisably DIFFERENT JOB from its
> group-mates — vary the SUBJECT of the work (the appliance, fixture, surface
> or object being worked on), not just the camera angle. The same room across
> a group is fine; the same shot is not. If two images could be swapped
> without a customer noticing, regenerate one of them.

All service photos: square 1:1, generate 1024×1024. Convert: **512×512 webp
≤ 20 KB** (they render as small as 24 px — one clear subject near centre,
frame filled edge-to-edge). Destination:
`apps/customer/public/images/services/items/`

---

## Batch S1 — Cleaning Services (21 files)

Photo style block + THE rule + conversion rule apply.

**Group: Home Cleaning** — these 5 currently all show `subs/home-cleaning.webp`; every shot below must be distinct from the others in this group.

| File | Scene | Status |
|---|---|:---:|
| `regular-house-cleaning.webp` | Regular House Cleaning — Weekly, fortnightly or monthly maintenance cleaning | [x] Completed |
| `deep-cleaning.webp` | Deep Cleaning — Thorough top-to-bottom clean for a fresh start | [x] Completed |
| `end-of-tenancy-cleaning.webp` | End of Tenancy Cleaning — Guaranteed deposit-ready clean for moving out | [x] Completed |
| `move-in-move-out-cleaning.webp` | Move-in/Move-out Cleaning — Fresh start or spotless handover for your new home | [x] Completed |
| `spring-cleaning.webp` | Spring Cleaning — Seasonal deep refresh for the whole home | [x] Completed |

**Group: Kitchen Cleaning** — these 4 currently all show `subs/kitchen-cleaning.webp`; every shot below must be distinct from the others in this group.

| File | Scene | Status |
|---|---|:---:|
| `deep-kitchen-cleaning.webp` | Deep Kitchen Cleaning — Complete kitchen degrease and sanitise | [x] Completed |
| `oven-cleaning.webp` | Oven Cleaning — Professional oven, hob and extractor valet | [x] Completed |
| `extractor-hood-cleaning.webp` | Extractor Hood Cleaning — Filter replacement and deep degrease | [x] Completed |
| `fridge-cleaning.webp` | Fridge Cleaning — Deep clean and sanitise fridge/freezer | [x] Completed |

**Group: Bathroom Cleaning** — these 3 currently all show `subs/bathroom-cleaning.webp`; every shot below must be distinct from the others in this group.

| File | Scene | Status |
|---|---|:---:|
| `bathroom-deep-clean.webp` | Bathroom Deep Clean — Full bathroom sanitise and shine | [x] Completed |
| `limescale-removal.webp` | Limescale Removal — Specialist treatment for taps, tiles and shower screens | [x] Completed |
| `tile-grout-cleaning.webp` | Tile & Grout Cleaning — Steam clean and restore grout lines | [x] Completed |

**Group: Carpet & Upholstery** — these 5 currently all show `subs/carpet-upholstery.webp`; every shot below must be distinct from the others in this group.

| File | Scene | Status |
|---|---|:---:|
| `carpet-cleaning.webp` | Carpet Cleaning — Hot water extraction for carpets and rugs | [x] Completed |
| `rug-cleaning.webp` | Rug Cleaning — Delicate and oriental rug specialist clean | [x] Completed |
| `sofa-cleaning.webp` | Sofa Cleaning — Fabric and leather sofa deep clean | [x] Completed |
| `mattress-cleaning.webp` | Mattress Cleaning — Sanitise and remove stains from mattresses | [x] Completed |
| `curtain-cleaning.webp` | Curtain Cleaning — In-situ or removal clean for curtains and blinds | [x] Completed |

**Group: Window Cleaning** — these 4 currently all show `subs/window-cleaning.webp`; every shot below must be distinct from the others in this group.

| File | Scene | Status |
|---|---|:---:|
| `internal-windows.webp` | Internal Windows — Streak-free clean for interior glass | [x] Completed |
| `external-windows.webp` | External Windows — Reach-and-wash system for exterior glass | [x] Completed |
| `conservatory-cleaning.webp` | Conservatory Cleaning — Roof and frame clean for conservatories | [x] Completed |
| `gutter-cleaning.webp` | Gutter Cleaning — Clear debris and flush downpipes | [x] Completed |


## Batch S2 — Plumbing (15 files)

Photo style block + THE rule + conversion rule apply.

**Group: Repairs** — these 5 currently all show `subs/plumbing-repairs.webp`; every shot below must be distinct from the others in this group.

| File | Scene | Status |
|---|---|:---:|
| `tap-repair.webp` | Tap Repair — Fix dripping, leaking or stiff taps | [x] Completed |
| `pipe-leak-repair.webp` | Pipe Leak Repair — Locate and repair leaking pipes | [x] Completed |
| `toilet-repair.webp` | Toilet Repair — Fix running, leaking or blocked toilets | [x] Completed |
| `shower-repair.webp` | Shower Repair — Fix electric, mixer or power showers | [x] Completed |
| `sink-repair.webp` | Sink Repair — Unblock, reseal or replace kitchen/bathroom sinks | [x] Completed |

**Group: Installations** — these 6 currently all show `subs/plumbing-installations.webp`; every shot below must be distinct from the others in this group.

| File | Scene | Status |
|---|---|:---:|
| `tap-installation.webp` | Tap Installation — Fit new kitchen or bathroom taps | [x] Completed |
| `toilet-installation.webp` | Toilet Installation — Supply and fit new WC suite | [x] Completed |
| `basin-installation.webp` | Basin Installation — Fit pedestal, countertop or wall-hung basin | [x] Completed |
| `shower-installation.webp` | Shower Installation — Electric, mixer or digital shower fitting | [x] Completed |
| `dishwasher-installation.webp` | Dishwasher Installation — Plumb in and connect new dishwasher | [x] Completed |
| `washing-machine-installation.webp` | Washing Machine Installation — Connect and level new washing machine | [x] Completed |

**Group: Emergency Plumbing** — these 4 currently all show `subs/emergency-plumbing.webp`; every shot below must be distinct from the others in this group.

| File | Scene | Status |
|---|---|:---:|
| `burst-pipe.webp` | Burst Pipe — Emergency pipe repair and water damage mitigation | [x] Completed |
| `blocked-drain.webp` | Blocked Drain — High-pressure jetting and drain clearance | [x] Completed |
| `overflow.webp` | Overflow — Fix overflowing tanks, cisterns or gullies | [x] Completed |
| `water-leak.webp` | Water Leak — Trace and repair hidden water leaks | [x] Completed |


## Batch S3 — Electrical (13 files)

Photo style block + THE rule + conversion rule apply.

**Group: Repairs** — these 4 currently all show `subs/electrical-repairs.webp`; every shot below must be distinct from the others in this group.

| File | Scene | Status |
|---|---|:---:|
| `socket-repair.webp` | Socket Repair — Fix loose, cracked or non-working sockets | [x] Completed |
| `light-repair.webp` | Light Repair — Fix faulty switches, fittings or circuits | [x] Completed |
| `circuit-fault.webp` | Circuit Fault — Diagnose and repair tripping circuits | [x] Completed |
| `fuse-box-repair.webp` | Fuse Box Repair — Repair or upgrade consumer units | [x] Completed |

**Group: Installations** — these 6 currently all show `subs/electrical-installations.webp`; every shot below must be distinct from the others in this group.

| File | Scene | Status |
|---|---|:---:|
| `light-fitting-installation.webp` | Light Fitting Installation — Fit pendant, spotlights, ceiling lights | [x] Completed |
| `ceiling-fan-installation.webp` | Ceiling Fan — Supply and install ceiling fan with light | [x] Completed |
| `smart-doorbell-installation.webp` | Smart Doorbell — Wire and configure video doorbell | [x] Completed |
| `cctv-installation.webp` | CCTV Installation — Multi-camera security system setup | [x] Completed |
| `ev-charger-installation.webp` | EV Charger Installation — Home EV charge point supply and fit | [x] Completed |
| `additional-sockets.webp` | Additional Sockets — Add new power points or USB sockets | [x] Completed |

**Group: Testing & Certification** — these 3 currently all show `subs/electrical-testing.webp`; every shot below must be distinct from the others in this group.

| File | Scene | Status |
|---|---|:---:|
| `electrical-inspection.webp` | Electrical Inspection (EICR) — Full electrical condition report for landlords/homeowners | [x] Completed |
| `pat-testing.webp` | PAT Testing — Portable appliance testing for businesses/landlords | [x] Completed |
| `smoke-alarm-installation.webp` | Smoke Alarm Installation — Fit and test mains/battery smoke and heat alarms | [x] Completed |


## Batch S4 — Handyman (12 files)

Photo style block + THE rule + conversion rule apply.

**Group: Furniture Assembly** — these 4 currently all show `subs/furniture-assembly.webp`; every shot below must be distinct from the others in this group.

| File | Scene | Status |
|---|---|:---:|
| `ikea-furniture-assembly.webp` | IKEA Furniture Assembly — Wardrobes, beds, desks, shelving units | [x] Completed |
| `wardrobe-assembly.webp` | Wardrobe Assembly — Sliding door, hinged or walk-in wardrobes | [x] Completed |
| `bed-assembly.webp` | Bed Assembly — Bed frames, divans, ottoman storage beds | [x] Completed |
| `office-furniture-assembly.webp` | Office Furniture — Desks, chairs, filing cabinets, workstations | [x] Completed |

**Group: Wall Mounting** — these 4 currently all show `subs/wall-mounting.webp`; every shot below must be distinct from the others in this group.

| File | Scene | Status |
|---|---|:---:|
| `tv-mounting.webp` | TV Mounting — Bracket supply and wall mount with cable management | [x] Completed |
| `shelf-installation.webp` | Shelf Installation — Floating, bracketed or built-in shelving | [x] Completed |
| `mirror-hanging.webp` | Mirror Hanging — Heavy mirror and artwork installation | [x] Completed |
| `curtain-pole-installation.webp` | Curtain Pole Installation — Track, pole or tension wire fitting | [x] Completed |

**Group: General Repairs** — these 4 currently all show `subs/general-handyman.webp`; every shot below must be distinct from the others in this group.

| File | Scene | Status |
|---|---|:---:|
| `door-handle-repair.webp` | Door Handle Repair — Fix loose, broken or stiff handles | [x] Completed |
| `lock-replacement.webp` | Lock Replacement — Change cylinder, mortice or digital locks | [x] Completed |
| `minor-repairs.webp` | Minor Repairs — Loose hinges, squeaky floors, small plaster patches | [x] Completed |
| `picture-hanging.webp` | Picture Hanging — Art, photos and gallery wall arrangement | [x] Completed |


## Batch S5 — Painting & Decorating (8 files)

Photo style block + THE rule + conversion rule apply.

**Group: Interior Painting** — these 4 currently all show `subs/interior-painting.webp`; every shot below must be distinct from the others in this group.

| File | Scene | Status |
|---|---|:---:|
| `room-painting.webp` | Room Painting — Single room walls, ceiling and woodwork | [x] Completed |
| `whole-house-painting.webp` | Whole House Painting — Complete interior redecoration | [x] Completed |
| `wallpaper-installation.webp` | Wallpaper Installation — Hang paste-the-wall or traditional wallpaper | [x] Completed |
| `wallpaper-removal.webp` | Wallpaper Removal — Strip old paper and prep walls for paint | [x] Completed |

**Group: Exterior Painting** — these 4 currently all show `subs/exterior-painting.webp`; every shot below must be distinct from the others in this group.

| File | Scene | Status |
|---|---|:---:|
| `exterior-house-painting.webp` | Exterior House Painting — Full exterior masonry, render and woodwork | [x] Completed |
| `fence-painting.webp` | Fence Painting — Stain or paint garden fencing | [x] Completed |
| `deck-painting.webp` | Deck Painting — Oil, stain or paint wooden decking | [x] Completed |
| `garage-painting.webp` | Garage Painting — Interior/exterior garage doors and walls | [x] Completed |


## Batch S6 — Carpentry (9 files)

Photo style block + THE rule + conversion rule apply.

**Group: Custom Furniture** — these 3 currently all show `subs/carpentry-furniture.webp`; every shot below must be distinct from the others in this group.

| File | Scene | Status |
|---|---|:---:|
| `custom-shelves.webp` | Custom Shelves — Floating, alcove or floor-to-ceiling shelving | [x] Completed |
| `wardrobes.webp` | Wardrobes — Fitted sliding or hinged door wardrobes | [x] Completed |
| `cabinets.webp` | Cabinets — Kitchen, bathroom or utility cupboards | [x] Completed |

**Group: Doors** — these 3 currently all show `subs/carpentry-doors.webp`; every shot below must be distinct from the others in this group.

| File | Scene | Status |
|---|---|:---:|
| `door-hanging.webp` | Door Hanging — Fit new internal or external doors | [x] Completed |
| `door-repair.webp` | Door Repair — Plane, adjust hinges, fix sticking doors | [x] Completed |
| `lock-installation.webp` | Lock Installation — Mortice, cylinder or smart lock fitting | [x] Completed |

**Group: Flooring** — these 3 currently all show `subs/carpentry-flooring.webp`; every shot below must be distinct from the others in this group.

| File | Scene | Status |
|---|---|:---:|
| `laminate-flooring.webp` | Laminate Flooring — Click-lock laminate supply and fit | [x] Completed |
| `hardwood-flooring.webp` | Hardwood Flooring — Solid or engineered wood floor fitting | [x] Completed |
| `skirting-boards.webp` | Skirting Boards — Supply, fit and finish new skirting | [x] Completed |


## Batch S7 — Gardening & Outdoor (11 files)

Photo style block + THE rule + conversion rule apply.

**Group: Garden Maintenance** — these 4 currently all show `subs/garden-maintenance.webp`; every shot below must be distinct from the others in this group.

| File | Scene | Status |
|---|---|:---:|
| `grass-cutting.webp` | Grass Cutting — Lawn mowing, edging and clippings removal | [x] Completed |
| `hedge-trimming.webp` | Hedge Trimming — Shape and reduce hedges of all sizes | [x] Completed |
| `weed-removal.webp` | Weed Removal — Clear weeds from beds, paths and drives | [x] Completed |
| `garden-clearance.webp` | Garden Clearance — Full garden tidy and green waste removal | [x] Completed |

**Group: Landscaping** — these 4 currently all show `subs/landscaping.webp`; every shot below must be distinct from the others in this group.

| File | Scene | Status |
|---|---|:---:|
| `turf-installation.webp` | Turf Installation — New lawn preparation and turf laying | [x] Completed |
| `patio-installation.webp` | Patio Installation — Slab, porcelain or stone patio laying | [x] Completed |
| `decking.webp` | Decking — Timber or composite deck construction | [x] Completed |
| `fencing.webp` | Fencing — Panel, closeboard or post-and-rail fencing | [x] Completed |

**Group: Tree Surgery** — these 3 currently all show `subs/trees.webp`; every shot below must be distinct from the others in this group.

| File | Scene | Status |
|---|---|:---:|
| `tree-pruning.webp` | Tree Pruning — Crown reduction, thinning and deadwood removal | [x] Completed |
| `tree-removal.webp` | Tree Removal — Sectional felling or straight drop | [x] Completed |
| `stump-grinding.webp` | Stump Grinding — Grind out tree stumps below ground level | [x] Completed |


## Batch S8 — Pest Control (2 files) — [x] 100% Completed

Photo style block + THE rule + conversion rule apply.

**Group: Rats & Mice** — these 2 currently all show `subs/rats-mice.webp`; every shot below must be distinct from the others in this group.

| File | Scene | Status |
|---|---|:---:|
| `rat-treatment.webp` | Rat Treatment — Baiting, trapping and entry point proofing | [x] Completed |
| `mouse-treatment.webp` | Mouse Treatment — Rapid eradication and prevention | [x] Completed |


## Batch S9 — Appliance Services (10 files) — [x] 100% Completed

Photo style block + THE rule + conversion rule apply.

**Group: Repair** — these 6 currently all show `subs/appliance-repair.webp`; every shot below must be distinct from the others in this group.

| File | Scene | Status |
|---|---|:---:|
| `washing-machine-repair.webp` | Washing Machine — Drum, pump, motor, control board faults | [x] Completed |
| `dishwasher-repair.webp` | Dishwasher — Drain, heating, spray arm, electronics | [x] Completed |
| `tumble-dryer-repair.webp` | Tumble Dryer — Heating, belt, sensor, condenser issues | [x] Completed |
| `oven-repair.webp` | Oven — Element, thermostat, fan, door seal faults | [x] Completed |
| `fridge-freezer-repair.webp` | Fridge Freezer — Cooling, defrost, compressor, seals | [x] Completed |
| `microwave-repair.webp` | Microwave — Magnetron, turntable, control panel | [x] Completed |

**Group: Installation** — these 4 currently all show `subs/appliance-installation.webp`; every shot below must be distinct from the others in this group.

| File | Scene | Status |
|---|---|:---:|
| `washing-machine-install.webp` | Washing Machine — Plumb in, level and test new machine | [x] Completed |
| `dishwasher-install.webp` | Dishwasher — Connect water, waste and power | [x] Completed |
| `electric-cooker-install.webp` | Electric Cooker — Hardwire and commission cooker/oven | [x] Completed |
| `integrated-appliances.webp` | Integrated Appliances — Built-in fridge, freezer, wine cooler fitting | [x] Completed |


## Batch S10 — Heating & Gas (9 files) — [x] 100% Completed

Photo style block + THE rule + conversion rule apply.

**Group: Boiler Services** — these 3 currently all show `subs/boiler.webp`; every shot below must be distinct from the others in this group.

| File | Scene | Status |
|---|---|:---:|
| `boiler-repair.webp` | Boiler Repair — Fault diagnosis and repair for all brands | [x] Completed |
| `boiler-installation.webp` | Boiler Installation — New combi, system or heat-only boiler | [x] Completed |
| `boiler-service.webp` | Boiler Service — Annual Gas Safe service and safety check | [x] Completed |

**Group: Central Heating** — these 3 currently all show `subs/heating-services.webp`; every shot below must be distinct from the others in this group.

| File | Scene | Status |
|---|---|:---:|
| `radiator-installation.webp` | Radiator Installation — New or replacement radiator fitting | [x] Completed |
| `radiator-bleeding.webp` | Radiator Bleeding — Remove air from heating system | [x] Completed |
| `thermostat-installation.webp` | Thermostat Installation — Smart or programmable thermostat fitting | [x] Completed |

**Group: Gas Safety** — these 3 currently all show `subs/gas-services.webp`; every shot below must be distinct from the others in this group.

| File | Scene | Status |
|---|---|:---:|
| `gas-safety-certificate.webp` | Gas Safety Certificate (CP12) — Landlord annual gas safety check | [x] Completed |
| `gas-leak-inspection.webp` | Gas Leak Inspection — Emergency leak detection and repair | [x] Completed |
| `cooker-installation.webp` | Gas Cooker Installation — Connect and commission gas hob/oven | [x] Completed |


## Batch S11 — Air Conditioning (3 files) — [x] 100% Completed

Photo style block + THE rule + conversion rule apply.

**Group: Installation** — these 3 currently all show `subs/ac-installation.webp`; every shot below must be distinct from the others in this group.

| File | Scene | Status |
|---|---|:---:|
| `ac-split-install.webp` | Split System Installation — Wall-mounted unit with outdoor condenser | [x] Completed |
| `ac-multi-install.webp` | Multi-Split Installation — Multiple indoor units from one outdoor | [x] Completed |
| `ac-ducted-install.webp` | Ducted Installation — Concealed central air conditioning | [x] Completed |


## Batch S12 — Roofing (8 files) — [x] 100% Completed

Photo style block + THE rule + conversion rule apply.

**Group: Roof Repair** — these 4 currently all show `subs/roof-repair.webp`; every shot below must be distinct from the others in this group.

| File | Scene | Status |
|---|---|:---:|
| `roof-leak-repair.webp` | Roof Leak Repair — Trace and fix roof leaks | [x] Completed |
| `tile-replacement.webp` | Tile/Slate Replacement — Replace broken or missing roof tiles | [x] Completed |
| `flashing-repair.webp` | Lead Flashing Repair — Chimney, valley and abutment flashing | [x] Completed |
| `repointing.webp` | Ridge Repointing — Re-bed and point ridge tiles | [x] Completed |

**Group: Roof Replacement** — these 2 currently all show `subs/roof-replacement.webp`; every shot below must be distinct from the others in this group.

| File | Scene | Status |
|---|---|:---:|
| `full-roof-replacement.webp` | Full Roof Replacement — Strip and re-cover complete roof | [x] Completed |
| `flat-roof.webp` | Flat Roof — EPDM, GRP or felt flat roof systems | [x] Completed |

**Group: Chimney & Guttering** — these 2 currently all show `subs/chimney-gutter.webp`; every shot below must be distinct from the others in this group.

| File | Scene | Status |
|---|---|:---:|
| `chimney-repair.webp` | Chimney Repair — Repoint, flaunch, pot and cowl work | [x] Completed |
| `gutter-replacement.webp` | Gutter Replacement — uPVC, aluminium or cast iron gutters | [x] Completed |


## Batch S13 — Locksmith (8 files) — [x] 8/8 Completed

Photo style block + THE rule + conversion rule apply.

**Group: Lock Replacement** — these 3 currently all show `subs/lock-replacement.webp`; every shot below must be distinct from the others in this group.

| File | Scene | Status |
|---|---|:---:|
| `cylinder-change.webp` | Euro Cylinder Change — Anti-snap, 3-star security cylinders | [x] Completed |
| `mortice-lock-change.webp` | Mortice Lock Change — 5-lever BS3621 insurance-approved locks | [x] Completed |
| `smart-lock-install.webp` | Smart Lock Installation — Keyless entry with app control | [x] Completed |

**Group: Door Repair** — these 2 currently all show `subs/door-repair-locksmith.webp`; every shot below must be distinct from the others in this group.

| File | Scene | Status |
|---|---|:---:|
| `door-alignment.webp` | Door Alignment — Adjust hinges, strikers and closers | [x] Completed |
| `door-frame-repair.webp` | Door Frame Repair — Repair split or damaged frames | [x] Completed |

**Group: Security Upgrade** — these 3 currently all show `subs/security-upgrade.webp`; every shot below must be distinct from the others in this group.

| File | Scene | Status |
|---|---|:---:|
| `security-assessment.webp` | Security Assessment — Home security survey and recommendations | [x] Completed |
| `door-reinforcement.webp` | Door Reinforcement — London bars, hinge bolts, viewers | [x] Completed |
| `window-locks.webp` | Window Locks — Keyed and push-button window locks | [x] Completed |


## Batch S14 — Moving Services (7 files) — [x] 7/7 Completed

Photo style block + THE rule + conversion rule apply.

**Group: House Move** — these 2 currently all show `subs/house-move.webp`; every shot below must be distinct from the others in this group.

| File | Scene | Status |
|---|---|:---:|
| `local-move.webp` | Local Move — Same city/town house removal | [x] Completed |
| `long-distance-move.webp` | Long Distance Move — UK-wide relocation service | [x] Completed |

**Group: Packing** — these 2 currently all show `subs/packing-services.webp`; every shot below must be distinct from the others in this group.

| File | Scene | Status |
|---|---|:---:|
| `packing-service.webp` | Packing Service — Full or part packing with materials | [x] Completed |
| `unpacking-service.webp` | Unpacking Service — Unpack and organise at new home | [x] Completed |

**Group: Man & Van** — these 3 currently all show `subs/man-van.webp`; every shot below must be distinct from the others in this group.

| File | Scene | Status |
|---|---|:---:|
| `single-item.webp` | Single Item — Sofa, bed, appliance or large item | [x] Completed |
| `student-move.webp` | Student Move — Budget move for student accommodation | [x] Completed |
| `furniture-transport.webp` | Furniture Transport — Delivery/collection for purchased items | [x] Completed |

---

## Batch N1 — 4 photo-infographic banners

A NEW class: a photographic scene with **flat illustrated overlay motifs in
the step-art style composed INTO the image** (dotted journey lines, small
icon nodes, arrows — palette ONLY Marine #004E72, Ember deep #C84518, Sage
#6B8F6B, Amber #D9A441). The photo carries warmth, the illustration carries
the explanation. **Zero text in the image** — the app overlays every word, so
keep the listed text zone visually quiet (plain wall / soft-focus area).
Photo style block applies to the photographic layer. Wide 21:9, generate
1680×720 (else 16:9 1376×768, converter centre-crops). Convert: **1680×720
webp ≤ 120 KB**. Destination: `apps/customer/public/images/infographics/`
(create the folder).

| File | Photo scene | Illustrated overlay | Quiet text zone |
|---|---|---|---|
| `vetting-journey.webp` | pro at a UK doorstep, morning light | 3-node dotted journey: ID card → document check → checkmark shield | left third |
| `fixed-price.webp` | customer + pro reviewing a tablet at a kitchen table | price-tag → equals sign → receipt motif | left third |
| `become-provider.webp` | pro loading a branded van | subtle upward dotted arc with calendar and coin nodes | right third |
| `referral-reward.webp` | two neighbours talking over a garden fence | gift + two-way arrows motif | left third |

## Batch N2 — 6 empty-state / error illustrations

Same flat style family as the shipped step art: flat vector spot
illustration, palette ONLY the four colours above + white accents, rounded
shapes, no gradients, no outlines, no text, **TRANSPARENT background PNG**,
calm and friendly — never alarming. Square 1024×1024. Convert: **640×640
webp ≤ 40 KB, alpha preserved (verify hasAlpha true)**.
Destination: `apps/customer/public/images/empty/` (create the folder).

| File | Motif |
|---|---|
| `no-bookings.webp` | empty calendar page with a small ember star |
| `no-saved.webp` | outline heart resting beside a toolbox |
| `no-messages.webp` | two empty chat bubbles |
| `no-notifications.webp` | resting bell |
| `error.webp` | unplugged cable, calm not alarming |
| `not-found.webp` | magnifying glass over a floor plan |

## Batch N3 — 3 promo tile photos

Photo style block + conversion rule apply. 4:3, generate 1200×896. Convert:
**800×600 webp ≤ 60 KB**. Destination: `apps/customer/public/images/promos/`
(create the folder).

| File | Scene |
|---|---|
| `end-of-tenancy.webp` | empty bright UK room, moving boxes by the door, pro steam-cleaning the carpet |
| `emergency-plumbing.webp` | pro kneeling at an open sink cabinet at night, torch light — urgency without alarm |
| `seasonal-garden.webp` | sunlit lawn mid-mow, clippings bag, hedge trimmer |

## Batch N4 (optional) — 4 why-us retina re-exports

The four spot illustrations in `apps/customer/public/images/why-us/` are
208×208 — below the card's retina render size. Regenerate the SAME four
motifs in the same flat transparent style, square 1024×1024. Convert:
**416×416 webp ≤ 15 KB, alpha preserved**, overwriting in place.

| File | Motif (keep it) |
|---|---|
| `vetted.webp` | checkmark shield |
| `fixed-price.webp` | price tag |
| `support.webp` | headset / life ring |
| `free-changes.webp` | calendar with a refresh arrow |

---

## After delivery (dev steps, tell the dev — do NOT run git)

1. Service photos: add every shipped slug to `SHIPPED_SERVICE_ART` in
   `apps/customer/components/subcategory-icon.tsx` — an unlisted file is
   never requested. No `pnpm sync:images` (items/ is customer-only).
2. Infographics / empty states / promos: their page slots need dev wiring —
   flag when the files land (checklist §14–§16 has the placement map).
3. Check `/browse` desktop + mobile: no two cards in one viewport carrying
   the same picture; no broken images anywhere.
4. Update statuses in `docs/urban-assist-asset-checklist.md`.
