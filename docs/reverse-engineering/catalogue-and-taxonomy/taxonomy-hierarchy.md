# Urban Company Authentic Service Taxonomy & Catalogue Hierarchy Specification

## Executive Architecture Summary

Urban Company's Android client (`com.urbanclap.urbanclap` v7.6.90) organizes its extensive multi-national home services ecosystem through an authentic **4-Tier Service Taxonomy**. This structure bridges server-driven discovery widgets (Nebula / Luminosity SDUI) and transactional cart frameworks (`com.urbanclap.checkoutcart`).

The taxonomy is intentionally decoupled from physical presentation:
1. **Tier 1 (L1) — Category**: Root domain partitions (e.g. `salon_for_women`, `ac_repair`, `cleaning`, `electrician`) configured with commercial policies, branding tokens, and transactional flow control flags.
2. **Tier 2 (L2) — Discovery & Questionnaire**: Contextual onboarding via Server-Driven Landing Pages (`CategoryLandingPageResponseModel` / Luminosity) or structured questionnaires (`CategoryQuestions`).
3. **Tier 3 (L3) — Service Package**: The fundamental transactable service SKU unit (`NewPackageItemModel`), defining primary titles, duration models, base/strikethrough pricing, customer reviews, and selection buttons.
4. **Tier 4 (L4) — Variants & Add-Ons**: Granular service configurations (`Variant` / `VariantDetails` / `VariantPrices`) and attachable auxiliary supplies or treatments (`AddOn` / `AddOnsManager`).

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                             TIER 1 (L1): CATEGORY                           │
│  Class: com.urbanclap.urbanclap.ucshared.models...common.Category           │
│  • mKeyname (slug)          • mDisplayName (title)    • mColor / mFontName  │
│  • isEnableFastBookingFlow  • isTwoClickBookingEnabled • isSinglePageQnA... │
│  • isProviderPreference     • mIsLuminosityEnabled     • gsv (Gross Value)  │
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       │
            ┌──────────────────────────┴──────────────────────────┐
            ▼                                                     ▼
┌──────────────────────────────────────┐  ┌───────────────────────────────────┐
│     TIER 2A (L2): LUMINOSITY SDUI    │  │    TIER 2B (L2): QNA QUESTIONNAIRE │
│  CategoryLandingPageResponseModel    │  │  CategoryQuestions               │
│  • resolvedCategoryKey               │  │  • category_key / categoryQuest...│
│  • templates (SDUI Story/Grid/Media) │  │  • minimumBookingAmount (MOV)     │
│  • next_cta (NextCta)                │  │  • rateCardInfo / taxModel        │
│  • subscriptionDetail (UC Plus)      │  │  • bookingType (INSTANT/SCHEDULED)│
└──────────────────┬───────────────────┘  └─────────────────┬─────────────────┘
                   │                                        │
                   └────────────────────┬───────────────────┘
                                        │
                                        ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                         TIER 3 (L3): SERVICE PACKAGE                        │
│  Class: com.urbanclap.urbanclap.ucshared.models.create_request.NewPackage... │
│  • uniqueItemId (UUID)       • itemKey (slug)         • bundleId / carePlan │
│  • title / subtitle / tags   • duration (value, unit) • customerRatings     │
│  • price (new, old, happy)   • selectButtonModel      • bottomSheetInfo     │
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       │
            ┌──────────────────────────┴──────────────────────────┐
            ▼                                                     ▼
