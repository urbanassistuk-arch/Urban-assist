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
| 1 | `regular-house-cleaning.webp` | Regular House Cleaning | Weekly, fortnightly or monthly maintenance cleaning | [x] |
| 2 | `deep-cleaning.webp` | Deep Cleaning | Thorough top-to-bottom clean for a fresh start | [x] |
| 3 | `end-of-tenancy-cleaning.webp` | End of Tenancy Cleaning | Guaranteed deposit-ready clean for moving out | [x] |
| 4 | `move-in-move-out-cleaning.webp` | Move-in/Move-out Cleaning | Fresh start or spotless handover for your new home | [x] |
| 5 | `spring-cleaning.webp` | Spring Cleaning | Seasonal deep refresh for the whole home | [x] |

**Kitchen Cleaning** · 4 services share `subs/kitchen-cleaning.webp` today · **P1**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 6 | `deep-kitchen-cleaning.webp` | Deep Kitchen Cleaning | Complete kitchen degrease and sanitise | [x] |
| 7 | `oven-cleaning.webp` | Oven Cleaning | Professional oven, hob and extractor valet | [x] |
| 8 | `extractor-hood-cleaning.webp` | Extractor Hood Cleaning | Filter replacement and deep degrease | [x] |
| 9 | `fridge-cleaning.webp` | Fridge Cleaning | Deep clean and sanitise fridge/freezer | [x] |

**Bathroom Cleaning** · 3 services share `subs/bathroom-cleaning.webp` today · **P2**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 10 | `bathroom-deep-clean.webp` | Bathroom Deep Clean | Full bathroom sanitise and shine | [x] |
| 11 | `limescale-removal.webp` | Limescale Removal | Specialist treatment for taps, tiles and shower screens | [x] |
| 12 | `tile-grout-cleaning.webp` | Tile & Grout Cleaning | Steam clean and restore grout lines | [x] |

**Carpet & Upholstery** · 5 services share `subs/carpet-upholstery.webp` today · **P1**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 13 | `carpet-cleaning.webp` | Carpet Cleaning | Hot water extraction for carpets and rugs | [x] |
| 14 | `rug-cleaning.webp` | Rug Cleaning | Delicate and oriental rug specialist clean | [x] |
| 15 | `sofa-cleaning.webp` | Sofa Cleaning | Fabric and leather sofa deep clean | [x] |
| 16 | `mattress-cleaning.webp` | Mattress Cleaning | Sanitise and remove stains from mattresses | [x] |
| 17 | `curtain-cleaning.webp` | Curtain Cleaning | In-situ or removal clean for curtains and blinds | [x] |

**Window Cleaning** · 4 services share `subs/window-cleaning.webp` today · **P1**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 18 | `internal-windows.webp` | Internal Windows | Streak-free clean for interior glass | [x] |
| 19 | `external-windows.webp` | External Windows | Reach-and-wash system for exterior glass | [x] |
| 20 | `conservatory-cleaning.webp` | Conservatory Cleaning | Roof and frame clean for conservatories | [x] |
| 21 | `gutter-cleaning.webp` | Gutter Cleaning | Clear debris and flush downpipes | [x] |


### 2. Plumbing — 15 files

**Repairs** · 5 services share `subs/plumbing-repairs.webp` today · **P1**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 22 | `tap-repair.webp` | Tap Repair | Fix dripping, leaking or stiff taps | [x] |
| 23 | `pipe-leak-repair.webp` | Pipe Leak Repair | Locate and repair leaking pipes | [x] |
| 24 | `toilet-repair.webp` | Toilet Repair | Fix running, leaking or blocked toilets | [x] |
| 25 | `shower-repair.webp` | Shower Repair | Fix electric, mixer or power showers | [x] |
| 26 | `sink-repair.webp` | Sink Repair | Unblock, reseal or replace kitchen/bathroom sinks | [x] |

