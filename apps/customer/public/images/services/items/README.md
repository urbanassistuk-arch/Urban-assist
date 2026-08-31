# Service photos

One photo per **service** — the deepest tier of the catalogue.

Drop `<service-slug>.webp` into this folder, add the slug to
`SHIPPED_SERVICE_ART` in `apps/customer/components/subcategory-icon.tsx`, and
that service gets its own scene everywhere it appears. Anything without a file
keeps falling back to its subcategory photo, so this set can land in batches
and nothing ever breaks.

## Why this folder exists

The catalogue has **146 services** but only 48 subcategory photos, so
services inherit their subcategory's image. On `/browse` that means the first
24 cards render **6 distinct pictures** — four identical cleaner-with-a-vacuum
shots sit in one row above four different service names. It reads as broken,
and it undercuts the one thing the page is for: showing customers what they are
actually buying.

**136 of 146 services** currently share art (38 subcategory
photos doing the work of 136 pictures). The other 10 are already
one-of-a-kind — their subcategory has exactly one service, so the existing
photo already reads as theirs and **no new file is needed**:
`wasp-nest-removal` · `ant-treatment` · `cockroach-treatment` · `bed-bug-treatment` · `flea-treatment` · `bird-proofing` · `ac-repair` · `ac-service` · `ac-gas-recharge` · `emergency-lockout`

So the ask is **136 files**, not 146.

## Spec

Identical to `subs/` — same camera, same pipeline, same budget.

| Property | Spec |
| --- | --- |
| Size | **512 × 512** (1:1) |
| Format | webp, quality ~80, **≤ 20 KB** |
| Framing | **Filled photographic frame**, edge to edge. It renders `object-cover` in a 4:3 browse card, a 96–128 px square service row, and a small detail-page badge — so keep the subject centred with margin on all four sides, and never put anything meaningful in a corner |
| Content | UK worker-in-home scene, navy Urban Assist uniform, warm natural light — same photo language as the existing card and subcategory sets |
| Text | **None.** No labels, prices, badges, watermarks. The app draws every word |

## The rule that makes this worth doing

**Each photo must be recognisably a different job**, not the same scene
re-cropped. If a customer could swap two of these files without noticing, the
pair has failed — that is exactly the problem this folder exists to fix.

The "Scene must show" column below is the service's own catalogue description,
which is the promise the customer is reading next to the image. Shoot that.

Concretely, within one subcategory vary the **subject of the work**, not just
the angle: Oven Cleaning is hands in an open oven cavity; Extractor Hood
Cleaning is a filter coming out of the hood; Fridge Cleaning is an open,
emptied fridge. Same kitchen is fine — same shot is not.

## Priority

Ordered by how bad the repetition looks on screen: the more services stacked on
one photo today, the more identical cards a customer sees in a single row.

| Tier | What | Subcategories | Files |
| --- | --- | ---: | ---: |
| **P1** | 4 or more services sharing one photo | 19 | 85 |
| **P2** | exactly 3 sharing | 13 | 39 |
| **P3** | exactly 2 sharing | 6 | 12 |
| | **Total** | **38** | **136** |

## The full list (136 files across 14 categories)

Grouped by category, then by the subcategory photo they currently share.

### 1. Cleaning Services — 21 files

**Home Cleaning** · 5 services share `subs/home-cleaning.webp` today · **P1**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 1 | `regular-house-cleaning.webp` | Regular House Cleaning | Weekly, fortnightly or monthly maintenance cleaning | [ ] |
| 2 | `deep-cleaning.webp` | Deep Cleaning | Thorough top-to-bottom clean for a fresh start | [ ] |
| 3 | `end-of-tenancy-cleaning.webp` | End of Tenancy Cleaning | Guaranteed deposit-ready clean for moving out | [ ] |
| 4 | `move-in-move-out-cleaning.webp` | Move-in/Move-out Cleaning | Fresh start or spotless handover for your new home | [ ] |
| 5 | `spring-cleaning.webp` | Spring Cleaning | Seasonal deep refresh for the whole home | [ ] |