┌──────────────────────────────────────┐  ┌───────────────────────────────────┐
│        TIER 4A (L4): VARIANT         │  │        TIER 4B (L4): ADD-ON       │
│  Class: ...create_request.Variant    │  │  Class: ...widgetstore.add_ons... │
│  • VariantDetails:                   │  │  • addOnId / title / description  │
│    - name, bullets, rating, review   │  │  • image (PictureObject)          │
│    - attributes (flexible specs)     │  │  • price / maxQuantity            │
│    - maxQuantity / customerPref      │  │  • packageRefId (parent package)  │
│  • VariantPrices:                    │  │  • inventory / validation flags   │
│    - currentPrice, strikedOffPrice   │  │                                   │
└──────────────────────────────────────┘  └───────────────────────────────────┘
```

---

## 1. Tier 1 (L1) — Category Specification

Root categories define operational domains across 63 cities in 5 countries (India, Singapore, UAE, Kingdom of Saudi Arabia, USA). A category establishes branding, pricing policies, and checkout state-machine routing.

### 1.1 Authentic Source Definition
- **Primary Model**: `com.urbanclap.urbanclap.ucshared.models.postbox.request_models.common.Category` (source: `Category.java` in `classes5.dex`)
- **Homescreen Response Model**: `com.urbanclap.urbanclap.core.homescreen.postoffice.response.Category` (source: `Category.kt` in `classes5.dex`)

### 1.2 Forensic Field Dictionary

| Field Name | Type | Nullable | Source Class | Description |
|---|---|---|---|---|
| `mId` | `String` | No | `Category.java` | Unique database identifier (e.g. `cat_salon_women_001`). |
| `mKeyname` | `String` | No | Both | Permanent canonical slug identifier (e.g. `salon_for_women`, `ac_repair`). Foreign key for all downstream models. |
| `mDisplayName` | `String` | No | Both | User-visible localized title (e.g. `"Salon for Women"`, `"AC Service & Repair"`). |
| `displayText` | `String` | Yes | `Category.java` | Secondary subtitle or marketing callout (e.g. `"Starts at ₹499"`). |
| `mColor` | `String` | Yes | `Category.java` | Primary theme color hex string (e.g. `"#FF5722"`, `"#1A1A1A"`). |
| `mFontName` | `String` | Yes | Both | Typography token name mapping to Android asset font (e.g. `"Gilroy-Bold"`). |
| `mOrderIndex` | `String` | No | `Category.java` | Lexicographical or integer ordering rank on home screen grid. |
| `gsv` | `double` | No | `Category.java` | Gross Service Value benchmark tracking revenue weight and order size. |
| `pictureObject` | `PictureObject` | Yes | Both | Primary thumbnail and card illustration containing image CDN URL, aspect ratio, and dimensions. |
| `templateSubtype`| `String` | Yes | `Category.java` | Subtype routing key for Server-Driven UI layout rendering. |
| `cta` | `String` | Yes | `Category.java` | Deeplink target string (e.g. `journey/salon_for_women`). |
| `ctaText` | `String` | Yes | `Category.java` | Label for button CTA (e.g. `"Book Now"`, `"Explore Packages"`). |
| `description` | `String` | Yes | `Category.java` | Plaintext overview of the service line. |
| `descriptionText`| `String` | Yes | `Category.java` | Rich text formatted overview. |
| `descriptionTextList`| `ArrayList<String>`| Yes | `Category.java` | Bullet points summarizing scope of services. |
| `offerText` | `String` | Yes | `Category.java` | Promotional badge string (e.g. `"Flat 20% OFF with UC Plus"`). |
| `collaborationModel`| `CollaborationModel`| Yes | `Category.java` | Co-branded partner metadata (e.g. L'Oréal, Asian Paints). |
| `mUuidAppflyer`| `String` | Yes | `Category.java` | Mobile attribution tracking UUID for campaign analytics. |

### 1.3 Behavioral and Flow Control Flags

Urban Company utilizes strict boolean feature flags embedded directly into the L1 `Category` model to toggle client-side booking mechanics per category:

```
                  ┌──────────────────────────────┐
                  │       Customer Taps          │
                  │       Category Card          │
                  └──────────────┬───────────────┘
                                 │
              Is mIsLuminosityEnabled == true?
              ┌──────────────────┴──────────────────┐
             YES                                    NO
              ▼                                     ▼
 ┌─────────────────────────┐           Is isEnableFastBookingFlow == true?
 │ CategoryLandingPage     │           ┌────────────┴────────────┐
 │ ResponseModel (SDUI)    │          YES                        NO
 │ Visual storytelling,    │           ▼                         ▼
 │ stories & media carousel│ ┌───────────────────┐     ┌───────────────────┐
 └────────────┬────────────┘ │ Direct Listing    │     │ CategoryQuestions │
              │              │ Skip QnA / Survey │     │ Multi-step or     │
              │              └─────────┬─────────┘     │ Single-page QnA   │
              │                        │               └─────────┬─────────┘
              └────────────────────────┼─────────────────────────┘
                                       │
                       Is isTwoClickBookingEnabled?
                       ┌───────────────┴───────────────┐
                      YES                              NO
                       ▼                               ▼
          ┌─────────────────────────┐     ┌─────────────────────────┐
          │ Express Slot Picker     │     │ Full Cart Checkout      │
          │ Instant Booking         │     │ Add-on / Customization  │
          └─────────────────────────┘     └─────────────────────────┘
