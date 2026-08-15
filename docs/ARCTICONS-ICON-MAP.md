# Urban Assist — Complete Icon Audit & Arcticons Mapping Plan

This document provides an exhaustive inventory of all icons used across the Urban Assist codebase (`apps/customer`, `apps/provider`, `apps/admin`, `packages/ui`), maps them to high-fidelity monochromatic line alternatives from the open-source [Arcticons](https://github.com/Arcticons-Team/Arcticons) icon library (`icons/black/*.svg`), and details the architectural rationale, visual reasoning, and implementation roadmap.

---

## 1. Executive Summary & Iconography Strategy

### 1.1 Context & Problem Statement
Currently, Urban Assist employs a mixed iconography approach:
- **Top-level Category Badges**: High-fidelity circular photo/rendered badges (`/images/services/*.webp`).
- **Subcategories (~48 items)**: Historically fell back to a small set of generic `lucide-react` glyphs (e.g., `Wrench`, `Settings`, `PenTool`, `Sparkles`), creating repetitive visual noise where distinct trades (e.g., Oven Cleaning vs End-of-Tenancy, or Door Hanging vs Flooring) shared identical generic glyphs.
- **UI Chrome & Navigation**: Standard `lucide-react` 24×24 icons.

### 1.2 The Arcticons Opportunity
[Arcticons](https://github.com/Arcticons-Team/Arcticons) (CC BY-SA 4.0) offers over 14,000 handcrafted stroke-based monochromatic line icons constructed on a uniform **48×48 coordinate grid**. 
Its expansive vocabulary includes dedicated domain icons for domestic trades, appliances, tools, pest species, furnishings, vehicles, and building components that do not exist in general-purpose web icon sets.

### 1.3 Multi-Tier Icon Hierarchy
To maintain optimal UX, performance, and accessibility, Urban Assist enforces a strict 4-tier visual hierarchy:

```
┌────────────────────────────────────────────────────────────────────────┐
│ TIER 1: Category Hero Badges                                           │
│ Circular photographic & 3D badge art (480×480 WebP)                   │
│ Surface: Homepage grids, category discovery cards                       │
├────────────────────────────────────────────────────────────────────────┤
│ TIER 2: Subcategory & Service Icons (Arcticons Domain Line Art)         │
│ Monochromatic stroke icons on 48×48 grid, rendered via ArcticonIcon    │
│ Fallback: Subcategory WebP art → Arcticons SVG path → Lucide generic   │
├────────────────────────────────────────────────────────────────────────┤
│ TIER 3: Trust Pillars & Domain Cards (Arcticons / Lucide Hybrid)       │
│ Upfront pricing, verified pros, guarantee, deposit-free booking        │
├────────────────────────────────────────────────────────────────────────┤
│ TIER 4: Micro-Chrome & Form Controls (Lucide React)                    │
│ 16-20px interactive controls: Chevrons, Close (X), Check, Spinners,   │
│ Search loupe, Filter sliders, Quantity +/-                             │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Complete Inventory of Current Icons in Urban Assist

### 2.1 Core Category & Subcategory Glyphs (`apps/customer/lib/services-data.ts`)
| Icon String | Lucide Component | Current Category / Subcategory Usage |
|---|---|---|
| `sparkles` | `Sparkles` | Cleaning Services, Home/Kitchen/Bathroom/Window Cleaning, Catalog badge |
| `brush` | `Brush` | Carpet & Upholstery, Exterior Painting |
| `wrench` | `Wrench` | Plumbing, Plumbing Repairs, AC Repair |
| `settings` | `Settings` | Plumbing Installations, Electrical Installations, Appliance Repair/Install, AC Servicing |
| `flame` | `Flame` | Emergency Plumbing, Heating & Gas, Boiler Services, Central Heating |
| `zap` | `Zap` | Electrical, Electrical Repairs |
| `shield` | `Shield` | Electrical Testing, Gas Safety, Security Upgrades, KYC, Trust badge |
| `hammer` | `Hammer` | Handyman, General Repairs |
| `tool` | `PenTool` | Carpentry, Custom Furniture, Furniture Assembly |
| `home` / `house` | `Home` | Roofing, Roof Repair/Replacement, Wall Mounting, Door Repair |
| `paintbrush` | `Paintbrush` | Painting & Decorating, Interior Painting |
| `tree-pine` / `leaf` | `TreePine` | Gardening & Outdoor, Garden Maintenance, Tree Surgery |
| `shovel` | `Shovel` | Landscaping |
| `bug` | `Bug` | Pest Control, Rats/Mice, Wasps, Ants, Cockroaches, Bed Bugs, Fleas, Birds |
| `key` / `lock` | `Key`, `KeyRound` | Locksmith, Lockout Service, Lock Replacement |
| `truck` | `Truck` | Moving Services, House Move, Man & Van |
| `box` | `Box` | Packing Services |
| `factory` | `Factory` | Carpentry Flooring |
| `snowflake` | `Snowflake` | Air Conditioning, AC Installation |
| `droplets` | `Droplets` | AC Gas Recharge |

---

### 2.2 Navigation & UI Chrome Icons Across Apps
| Area / File | Current Lucide Icon | Functional Purpose |
|---|---|---|
| **Customer Bottom Nav** (`apps/customer/app/(dashboard)/layout.tsx`) | `Home`, `Sparkles`, `CalendarClock`, `MessageSquare`, `UserRound` | Primary tab navigation: Home, Services, Bookings, Messages, Account |
| **Site Header & Search** (`site-header.tsx`, `service-search.tsx`) | `MapPin`, `ChevronDown`, `Search`, `Grid3X3`, `ShoppingCart` | Postcode selector, global service search, full directory button, cart badge |
| **Hero & Trust Bands** (`hero.tsx`, `why-us.tsx`, `services/page.tsx`) | `BadgePercent`, `ShieldCheck`, `BadgePoundSterling`, `CalendarCheck`, `Star`, `BadgeCheck` | Value props: Upfront pricing, vetted pros, flexible cancellation, reviews |
| **Account & Profile** (`account-client.tsx`, `address-form.tsx`) | `User`, `Gift`, `MapPin`, `Heart`, `Shield`, `Plus`, `CreditCard`, `Tag`, `ChevronRight`, `LogOut`, `Bell`, `CalendarDays`, `Briefcase` | Customer settings, saved addresses, payment methods, referrals, favorites |
| **Booking Flow & Detail** (`book-flow.tsx`, `booking-detail.tsx`, `cart/page.tsx`) | `CreditCard`, `Banknote`, `MapPin`, `Plus`, `Minus`, `CheckCircle2`, `XCircle`, `Clock`, `Trash2`, `Receipt`, `ShoppingBag`, `Phone`, `AlertOctagon` | Service booking steps, payment selection (Stripe card vs cash), timer, booking summary |
| **Referrals & Promo** (`referral-client.tsx`, `promo-banner.tsx`, `promo-carousel.tsx`) | `Gift`, `Copy`, `Check`, `Share2`, `Mail`, `MessageCircle`, `Tag`, `ArrowRight`, `ChevronLeft`, `ChevronRight` | Promo code copy feedback, social share targets, discount banners |
| **Provider App Shell** (`apps/provider/app/(app)/layout.tsx`) | `Briefcase`, `CalendarDays`, `Wallet`, `Settings`, `UserRound` | Provider tabs: Requests/Jobs, Schedule, Earnings, My Services, Account |
| **Provider Operations** (`schedule/page.tsx`, `jobs-list.tsx`, `performance-view.tsx`) | `Clock`, `Coffee`, `History`, `TrendingUp`, `AlertTriangle`, `Printer`, `Eye`, `LifeBuoy`, `Camera`, `UploadCloud` | Availability breaks, job timers, weekly revenue trend, dispute alerts, receipt print |
| **Admin Operations** (`apps/admin/components/nav-sections.ts`) | `LayoutDashboard`, `Briefcase`, `CalendarDays`, `LayoutGrid`, `Users`, `UserRound`, `ShieldCheck`, `GraduationCap`, `Wallet`, `Percent`, `Tag`, `ScrollText`, `TicketCheck`, `BarChart3` | Admin nav: Bookings, Dispatch, Providers, KYC Review, Training, Financials, Audits, Analytics |

---

## 3. Comprehensive Arcticons Alternatives & Deep Visual Reasoning

### 3.1 Taxonomy Part A: 14 Service Categories & 48 Subcategories
This table details the exact Arcticons counterpart for every subcategory in Urban Assist, with visual rationale for UK domestic services.

| Category Slug | Subcategory Slug | Current Lucide Icon | Proposed Arcticons Symbol (`icons/black/*.svg`) | Deep Visual Reasoning & UK Service Context |
|---|---|---|---|---|
| **`cleaning`** | `home-cleaning` | `Sparkles` | `cleaner` / `emoji_house_with_garden` | A spray bottle + dusting rag silhouette immediately conveys domestic general cleaning over abstract magic sparkles. |
| | `kitchen-cleaning` | `Sparkles` | `emoji_sponge` / `sink` | A contoured scrubbing sponge with bubble motifs matches oven/sink degreasing far better than generic sparkles. |
| | `bathroom-cleaning` | `Sparkles` | `bathtub` (`emoji_bathtub`) | Roll-top tub and showerhead cleanly signals deep sanitary descaling, tile scrub, and bathroom valeting. |
| | `carpet-upholstery` | `Brush` | `couch` (`emoji_couch_and_lamp`) | Standard 2-seater sofa line art directly communicates living room fabric, upholstery, and carpet steam extraction. |
| | `window-cleaning` | `Sparkles` | `emoji_window` / `cleaner` | 4-pane window frame with squeegee streak highlights reach-and-wash and interior glass polishing. |
| **`plumbing`** | `plumbing-repairs` | `Wrench` | `hammer-wrench` (`emoji_hammer_and_wrench`) | Crossed adjustable wrench and hammer signals active pipe maintenance, tap fixing, and leak troubleshooting. |
| | `plumbing-installations` | `Settings` | `emoji_faucet` / `bathtub` | Modern gooseneck tap with mixer lever explicitly depicts sanitaryware installation over generic industrial gear cogs. |
| | `emergency-plumbing` | `Flame` | `droplet` (`emoji_droplet`) | Bold water droplet with splash ring conveys burst pipes, uncontainable leaks, and rapid water isolation. |
| **`electrical`** | `electrical-repairs` | `Zap` | `screwdriver` (`emoji_screwdriver`) | Insulated electrician's screwdriver depicts socket rewiring, fuse replacement, and switchboard fault repair. |
| | `electrical-installations` | `Settings` | `plug` (`emoji_electric_plug`) | 3-pin plug and socket geometry communicates lighting, EV chargers, and new power point additions. |
| | `electrical-testing` | `Shield` | `shield` / `cert` | Calibrated shield motif reinforces statutory EICR condition reports and PAT safety compliance. |
| **`handyman`** | `furniture-assembly` | `PenTool` | `chair` (`emoji_chair`) / `bed` (`emoji_bed`) | Minimalist modern chair outline immediately triggers flat-pack IKEA assembly and living room furnishing. |
| | `wall-mounting` | `Home` | `ladder` (`emoji_ladder`) | Stepladder silhouette cleanly represents hanging heavy mirrors, TV brackets, curtain poles, and high fixtures. |
| | `general-handyman` | `Hammer` | `toolbox` / `hammer` | Classic cantilever toolbox with handle conveys odd jobs, hinge adjustments, and general multi-trade fixes. |
| **`painting`** | `interior-painting` | `Paintbrush` | `palette` (`emoji_artist_palette`) | Artist paint palette with colour wells represents interior room colour selection, feature walls, and wallpapering. |
| | `exterior-painting` | `Brush` | `ladder` / `palette` | Tall extension ladder beside wall line evokes masonry weatherproofing, exterior render, and fence staining. |
| **`carpentry`** | `carpentry-furniture` | `PenTool` | `saw` (`emoji_carpentry_saw`) | Traditional hand saw with tooth edge communicates bespoke joinery, timber cutting, and custom alcove shelving. |
| | `carpentry-doors` | `Home` | `emoji_door` / `saw` | Panelled interior door with handle hardware distinguishes door hanging/planing from generic house icons. |
| | `carpentry-flooring` | `Factory` | `hammer` / `emoji_brick` | Precision block mallet and tongue-and-groove boards represent laminate, engineered oak, and parquet fitting. |
| **`gardening`** | `garden-maintenance` | `TreePine` | `plant` (`emoji_potted_plant`) | Potted foliage and budding leaf cleanly signals regular lawn mowing, hedge trimming, and border weeding. |
| | `landscaping` | `Shovel` | `shovel` / `emoji_brick` | Square-blade trenching spade represents patio excavation, porcelain paving, and turf bed preparation. |
| | `trees` | `TreePine` | `tree` (`emoji_evergreen_tree`) / `axe` | Mature tree silhouette with branching crown denotes arboriculture, crown thinning, and tree felling. |
| **`pest-control`** | `rats-mice` | `Bug` | `emoji_rat` / `emoji_mouse_face` | Rodent profile distinguishes rodent baiting and proofing from general insect sprays. |
| | `wasps` | `Bug` | `emoji_bee` / `bug` | Striated winged insect represents wasp nest eradication and roofline powder injection. |
| | `ants` | `Bug` | `emoji_ant` / `bug` | Segmented ant outline targets ground-level pavement ant and garden nest treatments. |
| | `cockroaches` | `Bug` | `bug` / `emoji_cockroach` | Oval beetle/cockroach carapace identifies nocturnal domestic infestation treatments. |
| | `bed-bugs` | `Bug` | `bed` (`emoji_bed`) / `bug` | Bed frame with micro-pest accent targets mattress heat treatment and chemical eradication. |
| | `fleas` | `Bug` | `bug` / `droplet` | Fogger spray droplet + insect marks domestic pet flea fumigation. |
| | `birds` | `Bug` | `emoji_bird` / `emoji_dove` | Perched bird outline targets solar panel bird netting and anti-roost spike installations. |
| **`appliance-repair`** | `appliance-repair` | `Settings` | `gear` (`emoji_gear`) | Precision mechanical cog denotes motor diagnostic, drum bearing replacement, and pump repairs. |
| | `appliance-installation` | `Settings` | `plug` (`emoji_electric_plug`) | Plug connector and hose clamp denotes cold-water plumbing and hardwired cooker commissioning. |
| **`heating-gas`** | `boiler` | `Flame` | `fire` (`emoji_fire`) | Clean dual-tongue flame communicates gas combustion, burner diagnostics, and combi boiler valeting. |
| | `heating-services` | `Flame` | `thermostat` / `radiator` | Wall dial thermostat with temperature ticks represents central heating zoning and radiator bleeding. |
| | `gas-services` | `Shield` | `shield` / `fire` | Shield encircling flame symbolises Gas Safe registered CP12 landlord certificates and flue gas testing. |
| **`air-conditioning`** | `ac-installation` | `Snowflake` | `snowflake` (`emoji_snowflake`) | Six-fold symmetrical ice crystal denotes split-system cooling, heat pumps, and wall-mounted units. |
| | `ac-repair` | `Wrench` | `screwdriver` / `snowflake` | Precision screwdriver across cooling lines marks PCB capacitor and fan motor replacements. |
| | `ac-servicing` | `Settings` | `snowflake` / `cleaner` | Snowflake with air current contours signals coil sanitisation and antibacterial filter cleaning. |
| | `ac-gas-recharge` | `Droplets` | `droplet` (`emoji_droplet`) | Pressurised liquid droplet marks R32/R410A refrigerant recovery and vacuum leak testing. |
| **`roofing`** | `roof-repair` | `Home` | `ladder` / `home` | Pitched roofline with ladder access marks missing slates, slipped tiles, and lead flashing repair. |
| | `roof-replacement` | `Home` | `home` (`emoji_house_with_garden`) | Solid structural house profile represents full timber re-battening and new tile coverage. |
| | `chimney-gutter` | `Home` | `droplet` / `pipe` | Downpipe channel and water flow marks gutter vacuuming, uPVC hopper replacement, and chimney flaunching. |
| **`locksmith`** | `lockout-service` | `Key` | `lock-open` (`emoji_lock_open`) | Released padlock shackle clearly conveys 24/7 non-destructive emergency door opening. |
| | `lock-replacement` | `Key` | `lock` / `key` | Secure euro-cylinder body and keyhole signals BS3621 anti-snap lock upgrades. |
| | `door-repair-locksmith` | `Home` | `emoji_door` / `hammer` | Door leaf with hinge alignment marks frame mortice fixes, dropped door adjustments, and strike plates. |
| | `security-upgrade` | `Shield` | `shield` / `lock` | Heavy-duty lock enclosed in shield denotes London bars, sash jammers, and multi-point security. |
| **`moving-services`** | `house-move` | `Truck` | `truck` (`emoji_articulated_lorry`) | Luton van / removal lorry profile signals full home packing, furniture transit, and domestic relocation. |
| | `packing-services` | `Box` | `package` (`emoji_package`) | Isometric tape-sealed cardboard box marks packing supplies, bubble wrapping, and fragile packing. |
| | `man-van` | `Truck` | `truck` / `package` | Single-axle transit van communicates student moves, sofa transport, and marketplace collections. |

---

### 3.2 Part B: Trust Signals & Value Propositions
| Feature / Claim | Current Lucide Icon | Proposed Arcticons Alternative | Reasoning & Semantic Fit |
|---|---|---|---|
| **Upfront Pricing** | `BadgePoundSterling` / `PoundSterling` | `emoji_coin` / `emoji_banknote` | Clean geometric British currency coin reinforces transparent fixed rates with no hidden callout charges. |
| **Verified & Insured Pros** | `ShieldCheck` / `BadgeCheck` | `shield` (with check insert) | Solid 48×48 shield perimeter gives prominent visual weight on trust banners and provider profile headers. |
| **Flexible Booking** | `CalendarCheck` / `CalendarCheck2` | `emoji_calendar` / `clock` | Calendar grid with tick mark communicates guaranteed slot selection and free cancellation. |
| **Customer Ratings** | `Star` | `emoji_star` (custom fill/stroke) | Crisp 5-point star geometry maintaining 100% vector alignment with rating averages. |
| **Deposit Protection** | `Lock` | `lock` | High-security padlock shackle denotes Stripe escrow protection and post-job payment release. |
| **24/7 Support** | `LifeBuoy` | `lifebuoy` / `chat` | Marine-style ring buoy symbolizes immediate customer escalation and UK dispute resolution. |

---

### 3.3 Part C: Navigation & Customer Dashboard
| Navigation Item | Current Lucide Icon | Proposed Arcticons Alternative | Context & Sizing Rule |
|---|---|---|---|
| **Home Tab** | `Home` | `home` | 24px bottom nav icon, strokeWidth 2.2 for sharp rendering on retina mobile displays. |
| **Services Tab** | `Sparkles` | `toolbox` / `category_grid` | Replaces magical sparkles with professional domestic toolkit silhouette. |
| **Bookings Tab** | `CalendarClock` | `emoji_calendar` | Clean monthly calendar leaf with date indicator. |
| **Chat / Messages** | `MessageSquare` | `emoji_speech_balloon` | Rounded message bubble with tail for provider direct messaging. |
| **Account Tab** | `UserRound` | `emoji_bust_in_silhouette` | Head-and-shoulders user profile avatar outline. |
| **Saved Services** | `Heart` | `emoji_heart` | Standard contoured heart for saved providers and favorite repeat bookings. |
| **Refer & Earn** | `Gift` | `emoji_wrapped_gift` | Tied ribbon gift box denoting £10 referral credits. |
| **Notifications** | `Bell` | `emoji_bell` | Classic bell with clapper for booking status updates and pro arrival alerts. |

---

## 4. Deep Reasoning: Grid Systems, Stroke Consistency & Performance

### 4.1 Coordinate Grid & Optical Weight Normalization
There is a fundamental geometric difference between Lucide and Arcticons:
- **Lucide**: Designed on a **24×24 viewBox**, typically with a fixed `2.0px` stroke.
- **Arcticons**: Designed on a **48×48 viewBox**, with a native `1.0px` or `2.0px` stroke intended for large Android launcher shortcuts.

When rendering Arcticons at standard web/mobile sizes (e.g. 24px to 36px rendered box), the native stroke can look too faint.
Urban Assist solves this in `packages/ui/src/arcticons.tsx` through calibrated stroke scaling:

$$\text{Rendered Stroke Thickness} = \text{ViewBox Stroke} \times \left(\frac{\text{Rendered CSS Size}}{\text{ViewBox Coordinate Size}}\right)$$

To achieve an identical **1.5px–1.75px optical weight** matching our Typography (`Inter` SemiBold / Medium):
- For a **36px** tile chip: `strokeWidth = 2.5` on 48×48 viewBox $\rightarrow 2.5 \times (36 / 48) = 1.875\text{px}$ optical stroke.
- For a **24px** tab bar icon: `strokeWidth = 3.0` on 48×48 viewBox $\rightarrow 3.0 \times (24 / 48) = 1.5\text{px}$ optical stroke.

### 4.2 Bundle Size & Zero-Runtime Overhead Architecture
Importing the entire 14,000-icon Arcticons SVG set as an npm package would add multi-megabytes to the client bundle.
Urban Assist adopts a **Selective Zero-Dependency Path Registry**:
1. Curate only the active ~50 domain symbols in `packages/ui/src/arcticons.tsx` as optimized SVG string paths (`Record<string, string>`).
2. Total bundle payload for all 48 subcategories is **< 18 KB uncompressed** (~4 KB gzipped), with zero external runtime dependencies.
3. Every SVG path is stripped of XML headers, IDs, and hardcoded colors, ensuring instant `currentColor` inheritance from parent Tailwind classes (`text-brand`, `text-accent`, `text-ink`).

### 4.3 UK Domestic Market Alignment
Unlike generic icons made for tech apps (e.g. cloud servers, microchips), domestic trade services in the UK demand clear physical metaphors:
- **Heating/Gas**: Gas Safe compliance is a statutory requirement in the UK. Using `thermostat` and `shield` immediately conveys licensed Gas Safe engineers rather than amateur DIY.
- **Locksmith**: UK insurance mandates BS3621 mortice locks. A clear `lock` and `key` glyph signals insurance-approved security.
- **Cleaning**: End of tenancy deposit guarantees are the primary conversion driver. Specific icons for `bathtub`, `couch`, `cleaner`, and `emoji_window` create clear separation between surface cleans and deep tenancy valeting.

---

## 5. Implementation Roadmap (Phased Execution)

```
┌────────────────────────────────────────────────────────────────────────┐
│ PHASE 1: Subcategory Path Extraction (packages/ui/src/arcticons.tsx)   │
│ Extract 48 subcategory paths from Arcticons-Team/Arcticons (black)     │
│ Add missing symbols: bathtub, couch, saw, plant, tree, bug, etc.       │
├────────────────────────────────────────────────────────────────────────┤
│ PHASE 2: Subcategory Fallback Mapping (subcategory-icon.tsx)           │
│ Wire ARCTICON_BY_SUB mapping table in customer & provider apps         │
│ Verify 3-tier fallback: /subs/<slug>.webp → Arcticon → Lucide          │
├────────────────────────────────────────────────────────────────────────┤
│ PHASE 3: Trust Badges & Booking Flow Visual Polish                     │
│ Standardize upfront pricing, vetted pros, guarantee badges in UI       │
├────────────────────────────────────────────────────────────────────────┤
│ PHASE 4: Legal & Documentation Verification                            │
│ Update arcticons.license.md attribution and DESIGN-customer.md §5      │
└────────────────────────────────────────────────────────────────────────┘
```

### 5.1 Verification Protocol
1. **Visual Contrast & AA Floor**: All line icons rendered against Neutral `#F9F9F9` or white backgrounds must maintain $\ge 4.5:1$ contrast using `text-ink` or `text-brand`.
2. **SSR & Hydration Safety**: Ensure zero layout shift (CLS = 0) and zero 404 image errors on initial render.
3. **Reduced Motion & Accessibility**: All SVGs carry `aria-hidden="true"` with accompanying descriptive text labels in the DOM.
4. **License Compliance**: CC BY-SA 4.0 attribution maintained on About page and repository documentation.