**Kitchen Cleaning** · 4 services share `subs/kitchen-cleaning.webp` today · **P1**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 6 | `deep-kitchen-cleaning.webp` | Deep Kitchen Cleaning | Complete kitchen degrease and sanitise | [ ] |
| 7 | `oven-cleaning.webp` | Oven Cleaning | Professional oven, hob and extractor valet | [ ] |
| 8 | `extractor-hood-cleaning.webp` | Extractor Hood Cleaning | Filter replacement and deep degrease | [ ] |
| 9 | `fridge-cleaning.webp` | Fridge Cleaning | Deep clean and sanitise fridge/freezer | [ ] |

**Bathroom Cleaning** · 3 services share `subs/bathroom-cleaning.webp` today · **P2**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 10 | `bathroom-deep-clean.webp` | Bathroom Deep Clean | Full bathroom sanitise and shine | [ ] |
| 11 | `limescale-removal.webp` | Limescale Removal | Specialist treatment for taps, tiles and shower screens | [ ] |
| 12 | `tile-grout-cleaning.webp` | Tile & Grout Cleaning | Steam clean and restore grout lines | [ ] |

**Carpet & Upholstery** · 5 services share `subs/carpet-upholstery.webp` today · **P1**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 13 | `carpet-cleaning.webp` | Carpet Cleaning | Hot water extraction for carpets and rugs | [ ] |
| 14 | `rug-cleaning.webp` | Rug Cleaning | Delicate and oriental rug specialist clean | [ ] |
| 15 | `sofa-cleaning.webp` | Sofa Cleaning | Fabric and leather sofa deep clean | [ ] |
| 16 | `mattress-cleaning.webp` | Mattress Cleaning | Sanitise and remove stains from mattresses | [ ] |
| 17 | `curtain-cleaning.webp` | Curtain Cleaning | In-situ or removal clean for curtains and blinds | [ ] |

**Window Cleaning** · 4 services share `subs/window-cleaning.webp` today · **P1**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 18 | `internal-windows.webp` | Internal Windows | Streak-free clean for interior glass | [ ] |
| 19 | `external-windows.webp` | External Windows | Reach-and-wash system for exterior glass | [ ] |
| 20 | `conservatory-cleaning.webp` | Conservatory Cleaning | Roof and frame clean for conservatories | [ ] |
| 21 | `gutter-cleaning.webp` | Gutter Cleaning | Clear debris and flush downpipes | [ ] |


### 2. Plumbing — 15 files

**Repairs** · 5 services share `subs/plumbing-repairs.webp` today · **P1**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 22 | `tap-repair.webp` | Tap Repair | Fix dripping, leaking or stiff taps | [ ] |
| 23 | `pipe-leak-repair.webp` | Pipe Leak Repair | Locate and repair leaking pipes | [ ] |
| 24 | `toilet-repair.webp` | Toilet Repair | Fix running, leaking or blocked toilets | [ ] |
| 25 | `shower-repair.webp` | Shower Repair | Fix electric, mixer or power showers | [ ] |
| 26 | `sink-repair.webp` | Sink Repair | Unblock, reseal or replace kitchen/bathroom sinks | [ ] |

**Installations** · 6 services share `subs/plumbing-installations.webp` today · **P1**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 27 | `tap-installation.webp` | Tap Installation | Fit new kitchen or bathroom taps | [ ] |
| 28 | `toilet-installation.webp` | Toilet Installation | Supply and fit new WC suite | [ ] |
| 29 | `basin-installation.webp` | Basin Installation | Fit pedestal, countertop or wall-hung basin | [ ] |
| 30 | `shower-installation.webp` | Shower Installation | Electric, mixer or digital shower fitting | [ ] |
| 31 | `dishwasher-installation.webp` | Dishwasher Installation | Plumb in and connect new dishwasher | [ ] |
| 32 | `washing-machine-installation.webp` | Washing Machine Installation | Connect and level new washing machine | [ ] |

**Emergency Plumbing** · 4 services share `subs/emergency-plumbing.webp` today · **P1**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 33 | `burst-pipe.webp` | Burst Pipe | Emergency pipe repair and water damage mitigation | [ ] |
| 34 | `blocked-drain.webp` | Blocked Drain | High-pressure jetting and drain clearance | [ ] |
| 35 | `overflow.webp` | Overflow | Fix overflowing tanks, cisterns or gullies | [ ] |
| 36 | `water-leak.webp` | Water Leak | Trace and repair hidden water leaks | [ ] |