```

1. **`isEnableFastBookingFlow`** (`boolean`):
   - **Mechanism**: When `true`, bypasses multi-step consultation questions and routes the customer immediately to the service package listing grid (`/v2/growth/customerJourney/getMinifiedListingPage`).
   - **Applied To**: High-frequency, standardized services (e.g. `electrician`, `plumber`, `waxing`).
   - **Counter-State**: When `false`, requires pre-selection questions to establish room size, appliance brand, or service scope before package discovery.

2. **`isTwoClickBookingEnabled`** (`boolean`):
   - **Mechanism**: Eliminates intermediate cart review screens. Selecting a package immediately launches the native time-slot picker sheet, creating a draft booking order in two user taps.
   - **Applied To**: Emergency and quick-handyman services (e.g. `fuse_replacement`, `tap_repair`).

3. **`isSinglePageQnAEnabled`** (`boolean`):
   - **Mechanism**: Renders questionnaire prompts inline within a single vertically scrollable RecyclerView rather than advancing page-by-page through sequential fragments.
   - **Applied To**: Low-complexity surveys (e.g. appliance model selection).

4. **`isProviderPreferenceEnabled`** (`boolean`):
   - **Mechanism**: Displays customer's previously rated 5-star professionals during checkout and enables selection of a specific technician or gender preference.
   - **Applied To**: Personal grooming and spa services (`salon_for_women`, `massage_for_men`).

5. **`mIsBooking`** (`boolean`):
   - **Mechanism**: Distinguishes direct e-commerce transactable categories (`true`) from consultative estimation or lead-generation services (`false`, e.g. full-home interior painting, major waterproofing).

6. **`mIsLuminosityEnabled`** (`boolean`):
   - **Mechanism**: Instructs the app shell to request the rich Server-Driven UI (SDUI) landing page (`/v2/growth/customerJourney/loadGroup` or `CategoryLandingPageResponseModel`) featuring full-bleed video banners, customer testimonial stories, and nested category chips.

---

## 2. Tier 2 (L2) — Discovery & Questionnaire Specification

Upon navigating into a category, the customer encounters either a Server-Driven Landing Page (Luminosity) or an Intake Questionnaire (`CategoryQuestions`), establishing pricing boundaries, minimum order values, and catalog configurations.

### 2.1 Luminosity Server-Driven Landing Page (`CategoryLandingPageResponseModel`)
- **Source**: `com.urbanclap.urbanclap.core.luminosity.models.CategoryLandingPageResponseModel` (`classes5.dex`)
- **Request Body**: `CategoryLandingPageBodyModel` (`category_key`, `city_key`, `location: DiscoveryLocation`, `placeId`)

```json
{
  "category_questions_id": "cq_ac_repair_v4",
  "categoryDislayName": "AC Service & Repair",
  "resolvedCategoryKey": "ac_repair",
  "is_luminosity_enabled": true,
  "templates": [
    {
      "type": "HEADER_STORIES_WIDGET",
      "items": [
        { "title": "Foam Jet Tech", "thumbnailUrl": "https://res.cloudinary.com/urbanclap/image/upload/stories/ac_foam.jpg" }
      ]
    },
    {
      "type": "CATEGORY_LANDING_PAGE_CART_SECTIONS_GRID",
      "items": [
        { "sectionId": "sec_service", "title": "Service & Maintenance" },
        { "sectionId": "sec_repair", "title": "Repair & Gas Refill" }
      ]
    }
  ],
  "next_cta": {
    "text": { "text": "Select Services", "color": "#FFFFFF" },
    "bg_color": "#0F0F0F",
    "border_color": "#0F0F0F",
    "tapAction": { "actionType": "SCROLL_TO_LISTING" }
  },
  "subscriptionDetail": {
    "isEligible": true,
    "discountText": "Save 15% on this order with UC Plus",
    "planId": "plan_uc_plus_annual"
  }
}
```

### 2.2 Category Intake Questionnaire (`CategoryQuestions`)
- **Source**: `com.urbanclap.urbanclap.ucshared.models.CategoryQuestions` (`classes5.dex`)

| Field Name | Type | Description |
|---|---|---|
| `category_key` | `String` | Foreign key referencing L1 Category. |
| `categoryQuestionsId` | `String` | Unique questionnaire version key. |
| `title` | `String` | Top navigation title for questionnaire. |
| `categoryNameModel` | `CategoryNameModel` | Multi-lingual title mappings. |
| `minimumBookingAmount` | `int` | Minimum Order Value (MOV) floor in local currency subunits (e.g. `29900` for ₹299.00). Orders below this MOV cannot proceed to checkout. |
| `taxModel` | `TaxModel` | Applicable tax jurisdiction breakdown (GST/VAT percentages, inclusive/exclusive flag). |
| `rateCardInfo` | `RateCardInfo` | Reference to transparent labor/part pricing modal. |
| `voucherDetails` | `VoucherDetails` | Category-specific coupon voucher eligibility. |
| `bookingType` | `String` | Allowed booking execution models (`INSTANT`, `SCHEDULED`, `RECURRING`). |
| `budgetOptionCount` | `int` | Number of budget segments if dynamic estimation is enabled. |
| `defaultPrice` | `ArrayList<PriceModel>` | Fallback static price list if dynamic lookup fails. |
| `discount` / `disPer` | `int` | Category-wide baseline promotional discount value and percentage. |
| `revenue` / `gsv` | `int` | Economic tracking benchmarks. |
| `happyHourCartModel` | `HappyHourCartModel`| Off-peak technician idle-window discount rules. |
| `scheduledBookingsModel`| `ScheduledBookingsModel`| Frequency subscription plans (`WEEKLY`, `BI_WEEKLY`, `MONTHLY`). |
| `scheduledBookingContext`| `ScheduledBookingContext`| Recurring booking state machine parameters (`OPT_IN`, `MODIFY`, `RESCHEDULE`). |

---

## 3. Tier 3 (L3) — Service Package Specification (`NewPackageItemModel`)

The `NewPackageItemModel` represents the atomic service SKU presented on listing screens, carousels, and market sections.

### 3.1 Authentic Source Definition
- **Class**: `com.urbanclap.urbanclap.ucshared.models.create_request.NewPackageItemModel` (`classes5.dex`)
- **Nested Models**: `PriceModel`, `CustomerRatingsModel`, `BottomSheetInfo`, `BottomSheetInfoData`, `Duration`, `SelectButtonModel`.

### 3.2 Forensic Field Dictionary

| Field Name | Type | Description |
|---|---|---|
| `uniqueItemId` | `String` | Globally unique SKU UUID (e.g. `pkg_foam_jet_split_ac_01`). Primary key for cart Room SQLite database (`packageItems.itemId`). |
| `itemKey` | `String` | Slug key identifier within the category namespace (e.g. `foam_jet_service_split`). |
| `title` | `String` | Customer-visible service package name (e.g. `"Foam Jet AC Service (Split)"`). |
| `titleColor` | `String` | Hex color code for package title rendering. |
| `subtitle` | `String` | Short descriptive summary (e.g. `"2X deeper cleaning with foam jet technology"`). |
| `bundleId` | `String` | Grouping ID if package belongs to a curated combo bundle. |
| `carePackagePlanId` | `String` | Associated UC Care extended warranty or maintenance contract ID. |
| `duration` | `Duration` | Estimated service completion time model (`value: int`, `unit: String` e.g. `"MINUTES"`). |
| `price` | `PriceModel` | Composite pricing model containing selling price, MRP, and dynamic discounts. |
| `customerRatings` | `CustomerRatingsModel`| Rating statistics (`averageRatings: String` e.g. `"4.84"`, `numRatings: String` e.g. `"142K"`). |
| `ratingsAndReviews` | `List<RatingReviewItem>`| Curated reviews displayed in detail view. |
| `selectButtonModel` | `SelectButtonModel` | Multi-state button specification controlling UI add/stepper behavior. |
| `serviceItemSubtype`| `ServiceItemSubtype` | Classification enum (`ITEM`, `CUSTOMIZE`, `PACKAGE`, `SUBSCRIPTION`). |
| `bottomSheetInfo` | `BottomSheetInfo` | Customization modal definition when package requires variant/add-on selection. |
| `lookUpPriceModel` | `LookUpPriceModel` | Dynamic pricing link key used by `DynamicFragmentPricingManager`. |
| `tags` | `List<TagModel>` | Feature badges (e.g. `["BESTSELLER", "ECO_FRIENDLY", "HYPOALLERGENIC"]`). |
| `saveText` | `String` | Prominent discount banner text (e.g. `"Save ₹150"`). |
| `saveIcon` | `IconModel` | Icon URL paired with savings text. |
| `paidTag` | `TagModel` | Tag indicating whether item incurs diagnostic fees. |
| `filterCatalogList` | `List<String>` | Catalog IDs to filter variants against. |
| `selectedCatalogIds`| `ArrayList<String>` | Currently chosen catalog item selections. |
| `freeCatalogIds` | `List<String>` | Complimentary bonus service SKUs bundled with this package. |

### 3.3 Nested Models within `NewPackageItemModel`

#### A. `PriceModel` (`NewPackageItemModel$PriceModel`)
- `newPrice`: `Number` — Effective current selling price in currency units (e.g. `599`).
- `newPriceColor`: `String` — Hex color for current price (e.g. `"#0F8A43"` green).
- `oldPrice`: `Number` — Pre-discount strikethrough / MRP price (e.g. `799`).
- `oldPriceColor`: `String` — Hex color for strikethrough price (e.g. `"#757575"` grey).
- `happyHourPrice`: `Number` — Lower discounted price available during off-peak slots.
- `priceInfoText`: `String` — Unit explanation string (e.g. `"per appliance"`, `"per session"`).

#### B. `Duration` (`Duration.kt`)
- `value`: `int` — Numerical duration (e.g. `45`, `90`).
- `unit`: `String` — Unit descriptor (`"MINUTES"`, `"HOURS"`, `"DAYS"`).

#### C. `CustomerRatingsModel` (`NewPackageItemModel$CustomerRatingsModel`)
- `averageRatings`: `String` — Formatted score (e.g. `"4.84"`).
- `numRatings`: `String` — Aggregated review count formatted with SI suffixes (e.g. `"145K"`).

#### D. `SelectButtonModel` (`SelectButtonModel.kt`)
- `selectionType`: `SelectionType` enum — `"ADD"`, `"SELECT"`, `"MULTI_SELECT"`, `"CUSTOMIZE"`.
  - When `ADD`: Direct 0 -> 1 -> N stepper in place.
  - When `CUSTOMIZE`: Clicking launches `BottomSheetInfo` modal to select L4 variants/add-ons before cart insertion.
- `unSelectedText`: `String` — Default idle state text (e.g. `"Add"`, `"Select"`).
- `selectedText`: `String` — State text when quantity > 0 (e.g. `"Added"`, `"Customized"`).
- `disabledText`: `String` — State text when out of capacity or geofenced out (e.g. `"Sold Out"`).
- `isDisabled`: `boolean` — Prevents user interaction.

#### E. `BottomSheetInfo` & `BottomSheetInfoData` (`NewPackageItemModel$BottomSheetInfo`)
- `heading`: `String` — Modal header title (e.g. `"Select AC Type"`).
- `subHeading`: `String` — Guidance prompt (e.g. `"Choose your appliance capacity & type"`).
- `selectionType`: `BottomSheetInfoSelectionType` — `"SINGLE_SELECT"` (radio) vs `"MULTI_SELECT"` (checkbox).
- `variantUiInfos`: `List<VariantUiInfo>` — Renderable L4 variant cards.
- `offerInfos`: `List<OfferInfo>` — Upsell badges displayed within the bottom sheet.

---

## 4. Tier 4 (L4) — Variants & Add-Ons Specification

When a package requires dimensional customization or provides optional add-ons, it resolves into Tier 4 entities.

### 4.1 Variant Models (`Variant`, `VariantDetails`, `VariantPrices`)
- **Classes**:
  - `com.urbanclap.urbanclap.ucshared.models.create_request.Variant` (`Variant.kt`)
  - `com.urbanclap.urbanclap.ucshared.models.create_request.VariantDetails` (`Variant.kt`)
  - `com.urbanclap.urbanclap.ucshared.models.create_request.VariantPrices` (`Variant.kt`)

#### Forensic Field Breakdown

```typescript
interface Variant {
  details: VariantDetails;
  prices: VariantPrices;
}

