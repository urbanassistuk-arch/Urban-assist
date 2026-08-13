-- UK benchmark catalogue prices (docs/ganesh/uk_service_price_catalogue_2026.csv,
-- normalized per docs/ganesh/"UK Service Pricing Normalization Rules.md").
--
-- Conventions: UK baseline outside London/South East, VAT-exclusive, open-ended
-- "+" ceilings truncated to the stated figure. Hourly benchmarks stored as a
-- typical 2-4 hour visit; per-unit benchmarks stored as a typical domestic job
-- (quantity in the row comment). Rows marked J are judgment calls where the CSV
-- has no direct entry -- each names its anchor band.
--
-- Generated from a slug -> price map validated against the live catalog:
-- all 146 active SKUs covered, slugs globally unique.

update public.service_skus s
set min_price_pence = v.min_p,
    max_price_pence = v.max_p
from (values
  ('regular-house-cleaning',       3000, 12000), -- hourly £15-£30 x 2-4h visit
  ('deep-cleaning',                9500, 55000),
  ('end-of-tenancy-cleaning',      10000, 35000),
  ('move-in-move-out-cleaning',    10000, 40000),
  ('spring-cleaning',              15000, 55000),
  ('deep-kitchen-cleaning',        7000, 15000),
  ('oven-cleaning',                3000, 13000),
  ('extractor-hood-cleaning',      3000, 10000),
  ('fridge-cleaning',              1000, 3500),
  ('bathroom-deep-clean',          5000, 10000),
  ('limescale-removal',            4000, 12000),
  ('tile-grout-cleaning',          5000, 15000), -- fixed-job minimum alternative in source
  ('carpet-cleaning',              2000, 10000), -- per room
  ('rug-cleaning',                 2500, 10000),
  ('sofa-cleaning',                5000, 15000),
  ('mattress-cleaning',            1800, 6500),
  ('curtain-cleaning',             1500, 6000),
  ('internal-windows',             2000, 6000),
  ('external-windows',             2000, 6000),
  ('conservatory-cleaning',        5000, 20000),
  ('gutter-cleaning',              7500, 20000),
  ('tap-repair',                   5000, 12000),
  ('pipe-leak-repair',             10000, 25000),
  ('toilet-repair',                6000, 18000),
  ('shower-repair',                8000, 25000),
  ('sink-repair',                  6000, 18000),
  ('tap-installation',             8000, 15000),
  ('toilet-installation',          15000, 35000),
  ('basin-installation',           15000, 40000),
  ('shower-installation',          30000, 80000),
  ('dishwasher-installation',      5000, 12000),
  ('washing-machine-installation', 5000, 12000),
  ('burst-pipe',                   20000, 60000),
  ('blocked-drain',                6000, 25000),
  ('overflow',                     6000, 18000),
  ('water-leak',                   10000, 30000),
  ('socket-repair',                6000, 12000),
  ('light-repair',                 6000, 15000),
  ('circuit-fault',                10000, 35000),
  ('fuse-box-repair',              15000, 50000),
  ('light-fitting-installation',   7000, 15000),
  ('ceiling-fan-installation',     10000, 30000),
  ('smart-doorbell-installation',  8000, 20000),
  ('cctv-installation',            40000, 150000),
  ('ev-charger-installation',      80000, 150000),
  ('additional-sockets',           12000, 25000),
  ('electrical-inspection',        15000, 30000),
  ('pat-testing',                  4000, 10000), -- J: £40-£60 min charge to ~30 items at £1-£3
  ('smoke-alarm-installation',     8000, 18000),
  ('ikea-furniture-assembly',      4000, 12000),
  ('wardrobe-assembly',            8000, 25000),
  ('bed-assembly',                 5000, 15000),
  ('office-furniture-assembly',    5000, 25000),
  ('tv-mounting',                  5000, 12000),
  ('shelf-installation',           4000, 8000),
  ('mirror-hanging',               3000, 8000),
  ('curtain-pole-installation',    4000, 9000),
  ('door-handle-repair',           4000, 10000),
  ('lock-replacement',             6000, 13000), -- standard internal lock (handyman scope)
  ('minor-repairs',                6000, 20000), -- hourly £30-£50 x 2-4h
  ('picture-hanging',              3000, 6000),
  ('room-painting',                25000, 100000),
  ('whole-house-painting',         200000, 750000),
  ('wallpaper-installation',       30000, 52500), -- per room labour
  ('wallpaper-removal',            25000, 35000), -- per room
  ('exterior-house-painting',      110000, 250000),
  ('fence-painting',               15000, 60000),
  ('deck-painting',                20000, 80000),
  ('garage-painting',              40000, 150000),
  ('custom-shelves',               15000, 40000), -- per bay
  ('wardrobes',                    120000, 950000), -- quote-led
  ('cabinets',                     70000, 450000), -- quote-led
  ('door-hanging',                 12000, 25000),
  ('door-repair',                  6000, 25000),
  ('lock-installation',            6000, 18000), -- labour plus lock
  ('laminate-flooring',            50000, 200000), -- fixed-project alternative in source
  ('hardwood-flooring',            70000, 160000), -- J: £35-£80/m2 labour x ~20m2 room
  ('skirting-boards',              12000, 48000), -- J: £8-£32/m x ~15m room
  ('grass-cutting',                2000, 5000),
  ('hedge-trimming',               4000, 15000),
  ('weed-removal',                 7500, 25000), -- fixed-job alternative in source
  ('garden-clearance',             12500, 60000),
  ('turf-installation',            52000, 100000), -- J: £13-£25/m2 x ~40m2 lawn
  ('patio-installation',           160000, 300000), -- J: £80-£150/m2 x ~20m2 patio
  ('decking',                      120000, 375000), -- J: £80-£250/m2 x ~15m2 deck
  ('fencing',                      50000, 150000), -- J: £50-£150/m x ~10m run
  ('tree-pruning',                 10000, 50000),
  ('tree-removal',                 30000, 200000),
  ('stump-grinding',               10000, 40000),
  ('rat-treatment',                12000, 30000),
  ('mouse-treatment',              12000, 30000),
  ('wasp-nest-removal',            7500, 15000),
  ('ant-treatment',                9000, 20000),
  ('cockroach-treatment',          10000, 45000),
  ('bed-bug-treatment',            10000, 150000), -- chemical to heat treatment span
  ('flea-treatment',               8000, 28000),
  ('bird-proofing',                10000, 50000),
  ('washing-machine-repair',       7000, 40000),
  ('dishwasher-repair',            11500, 30000),
  ('tumble-dryer-repair',          5000, 40000),
  ('oven-repair',                  5000, 30000),
  ('fridge-freezer-repair',        6000, 40000),
  ('microwave-repair',             6000, 20000),
  ('washing-machine-install',      2500, 12000),
  ('dishwasher-install',           2500, 12000),
  ('electric-cooker-install',      8500, 18000), -- rounded from £84-£179
  ('integrated-appliances',        12000, 25000), -- rounded from £119-£250
  ('boiler-repair',                12000, 75000),
  ('boiler-installation',          120000, 550000), -- supply and fit
  ('boiler-service',               8000, 12000),
  ('radiator-installation',        15000, 35000),
  ('radiator-bleeding',            8000, 15000),
  ('thermostat-installation',      10000, 30000),
  ('gas-safety-certificate',       6000, 9000),
  ('gas-leak-inspection',          10000, 30000),
  ('cooker-installation',          15000, 25000),
  ('ac-split-install',             100000, 250000), -- single-room split baseline
  ('ac-multi-install',             250000, 500000), -- J: multi-room extrapolation, quote-led
  ('ac-ducted-install',            400000, 1000000), -- J: highest tier per research, quote-led
  ('ac-repair',                    10000, 50000),
  ('ac-service',                   10000, 25000),
  ('ac-gas-recharge',              6000, 12000),
  ('roof-leak-repair',             15000, 100000), -- J: within roof-repair £150-£1500 band
  ('tile-replacement',             15000, 50000), -- J: within roof-repair band
  ('flashing-repair',              20000, 80000), -- J: within roof-repair band
  ('repointing',                   30000, 120000), -- J: within roof-repair band
  ('full-roof-replacement',        700000, 1900000),
  ('flat-roof',                    280000, 750000),
  ('chimney-repair',               20000, 150000),
  ('gutter-replacement',           65000, 150000),
  ('emergency-lockout',            9000, 25000),
  ('cylinder-change',              9000, 17500), -- lock replacement benchmark
  ('mortice-lock-change',          10000, 20000), -- J: mortice labour above cylinder swap
  ('smart-lock-install',           15000, 40000), -- J: within security-upgrade band plus device
  ('door-alignment',               8000, 20000), -- J: within locksmith door-repair £80-£300
  ('door-frame-repair',            10000, 30000), -- J: within locksmith door-repair band
  ('door-reinforcement',           15000, 40000), -- J: within security-upgrade £150-£600
  ('security-assessment',          5000, 15000), -- J: survey visit, often credited to works
  ('window-locks',                 8000, 25000), -- J: within security-upgrade band
  ('local-move',                   40000, 110000),
  ('long-distance-move',           80000, 300000),
  ('packing-service',              20000, 40000),
  ('unpacking-service',            15000, 40000),
  ('single-item',                  8000, 30000),
  ('student-move',                 15000, 50000),
  ('furniture-transport',          10000, 40000)  -- J: man-and-van scope between single item and student move
) as v(slug, min_p, max_p)
where s.slug = v.slug;

-- Category cards show a price span; roll it up from the freshly priced SKUs.
update public.service_categories c
set min_price_pence = agg.min_p,
    max_price_pence = agg.max_p
from (
  select sub.category_id, min(k.min_price_pence) as min_p, max(k.max_price_pence) as max_p
  from public.service_skus k
  join public.service_subcategories sub on sub.id = k.subcategory_id
  where k.is_active
  group by sub.category_id
) agg
where agg.category_id = c.id;