**Installations** · 6 services share `subs/plumbing-installations.webp` today · **P1**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 27 | `tap-installation.webp` | Tap Installation | Fit new kitchen or bathroom taps | [x] |
| 28 | `toilet-installation.webp` | Toilet Installation | Supply and fit new WC suite | [x] |
| 29 | `basin-installation.webp` | Basin Installation | Fit pedestal, countertop or wall-hung basin | [x] |
| 30 | `shower-installation.webp` | Shower Installation | Electric, mixer or digital shower fitting | [x] |
| 31 | `dishwasher-installation.webp` | Dishwasher Installation | Plumb in and connect new dishwasher | [x] |
| 32 | `washing-machine-installation.webp` | Washing Machine Installation | Connect and level new washing machine | [x] |

**Emergency Plumbing** · 4 services share `subs/emergency-plumbing.webp` today · **P1**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 33 | `burst-pipe.webp` | Burst Pipe | Emergency pipe repair and water damage mitigation | [x] |
| 34 | `blocked-drain.webp` | Blocked Drain | High-pressure jetting and drain clearance | [x] |
| 35 | `overflow.webp` | Overflow | Fix overflowing tanks, cisterns or gullies | [x] |
| 36 | `water-leak.webp` | Water Leak | Trace and repair hidden water leaks | [x] |


### 3. Electrical — 13 files

**Repairs** · 4 services share `subs/electrical-repairs.webp` today · **P1**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 37 | `socket-repair.webp` | Socket Repair | Fix loose, cracked or non-working sockets | [x] |
| 38 | `light-repair.webp` | Light Repair | Fix faulty switches, fittings or circuits | [x] |
| 39 | `circuit-fault.webp` | Circuit Fault | Diagnose and repair tripping circuits | [x] |
| 40 | `fuse-box-repair.webp` | Fuse Box Repair | Repair or upgrade consumer units | [x] |

**Installations** · 6 services share `subs/electrical-installations.webp` today · **P1**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 41 | `light-fitting-installation.webp` | Light Fitting Installation | Fit pendant, spotlights, ceiling lights | [x] |
| 42 | `ceiling-fan-installation.webp` | Ceiling Fan | Supply and install ceiling fan with light | [x] |
| 43 | `smart-doorbell-installation.webp` | Smart Doorbell | Wire and configure video doorbell | [x] |
| 44 | `cctv-installation.webp` | CCTV Installation | Multi-camera security system setup | [x] |
| 45 | `ev-charger-installation.webp` | EV Charger Installation | Home EV charge point supply and fit | [x] |
| 46 | `additional-sockets.webp` | Additional Sockets | Add new power points or USB sockets | [x] |

**Testing & Certification** · 3 services share `subs/electrical-testing.webp` today · **P2**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 47 | `electrical-inspection.webp` | Electrical Inspection (EICR) | Full electrical condition report for landlords/homeowners | [x] |
| 48 | `pat-testing.webp` | PAT Testing | Portable appliance testing for businesses/landlords | [x] |
| 49 | `smoke-alarm-installation.webp` | Smoke Alarm Installation | Fit and test mains/battery smoke and heat alarms | [x] |


### 4. Handyman — 12 files

**Furniture Assembly** · 4 services share `subs/furniture-assembly.webp` today · **P1**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 50 | `ikea-furniture-assembly.webp` | IKEA Furniture Assembly | Wardrobes, beds, desks, shelving units | [x] |
| 51 | `wardrobe-assembly.webp` | Wardrobe Assembly | Sliding door, hinged or walk-in wardrobes | [x] |
| 52 | `bed-assembly.webp` | Bed Assembly | Bed frames, divans, ottoman storage beds | [x] |
| 53 | `office-furniture-assembly.webp` | Office Furniture | Desks, chairs, filing cabinets, workstations | [x] |