interface VariantDetails {
  name: string;                         // e.g. "Split AC (1 - 1.5 Ton)"
  description: string;                  // Scope of service for this variant
  bullets: string[];                    // Key value propositions
  image: PictureObject;                 // Variant visual illustration
  rating: number;                       // Specific variant rating
  review: string;                       // Highlight review snippet
  attributes: Record<string, any>;      // Key-value specifications: { tonnage: "1.5", ac_type: "split" }
  estimatedPrice: EstimatedPriceData;   // Range estimation if variable
  maxQuantity: number;                  // Maximum permissible quantity in single order
  customerPreferenceAvailable: boolean; // Technician matching toggle
}

interface VariantPrices {
  currentPrice: number;                 // Realized selling price (e.g. 599.00)
  strikedOffPrice: number;              // MRP baseline (e.g. 799.00)
}
```

### 4.2 Add-On Specification (`AddOnRecyclerView` / `AddOnsManager`)
- **Source**: `com.urbanclap.urbanclap.widgetstore.add_ons` (`classes5.dex`)
- **Contract**: `UcServiceSelectionRequestContract$AddOnsDetails`

Add-ons represent auxiliary goods, replacement parts, or supplemental procedures added to a base service package during customization or post-inspection.

| Attribute | Type | Description |
|---|---|---|
| `addOnId` | `String` | Globally unique add-on SKU identifier. |
| `packageRefId` | `String` | Target `uniqueItemId` (L3 Package) or `variantId` to which this add-on attaches. |
| `title` | `String` | Name of add-on (e.g. `"Drain Pipe Replacement (1m)"`, `"Anti-Bacterial Coil Spray"`). |
| `description` | `String` | Clarification of work covered. |
| `image` | `PictureObject` | Product picture. |
| `price` | `double` | Fixed price per add-on unit. |
| `maxQuantity` | `int` | Inventory or safety limit per appointment (e.g. max 5 pipes). |
| `quantity` | `int` | Selected count in current cart. |
| `isRequired` | `boolean` | Flags mandatory add-on selection for specific sub-flows. |

---

## 5. Navigation Groupings & Categorization Topology

Urban Company categorizes services across distinct navigational view hierarchies designed for high-speed thumb reach on mobile devices.

### 5.1 Primary Navigation Vertical Clusters

The 6 primary customer-facing service vertical clusters extracted from `classes5.dex` and `react_native_default.js` are:

```
┌─────────────────────────────────────────────────────────────────────────────┐
│ 1. WOMEN'S SALON & SPA                                                      │
│    • salon_for_women (Classic, Prime, Luxe)                                 │
│    • spa_for_women (Swedish, Deep Tissue, Ayurvedic)                        │
│    • hair_studio_for_women (Coloring, Keratin, Botox)                       │
│    • nail_studio (Gel Extensions, Nail Art, Manicure)                       │
│    • laser_hair_reduction (Full Body, Facial, Underarm)                     │
├─────────────────────────────────────────────────────────────────────────────┤
│ 2. MEN'S SALON & MASSAGE                                                    │
│    • salon_for_men (Haircut, Beard Styling, Facial)                         │
│    • massage_for_men (Stress Relief, Deep Tissue, Reflexology)              │
│    • hair_care_men (Hair Color, Scalp Treatment)                            │
├─────────────────────────────────────────────────────────────────────────────┤
│ 3. AC & APPLIANCE REPAIR                                                    │
│    • ac_repair (Foam Jet Service, Gas Refill, Installation, Uninstallation)  │
│    • washing_machine_repair (Top Load, Front Load, Semi-Automatic)          │
│    • refrigerator_repair (Single Door, Double Door, Side-by-Side)           │
│    • ro_water_purifier_repair (Native RO Water Purifiers, Filter Service)   │
│    • microwave_repair (Convection, Solo, Grill)                             │
│    • chimney_repair (Cleaning, Motor Repair, Duct Installation)             │
│    • television_repair (LED/LCD Screen, Installation, Motherboard)          │
├─────────────────────────────────────────────────────────────────────────────┤
│ 4. HOME CLEANING & PEST CONTROL                                             │
│    • full_home_cleaning (Furnished, Unfurnished, Move-in / Move-out)         │
│    • bathroom_cleaning (Intense Cleaning, Tile Stain Removal)               │
│    • kitchen_cleaning (Degreasing, Cabinet Deep Clean)                      │
│    • sofa_carpet_cleaning (Shampooing, Foam Extraction)                     │
│    • pest_control (Cockroach, Bedbug, Termite, Ant Treatment)               │
├─────────────────────────────────────────────────────────────────────────────┤
│ 5. QUICK HOME REPAIRS (HANDYMAN)                                            │
│    • electrician (Switch, Socket, Fan, Wiring, MCB, Inverter)               │
│    • plumber (Taps, Mixer, Toilet Flush, Pipe Leakage, Water Tank)          │
│    • carpenter (Door Locks, Furniture Assembly, Cupboard Repair)            │
├─────────────────────────────────────────────────────────────────────────────┤
│ 6. NATIVE PRODUCTS & CARE PLANS                                             │
│    • native_water_purifier (Native M1, M2 IoT Smart Purifier Device Sale)   │
│    • native_smart_locks (Smart Biometric Door Locks)                        │
│    • uc_plus_subscription (Annual VIP Member Savings Plan)                  │
│    • uc_care_warranty (Annual Appliance Maintenance Contracts)             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 5.2 Coordinated Scroll & Horizontal Category Chips