### 3. Electrical — 13 files

**Repairs** · 4 services share `subs/electrical-repairs.webp` today · **P1**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 37 | `socket-repair.webp` | Socket Repair | Fix loose, cracked or non-working sockets | [ ] |
| 38 | `light-repair.webp` | Light Repair | Fix faulty switches, fittings or circuits | [ ] |
| 39 | `circuit-fault.webp` | Circuit Fault | Diagnose and repair tripping circuits | [ ] |
| 40 | `fuse-box-repair.webp` | Fuse Box Repair | Repair or upgrade consumer units | [ ] |

**Installations** · 6 services share `subs/electrical-installations.webp` today · **P1**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 41 | `light-fitting-installation.webp` | Light Fitting Installation | Fit pendant, spotlights, ceiling lights | [ ] |
| 42 | `ceiling-fan-installation.webp` | Ceiling Fan | Supply and install ceiling fan with light | [ ] |
| 43 | `smart-doorbell-installation.webp` | Smart Doorbell | Wire and configure video doorbell | [ ] |
| 44 | `cctv-installation.webp` | CCTV Installation | Multi-camera security system setup | [ ] |
| 45 | `ev-charger-installation.webp` | EV Charger Installation | Home EV charge point supply and fit | [ ] |
| 46 | `additional-sockets.webp` | Additional Sockets | Add new power points or USB sockets | [ ] |

**Testing & Certification** · 3 services share `subs/electrical-testing.webp` today · **P2**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 47 | `electrical-inspection.webp` | Electrical Inspection (EICR) | Full electrical condition report for landlords/homeowners | [ ] |
| 48 | `pat-testing.webp` | PAT Testing | Portable appliance testing for businesses/landlords | [ ] |
| 49 | `smoke-alarm-installation.webp` | Smoke Alarm Installation | Fit and test mains/battery smoke and heat alarms | [ ] |


### 4. Handyman — 12 files

**Furniture Assembly** · 4 services share `subs/furniture-assembly.webp` today · **P1**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 50 | `ikea-furniture-assembly.webp` | IKEA Furniture Assembly | Wardrobes, beds, desks, shelving units | [ ] |
| 51 | `wardrobe-assembly.webp` | Wardrobe Assembly | Sliding door, hinged or walk-in wardrobes | [ ] |
| 52 | `bed-assembly.webp` | Bed Assembly | Bed frames, divans, ottoman storage beds | [ ] |
| 53 | `office-furniture-assembly.webp` | Office Furniture | Desks, chairs, filing cabinets, workstations | [ ] |

**Wall Mounting** · 4 services share `subs/wall-mounting.webp` today · **P1**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 54 | `tv-mounting.webp` | TV Mounting | Bracket supply and wall mount with cable management | [ ] |
| 55 | `shelf-installation.webp` | Shelf Installation | Floating, bracketed or built-in shelving | [ ] |
| 56 | `mirror-hanging.webp` | Mirror Hanging | Heavy mirror and artwork installation | [ ] |
| 57 | `curtain-pole-installation.webp` | Curtain Pole Installation | Track, pole or tension wire fitting | [ ] |

**General Repairs** · 4 services share `subs/general-handyman.webp` today · **P1**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 58 | `door-handle-repair.webp` | Door Handle Repair | Fix loose, broken or stiff handles | [ ] |
| 59 | `lock-replacement.webp` | Lock Replacement | Change cylinder, mortice or digital locks | [ ] |
| 60 | `minor-repairs.webp` | Minor Repairs | Loose hinges, squeaky floors, small plaster patches | [ ] |
| 61 | `picture-hanging.webp` | Picture Hanging | Art, photos and gallery wall arrangement | [ ] |


### 5. Painting & Decorating — 8 files

**Interior Painting** · 4 services share `subs/interior-painting.webp` today · **P1**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 62 | `room-painting.webp` | Room Painting | Single room walls, ceiling and woodwork | [ ] |
| 63 | `whole-house-painting.webp` | Whole House Painting | Complete interior redecoration | [ ] |
| 64 | `wallpaper-installation.webp` | Wallpaper Installation | Hang paste-the-wall or traditional wallpaper | [ ] |
| 65 | `wallpaper-removal.webp` | Wallpaper Removal | Strip old paper and prep walls for paint | [ ] |