**Wall Mounting** · 4 services share `subs/wall-mounting.webp` today · **P1**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 54 | `tv-mounting.webp` | TV Mounting | Bracket supply and wall mount with cable management | [x] |
| 55 | `shelf-installation.webp` | Shelf Installation | Floating, bracketed or built-in shelving | [x] |
| 56 | `mirror-hanging.webp` | Mirror Hanging | Heavy mirror and artwork installation | [x] |
| 57 | `curtain-pole-installation.webp` | Curtain Pole Installation | Track, pole or tension wire fitting | [x] |

**General Repairs** · 4 services share `subs/general-handyman.webp` today · **P1**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 58 | `door-handle-repair.webp` | Door Handle Repair | Fix loose, broken or stiff handles | [x] |
| 59 | `lock-replacement.webp` | Lock Replacement | Change cylinder, mortice or digital locks | [x] |
| 60 | `minor-repairs.webp` | Minor Repairs | Loose hinges, squeaky floors, small plaster patches | [x] |
| 61 | `picture-hanging.webp` | Picture Hanging | Art, photos and gallery wall arrangement | [x] |


### 5. Painting & Decorating — 8 files

**Interior Painting** · 4 services share `subs/interior-painting.webp` today · **P1**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 62 | `room-painting.webp` | Room Painting | Single room walls, ceiling and woodwork | [x] |
| 63 | `whole-house-painting.webp` | Whole House Painting | Complete interior redecoration | [x] |
| 64 | `wallpaper-installation.webp` | Wallpaper Installation | Hang paste-the-wall or traditional wallpaper | [x] |
| 65 | `wallpaper-removal.webp` | Wallpaper Removal | Strip old paper and prep walls for paint | [x] |

**Exterior Painting** · 4 services share `subs/exterior-painting.webp` today · **P1**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 66 | `exterior-house-painting.webp` | Exterior House Painting | Full exterior masonry, render and woodwork | [x] |
| 67 | `fence-painting.webp` | Fence Painting | Stain or paint garden fencing | [x] |
| 68 | `deck-painting.webp` | Deck Painting | Oil, stain or paint wooden decking | [x] |
| 69 | `garage-painting.webp` | Garage Painting | Interior/exterior garage doors and walls | [x] |


### 6. Carpentry — 9 files

**Custom Furniture** · 3 services share `subs/carpentry-furniture.webp` today · **P2**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 70 | `custom-shelves.webp` | Custom Shelves | Floating, alcove or floor-to-ceiling shelving | [x] |
| 71 | `wardrobes.webp` | Wardrobes | Fitted sliding or hinged door wardrobes | [x] |
| 72 | `cabinets.webp` | Cabinets | Kitchen, bathroom or utility cupboards | [x] |

**Doors** · 3 services share `subs/carpentry-doors.webp` today · **P2**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 73 | `door-hanging.webp` | Door Hanging | Fit new internal or external doors | [x] |
| 74 | `door-repair.webp` | Door Repair | Plane, adjust hinges, fix sticking doors | [x] |
| 75 | `lock-installation.webp` | Lock Installation | Mortice, cylinder or smart lock fitting | [x] |

**Flooring** · 3 services share `subs/carpentry-flooring.webp` today · **P2**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 76 | `laminate-flooring.webp` | Laminate Flooring | Click-lock laminate supply and fit | [x] |
| 77 | `hardwood-flooring.webp` | Hardwood Flooring | Solid or engineered wood floor fitting | [x] |
| 78 | `skirting-boards.webp` | Skirting Boards | Supply, fit and finish new skirting | [x] |


### 7. Gardening & Outdoor — 11 files

**Garden Maintenance** · 4 services share `subs/garden-maintenance.webp` today · **P1**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 79 | `grass-cutting.webp` | Grass Cutting | Lawn mowing, edging and clippings removal | [x] |
| 80 | `hedge-trimming.webp` | Hedge Trimming | Shape and reduce hedges of all sizes | [x] |
| 81 | `weed-removal.webp` | Weed Removal | Clear weeds from beds, paths and drives | [x] |
| 82 | `garden-clearance.webp` | Garden Clearance | Full garden tidy and green waste removal | [x] |