On package listing screens, category navigation employs a synchronized scroll architecture implemented in `com.urbanclap.checkoutcart`:

1. **`NavigationHorizontalScroll`** (`com.urbanclap.checkoutcart.utils.b`):
   - Extends `HorizontalScrollView`, implements `INavigationBar`.
   - Renders interactive category chips (`NavigationItemView`).
2. **`RecyclerMarketManager`** (`com.urbanclap.checkoutcart.market_impl.recycler_view_market.d`):
   - Holds the main `RecyclerView` displaying market sections (`Section.java`, `ItemData.java`).
   - Uses `LinearSmoothScroller` to smoothly auto-center target sections when a chip is tapped.
   - Synchronizes back to `INavigationBar` as the customer scrolls vertically, updating the active chip indicator via `selectItem(index)`.

---

## 6. Multi-City & Global Geofencing Logic (`cities.json`)

Service availability is strictly partitioned by country and municipal boundaries parsed from `assets/cities.json`:

```
                       Customer Coordinates (lat, lng)
                                     │
                                     ▼
                Is (lat, lng) inside City Geofence Bounds?
                [min_lat, min_lng, max_lat, max_lng]
                                     │
                    ┌────────────────┴────────────────┐
                   YES                                NO
                    ▼                                 ▼
   Match `customer_city` Key               Out-of-Service Area
   (e.g. "city_delhi_v2", "city_dubai_v2")   Prompt Address Selection
                    │
                    ▼
   Query Endpoint:
   `/v2/growth/listing/getLiveListingKeysForCity`
                    │
                    ▼
   Return Set of Active L1 `categoryKey`s for this City
```