**Exterior Painting** · 4 services share `subs/exterior-painting.webp` today · **P1**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 66 | `exterior-house-painting.webp` | Exterior House Painting | Full exterior masonry, render and woodwork | [ ] |
| 67 | `fence-painting.webp` | Fence Painting | Stain or paint garden fencing | [ ] |
| 68 | `deck-painting.webp` | Deck Painting | Oil, stain or paint wooden decking | [ ] |
| 69 | `garage-painting.webp` | Garage Painting | Interior/exterior garage doors and walls | [ ] |


### 6. Carpentry — 9 files

**Custom Furniture** · 3 services share `subs/carpentry-furniture.webp` today · **P2**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 70 | `custom-shelves.webp` | Custom Shelves | Floating, alcove or floor-to-ceiling shelving | [ ] |
| 71 | `wardrobes.webp` | Wardrobes | Fitted sliding or hinged door wardrobes | [ ] |
| 72 | `cabinets.webp` | Cabinets | Kitchen, bathroom or utility cupboards | [ ] |

**Doors** · 3 services share `subs/carpentry-doors.webp` today · **P2**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 73 | `door-hanging.webp` | Door Hanging | Fit new internal or external doors | [ ] |
| 74 | `door-repair.webp` | Door Repair | Plane, adjust hinges, fix sticking doors | [ ] |
| 75 | `lock-installation.webp` | Lock Installation | Mortice, cylinder or smart lock fitting | [ ] |

**Flooring** · 3 services share `subs/carpentry-flooring.webp` today · **P2**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 76 | `laminate-flooring.webp` | Laminate Flooring | Click-lock laminate supply and fit | [ ] |
| 77 | `hardwood-flooring.webp` | Hardwood Flooring | Solid or engineered wood floor fitting | [ ] |
| 78 | `skirting-boards.webp` | Skirting Boards | Supply, fit and finish new skirting | [ ] |


### 7. Gardening & Outdoor — 11 files

**Garden Maintenance** · 4 services share `subs/garden-maintenance.webp` today · **P1**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 79 | `grass-cutting.webp` | Grass Cutting | Lawn mowing, edging and clippings removal | [ ] |
| 80 | `hedge-trimming.webp` | Hedge Trimming | Shape and reduce hedges of all sizes | [ ] |
| 81 | `weed-removal.webp` | Weed Removal | Clear weeds from beds, paths and drives | [ ] |
| 82 | `garden-clearance.webp` | Garden Clearance | Full garden tidy and green waste removal | [ ] |

**Landscaping** · 4 services share `subs/landscaping.webp` today · **P1**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 83 | `turf-installation.webp` | Turf Installation | New lawn preparation and turf laying | [ ] |
| 84 | `patio-installation.webp` | Patio Installation | Slab, porcelain or stone patio laying | [ ] |
| 85 | `decking.webp` | Decking | Timber or composite deck construction | [ ] |
| 86 | `fencing.webp` | Fencing | Panel, closeboard or post-and-rail fencing | [ ] |

**Tree Surgery** · 3 services share `subs/trees.webp` today · **P2**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 87 | `tree-pruning.webp` | Tree Pruning | Crown reduction, thinning and deadwood removal | [ ] |
| 88 | `tree-removal.webp` | Tree Removal | Sectional felling or straight drop | [ ] |
| 89 | `stump-grinding.webp` | Stump Grinding | Grind out tree stumps below ground level | [ ] |


### 8. Pest Control — 2 files to produce (6 covered 1:1)

**Rats & Mice** · 2 services share `subs/rats-mice.webp` today · **P3**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 90 | `rat-treatment.webp` | Rat Treatment | Baiting, trapping and entry point proofing | [ ] |
| 91 | `mouse-treatment.webp` | Mouse Treatment | Rapid eradication and prevention | [ ] |