**Landscaping** · 4 services share `subs/landscaping.webp` today · **P1**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 83 | `turf-installation.webp` | Turf Installation | New lawn preparation and turf laying | [x] |
| 84 | `patio-installation.webp` | Patio Installation | Slab, porcelain or stone patio laying | [x] |
| 85 | `decking.webp` | Decking | Timber or composite deck construction | [x] |
| 86 | `fencing.webp` | Fencing | Panel, closeboard or post-and-rail fencing | [x] |

**Tree Surgery** · 3 services share `subs/trees.webp` today · **P2**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 87 | `tree-pruning.webp` | Tree Pruning | Crown reduction, thinning and deadwood removal | [x] |
| 88 | `tree-removal.webp` | Tree Removal | Sectional felling or straight drop | [x] |
| 89 | `stump-grinding.webp` | Stump Grinding | Grind out tree stumps below ground level | [x] |


### 8. Pest Control — 2 files to produce (6 covered 1:1)

**Rats & Mice** · 2 services share `subs/rats-mice.webp` today · **P3**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 90 | `rat-treatment.webp` | Rat Treatment | Baiting, trapping and entry point proofing | [x] |
| 91 | `mouse-treatment.webp` | Mouse Treatment | Rapid eradication and prevention | [x] |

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
| 92 | `washing-machine-repair.webp` | Washing Machine | Drum, pump, motor, control board faults | [x] |
| 93 | `dishwasher-repair.webp` | Dishwasher | Drain, heating, spray arm, electronics | [x] |
| 94 | `tumble-dryer-repair.webp` | Tumble Dryer | Heating, belt, sensor, condenser issues | [x] |
| 95 | `oven-repair.webp` | Oven | Element, thermostat, fan, door seal faults | [x] |
| 96 | `fridge-freezer-repair.webp` | Fridge Freezer | Cooling, defrost, compressor, seals | [x] |
| 97 | `microwave-repair.webp` | Microwave | Magnetron, turntable, control panel | [x] |

**Installation** · 4 services share `subs/appliance-installation.webp` today · **P1**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 98 | `washing-machine-install.webp` | Washing Machine | Plumb in, level and test new machine | [x] |
| 99 | `dishwasher-install.webp` | Dishwasher | Connect water, waste and power | [x] |
| 100 | `electric-cooker-install.webp` | Electric Cooker | Hardwire and commission cooker/oven | [x] |
| 101 | `integrated-appliances.webp` | Integrated Appliances | Built-in fridge, freezer, wine cooler fitting | [x] |


### 10. Heating & Gas — 9 files

**Boiler Services** · 3 services share `subs/boiler.webp` today · **P2**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 102 | `boiler-repair.webp` | Boiler Repair | Fault diagnosis and repair for all brands | [x] |
| 103 | `boiler-installation.webp` | Boiler Installation | New combi, system or heat-only boiler | [x] |
| 104 | `boiler-service.webp` | Boiler Service | Annual Gas Safe service and safety check | [x] |

**Central Heating** · 3 services share `subs/heating-services.webp` today · **P2**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 105 | `radiator-installation.webp` | Radiator Installation | New or replacement radiator fitting | [x] |
| 106 | `radiator-bleeding.webp` | Radiator Bleeding | Remove air from heating system | [x] |
| 107 | `thermostat-installation.webp` | Thermostat Installation | Smart or programmable thermostat fitting | [x] |

**Gas Safety** · 3 services share `subs/gas-services.webp` today · **P2**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 108 | `gas-safety-certificate.webp` | Gas Safety Certificate (CP12) | Landlord annual gas safety check | [x] |
| 109 | `gas-leak-inspection.webp` | Gas Leak Inspection | Emergency leak detection and repair | [x] |
| 110 | `cooker-installation.webp` | Gas Cooker Installation | Connect and commission gas hob/oven | [x] |