- **5 Country Configurations**:
  - `IND` (+91): 50+ tier-1 & tier-2 cities (Delhi NCR, Mumbai, Bengaluru, Hyderabad, etc.).
  - `UAE` (+971): Dubai, Abu Dhabi, Sharjah.
  - `SGP` (+65): Singapore Metropolitan.
  - `KSA` (+966): Riyadh, Jeddah (operates under dual branding: `urbanCompany` and `yammak`).
  - `USA` (+1): Dallas, Austin.

---

## 7. Supabase Database Migration Design

To accurately represent this reverse-engineered 4-tier taxonomy in Supabase (PostgreSQL), the following relational schema is recommended:

```sql
-- 1. L1 Categories Table
CREATE TABLE public.categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    keyname TEXT UNIQUE NOT NULL,                       -- e.g. 'salon_for_women'
    display_name TEXT NOT NULL,
    display_text TEXT,
    color TEXT DEFAULT '#1A1A1A',
    font_name TEXT DEFAULT 'Gilroy-Medium',
    order_index INT NOT NULL DEFAULT 0,
    gsv NUMERIC(12, 2) DEFAULT 0.00,
    thumbnail_url TEXT,
    aspect_ratio NUMERIC(4, 2) DEFAULT 1.00,
    cta TEXT,
    cta_text TEXT,
    description TEXT,
    offer_text TEXT,
    template_subtype TEXT DEFAULT 'STANDARD',
    -- Behavioral flow control flags
    is_enable_fast_booking_flow BOOLEAN NOT NULL DEFAULT false,
    is_two_click_booking_enabled BOOLEAN NOT NULL DEFAULT false,
    is_single_page_qna_enabled BOOLEAN NOT NULL DEFAULT false,
    is_provider_preference_enabled BOOLEAN NOT NULL DEFAULT false,
    is_booking BOOLEAN NOT NULL DEFAULT true,
    is_luminosity_enabled BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. L2 Discovery / Questionnaire Definitions
CREATE TABLE public.category_discovery_pages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category_id UUID NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
    category_questions_id TEXT UNIQUE NOT NULL,
    minimum_booking_amount INT NOT NULL DEFAULT 0,      -- In currency subunits (cents/paise)
    tax_percentage NUMERIC(5, 2) DEFAULT 18.00,
    tax_inclusive BOOLEAN DEFAULT true,
    booking_types TEXT[] DEFAULT ARRAY['INSTANT', 'SCHEDULED'],
    sdui_templates_json JSONB DEFAULT '[]'::jsonb,      -- Nebula/Luminosity layout nodes
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. L3 Service Packages Table
CREATE TABLE public.service_packages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category_id UUID NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
    item_key TEXT NOT NULL,                             -- e.g. 'foam_jet_service_split'
    title TEXT NOT NULL,
    title_color TEXT DEFAULT '#0F0F0F',
    subtitle TEXT,
    bundle_id TEXT,
    care_package_plan_id TEXT,
    duration_value INT NOT NULL DEFAULT 45,
    duration_unit TEXT NOT NULL DEFAULT 'MINUTES',
    selling_price NUMERIC(10, 2) NOT NULL,
    mrp_price NUMERIC(10, 2) NOT NULL,
    happy_hour_price NUMERIC(10, 2),
    price_info_text TEXT,
    average_ratings NUMERIC(3, 2) DEFAULT 4.80,
    num_ratings_count INT DEFAULT 0,
    selection_type TEXT NOT NULL DEFAULT 'ADD',         -- 'ADD' | 'SELECT' | 'CUSTOMIZE'
    service_item_subtype TEXT NOT NULL DEFAULT 'ITEM',  -- 'ITEM' | 'CUSTOMIZE' | 'PACKAGE'
    save_text TEXT,
    tags TEXT[] DEFAULT ARRAY[]::TEXT[],
    is_disabled BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_category_item_key UNIQUE (category_id, item_key)
);

-- 4. L4 Package Variants Table
CREATE TABLE public.package_variants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    package_id UUID NOT NULL REFERENCES public.service_packages(id) ON DELETE CASCADE,
    name TEXT NOT NULL,                                 -- e.g. 'Split AC (1 - 1.5 Ton)'
    description TEXT,
    bullet_points TEXT[] DEFAULT ARRAY[]::TEXT[],
    image_url TEXT,
    rating NUMERIC(3, 2) DEFAULT 4.80,
    attributes JSONB DEFAULT '{}'::jsonb,               -- e.g. {"tonnage": "1.5", "type": "split"}
    current_price NUMERIC(10, 2) NOT NULL,
    striked_off_price NUMERIC(10, 2) NOT NULL,
    max_quantity INT NOT NULL DEFAULT 10,
    customer_preference_available BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. L4 Package Add-Ons Table
CREATE TABLE public.package_add_ons (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    package_id UUID NOT NULL REFERENCES public.service_packages(id) ON DELETE CASCADE,
    title TEXT NOT NULL,                                -- e.g. 'Drain Pipe Replacement'
    description TEXT,
    image_url TEXT,
    price NUMERIC(10, 2) NOT NULL,
    max_quantity INT NOT NULL DEFAULT 5,
    is_required BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes for lightning fast catalogue traversal
CREATE INDEX idx_categories_keyname ON public.categories(keyname);
CREATE INDEX idx_packages_category_id ON public.service_packages(category_id);
CREATE INDEX idx_variants_package_id ON public.package_variants(package_id);
CREATE INDEX idx_add_ons_package_id ON public.package_add_ons(package_id);
```

---

## 8. Next.js Frontend Implementation Recommendations

When constructing the customer-facing catalogue in Next.js:

1. **State Store (`useCatalogueStore`)**:
   - Model the active listing after `MarketManager`: Maintain active horizontal category tab, active market sections, and cart items synchronized with local storage.
2. **Dynamic Flow Toggles**:
   - Read `isEnableFastBookingFlow` and `isTwoClickBookingEnabled`: If `isTwoClickBookingEnabled` is true, clicking "Add" skips the cart page and directly opens a floating drawer with time slots.
3. **Customization Modal**:
   - If `selectionType === 'CUSTOMIZE'`, the "Add" button triggers an accessible shadcn/ui Dialog containing L4 `package_variants` and optional `package_add_ons`.
4. **Offline Persistence**:
   - Mirror Room SQLite's `(categoryKey, cityKey)` isolation: Prevent multi-city or cross-category checkout collisions in local browser state.