*Pest Control Single-Service Subcategories (covered 1:1 by subcategory photos — no new item file needed):*
- Wasps: `wasp-nest-removal` → uses `subs/wasps.webp` ✅
- Ants: `ant-treatment` → uses `subs/ants.webp` ✅
- Cockroaches: `cockroach-treatment` → uses `subs/cockroaches.webp` ✅
- Bed Bugs: `bed-bug-treatment` → uses `subs/bed-bugs.webp` ✅
- Fleas: `flea-treatment` → uses `subs/fleas.webp` ✅
- Birds: `bird-proofing` → uses `subs/birds.webp` ✅


### 9. Appliance Services — 10 files

**Repair** · 6 services share `subs/appliance-repair.webp` today · **P1**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 92 | `washing-machine-repair.webp` | Washing Machine | Drum, pump, motor, control board faults | [ ] |
| 93 | `dishwasher-repair.webp` | Dishwasher | Drain, heating, spray arm, electronics | [ ] |
| 94 | `tumble-dryer-repair.webp` | Tumble Dryer | Heating, belt, sensor, condenser issues | [ ] |
| 95 | `oven-repair.webp` | Oven | Element, thermostat, fan, door seal faults | [ ] |
| 96 | `fridge-freezer-repair.webp` | Fridge Freezer | Cooling, defrost, compressor, seals | [ ] |
| 97 | `microwave-repair.webp` | Microwave | Magnetron, turntable, control panel | [ ] |

**Installation** · 4 services share `subs/appliance-installation.webp` today · **P1**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 98 | `washing-machine-install.webp` | Washing Machine | Plumb in, level and test new machine | [ ] |
| 99 | `dishwasher-install.webp` | Dishwasher | Connect water, waste and power | [ ] |
| 100 | `electric-cooker-install.webp` | Electric Cooker | Hardwire and commission cooker/oven | [ ] |
| 101 | `integrated-appliances.webp` | Integrated Appliances | Built-in fridge, freezer, wine cooler fitting | [ ] |


### 10. Heating & Gas — 9 files

**Boiler Services** · 3 services share `subs/boiler.webp` today · **P2**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 102 | `boiler-repair.webp` | Boiler Repair | Fault diagnosis and repair for all brands | [ ] |
| 103 | `boiler-installation.webp` | Boiler Installation | New combi, system or heat-only boiler | [ ] |
| 104 | `boiler-service.webp` | Boiler Service | Annual Gas Safe service and safety check | [ ] |

**Central Heating** · 3 services share `subs/heating-services.webp` today · **P2**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 105 | `radiator-installation.webp` | Radiator Installation | New or replacement radiator fitting | [ ] |
| 106 | `radiator-bleeding.webp` | Radiator Bleeding | Remove air from heating system | [ ] |
| 107 | `thermostat-installation.webp` | Thermostat Installation | Smart or programmable thermostat fitting | [ ] |

**Gas Safety** · 3 services share `subs/gas-services.webp` today · **P2**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 108 | `gas-safety-certificate.webp` | Gas Safety Certificate (CP12) | Landlord annual gas safety check | [ ] |
| 109 | `gas-leak-inspection.webp` | Gas Leak Inspection | Emergency leak detection and repair | [ ] |
| 110 | `cooker-installation.webp` | Gas Cooker Installation | Connect and commission gas hob/oven | [ ] |


### 11. Air Conditioning — 3 files to produce (3 covered 1:1)

**Installation** · 3 services share `subs/ac-installation.webp` today · **P2**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 111 | `ac-split-install.webp` | Split System Installation | Wall-mounted unit with outdoor condenser | [ ] |
| 112 | `ac-multi-install.webp` | Multi-Split Installation | Multiple indoor units from one outdoor | [ ] |
| 113 | `ac-ducted-install.webp` | Ducted Installation | Concealed central air conditioning | [ ] |

*Air Conditioning Single-Service Subcategories (covered 1:1 by subcategory photos — no new item file needed):*
- Repair: `ac-repair` → uses `subs/ac-repair.webp` ✅
- Servicing: `ac-service` → uses `subs/ac-servicing.webp` ✅
- Gas Recharge: `ac-gas-recharge` → uses `subs/ac-gas-recharge.webp` ✅


### 12. Roofing — 8 files