### 11. Air Conditioning — 3 files to produce (3 covered 1:1)

**Installation** · 3 services share `subs/ac-installation.webp` today · **P2**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 111 | `ac-split-install.webp` | Split System Installation | Wall-mounted unit with outdoor condenser | [x] |
| 112 | `ac-multi-install.webp` | Multi-Split Installation | Multiple indoor units from one outdoor | [x] |
| 113 | `ac-ducted-install.webp` | Ducted Installation | Concealed central air conditioning | [x] |

*Air Conditioning Single-Service Subcategories (covered 1:1 by subcategory photos — no new item file needed):*
- Repair: `ac-repair` → uses `subs/ac-repair.webp` ✅
- Servicing: `ac-service` → uses `subs/ac-servicing.webp` ✅
- Gas Recharge: `ac-gas-recharge` → uses `subs/ac-gas-recharge.webp` ✅


### 12. Roofing — 8 files

**Roof Repair** · 4 services share `subs/roof-repair.webp` today · **P1**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 114 | `roof-leak-repair.webp` | Roof Leak Repair | Trace and fix roof leaks | [x] |
| 115 | `tile-replacement.webp` | Tile/Slate Replacement | Replace broken or missing roof tiles | [x] |
| 116 | `flashing-repair.webp` | Lead Flashing Repair | Chimney, valley and abutment flashing | [x] |
| 117 | `repointing.webp` | Ridge Repointing | Re-bed and point ridge tiles | [x] |

**Roof Replacement** · 2 services share `subs/roof-replacement.webp` today · **P3**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 118 | `full-roof-replacement.webp` | Full Roof Replacement | Strip and re-cover complete roof | [x] |
| 119 | `flat-roof.webp` | Flat Roof | EPDM, GRP or felt flat roof systems | [x] |

**Chimney & Guttering** · 2 services share `subs/chimney-gutter.webp` today · **P3**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 120 | `chimney-repair.webp` | Chimney Repair | Repoint, flaunch, pot and cowl work | [x] |
| 121 | `gutter-replacement.webp` | Gutter Replacement | uPVC, aluminium or cast iron gutters | [x] |


### 13. Locksmith — 8 files to produce (1 covered 1:1)

**Lock Replacement** · 3 services share `subs/lock-replacement.webp` today · **P2**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 122 | `cylinder-change.webp` | Euro Cylinder Change | Anti-snap, 3-star security cylinders | [x] |
| 123 | `mortice-lock-change.webp` | Mortice Lock Change | 5-lever BS3621 insurance-approved locks | [x] |
| 124 | `smart-lock-install.webp` | Smart Lock Installation | Keyless entry with app control | [x] |

**Door Repair** · 2 services share `subs/door-repair-locksmith.webp` today · **P3**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 125 | `door-alignment.webp` | Door Alignment | Adjust hinges, strikers and closers | [x] |
| 126 | `door-frame-repair.webp` | Door Frame Repair | Repair split or damaged frames | [x] |

**Security Upgrade** · 3 services share `subs/security-upgrade.webp` today · **P2**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 127 | `security-assessment.webp` | Security Assessment | Home security survey and recommendations | [x] |
| 128 | `door-reinforcement.webp` | Door Reinforcement | London bars, hinge bolts, viewers | [x] |
| 129 | `window-locks.webp` | Window Locks | Keyed and push-button window locks | [x] |

*Locksmith Single-Service Subcategory (covered 1:1 by subcategory photo — no new item file needed):*
- Lockout Service: `emergency-lockout` → uses `subs/lockout-service.webp` ✅


### 14. Moving Services — 7 files

**House Move** · 2 services share `subs/house-move.webp` today · **P3**

| # | Filename | Service | Scene must show | Status |
| ---: | --- | --- | --- | :---: |
| 130 | `local-move.webp` | Local Move | Same city/town house removal | [x] |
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