**Roof Repair** · 4 services share `subs/roof-repair.webp` today · **P1**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 114 | `roof-leak-repair.webp` | Roof Leak Repair | Trace and fix roof leaks | [ ] |
| 115 | `tile-replacement.webp` | Tile/Slate Replacement | Replace broken or missing roof tiles | [ ] |
| 116 | `flashing-repair.webp` | Lead Flashing Repair | Chimney, valley and abutment flashing | [ ] |
| 117 | `repointing.webp` | Ridge Repointing | Re-bed and point ridge tiles | [ ] |

**Roof Replacement** · 2 services share `subs/roof-replacement.webp` today · **P3**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 118 | `full-roof-replacement.webp` | Full Roof Replacement | Strip and re-cover complete roof | [ ] |
| 119 | `flat-roof.webp` | Flat Roof | EPDM, GRP or felt flat roof systems | [ ] |

**Chimney & Guttering** · 2 services share `subs/chimney-gutter.webp` today · **P3**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 120 | `chimney-repair.webp` | Chimney Repair | Repoint, flaunch, pot and cowl work | [ ] |
| 121 | `gutter-replacement.webp` | Gutter Replacement | uPVC, aluminium or cast iron gutters | [ ] |


### 13. Locksmith — 8 files to produce (1 covered 1:1)

**Lock Replacement** · 3 services share `subs/lock-replacement.webp` today · **P2**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 122 | `cylinder-change.webp` | Euro Cylinder Change | Anti-snap, 3-star security cylinders | [ ] |
| 123 | `mortice-lock-change.webp` | Mortice Lock Change | 5-lever BS3621 insurance-approved locks | [ ] |
| 124 | `smart-lock-install.webp` | Smart Lock Installation | Keyless entry with app control | [ ] |

**Door Repair** · 2 services share `subs/door-repair-locksmith.webp` today · **P3**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 125 | `door-alignment.webp` | Door Alignment | Adjust hinges, strikers and closers | [ ] |
| 126 | `door-frame-repair.webp` | Door Frame Repair | Repair split or damaged frames | [ ] |

**Security Upgrade** · 3 services share `subs/security-upgrade.webp` today · **P2**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 127 | `security-assessment.webp` | Security Assessment | Home security survey and recommendations | [ ] |
| 128 | `door-reinforcement.webp` | Door Reinforcement | London bars, hinge bolts, viewers | [ ] |
| 129 | `window-locks.webp` | Window Locks | Keyed and push-button window locks | [ ] |

*Locksmith Single-Service Subcategory (covered 1:1 by subcategory photo — no new item file needed):*
- Lockout Service: `emergency-lockout` → uses `subs/lockout-service.webp` ✅


### 14. Moving Services — 7 files

**House Move** · 2 services share `subs/house-move.webp` today · **P3**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 130 | `local-move.webp` | Local Move | Same city/town house removal | [ ] |
| 131 | `long-distance-move.webp` | Long Distance Move | UK-wide relocation service | [ ] |

**Packing** · 2 services share `subs/packing-services.webp` today · **P3**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 132 | `packing-service.webp` | Packing Service | Full or part packing with materials | [ ] |
| 133 | `unpacking-service.webp` | Unpacking Service | Unpack and organise at new home | [ ] |

**Man & Van** · 3 services share `subs/man-van.webp` today · **P2**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 134 | `single-item.webp` | Single Item | Sofa, bed, appliance or large item | [ ] |
| 135 | `student-move.webp` | Student Move | Budget move for student accommodation | [ ] |
| 136 | `furniture-transport.webp` | Furniture Transport | Delivery/collection for purchased items | [ ] |


## After delivery

1. Files go in `apps/customer/public/images/services/items/`.
2. A dev adds each shipped slug to `SHIPPED_SERVICE_ART` in
   `apps/customer/components/subcategory-icon.tsx` — files not in that
   manifest are never requested, so an unlisted file simply does nothing.
3. No `pnpm sync:images` needed — service photos are customer-app-only.
4. Check `/browse`: no two cards in one viewport should carry the same picture.

Full art direction: `docs/design-asset-guide.md`. Status tracking:
`docs/urban-assist-asset-checklist.md` §17.
