# Urban Company Dynamic Pricing, Rate Cards & Surge Models Specification

## Executive Summary

Urban Company does not employ static e-commerce price tags. Instead, service charges are computed through a client-server coordinated **Dynamic Pricing Engine** that evaluates real-time supply density, technician utilization, geographic territory, volume bundles, slot congestion, and off-peak incentives.

This document details the reverse-engineered dynamic pricing architecture extracted from Dalvik bytecode (`classes4.dex`, `classes5.dex`) and Hermes runtime bundles (`react_native_default.js`), specifically covering:
1. **Dynamic Pricing Coordinator**: `DynamicFragmentPricingManager` and its Strategy Pattern implementation.
2. **Dynamic Strategy Variations**: `StaticPricingStrategy` vs `StaggeredPricingStrategy` (tiered volume discounting).
3. **Lookup Pricing Contracts**: `LookUpPriceModel` and price resolution algorithms.
4. **RPC Network Contracts**: `DynamicPackagePricingRequestModel` and `DynamicPackagePricingResponseModel`.
5. **Real-time Surge Pricing Engine**: `DayLevelSurgeDetailsModel`, `SurgeObject`, and `SurgeBannerDetailsModel`.
6. **Happy Hour Incentive Engine**: `HappyHourManager` and `HappyHourCartModel`.
7. **Transparent Rate Card Architecture**: `RateCardModel`, `RateCardTemplateData`, and `RateCardRowItemModel`.

---

## 1. Dynamic Pricing Architecture & Strategy Pattern

In `classes5.dex`, dynamic pricing is decoupled from UI presentation via the Strategy Pattern residing in the package `com.urbanclap.urbanclap.ucshared.pricing_strategy`:

```
                    ┌──────────────────────────────────────────────┐
                    │            DynamicPricingFragment            │
                    │        (Android UI / Section Listing)        │
                    └──────────────────────┬───────────────────────┘
                                           │
                     Holds WeakReference   │  Implements
                                           ▼
┌──────────────────────────────────────────────────┐      ┌──────────────────────────────────────────────────┐
│           DynamicFragmentPricingManager          │◄─────┤        DynamicFragmentPricingActionListner       │
│  Class: ...pricing_strategy.b                    │      │  Interface: ...pricing_strategy.a                │
│  • context: Context                              │      │  • updateSubtotal(subtotal, originalTotal)       │
│  • actionListener: WeakReference<ActionListener> │      │  • updateLookUpKeyItemsPrices(priceMap)          │
│  • strategy: IDynamicFragmentPricingStrategy     │      │  • updateOriginalPriceMap(originalPriceMap)      │
│                                                  │      │  • updateItems()                                 │
│  Methods:                                        │      │  • toggleLoadingState(isLoading)                 │
│  • onItemIncrement() / onItemDecrement()         │      └──────────────────────────────────────────────────┘
│  • fetchItemValues()                             │
│  • updateSubtotal()                              │
└──────────────────────────┬───────────────────────┘
                           │
                           │ Delegates to Strategy Interface
                           ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                       IDynamicFragmentPricingStrategy                       │
│  Interface: com.urbanclap.urbanclap.ucshared.pricing_strategy.c             │
│  • fetchItemValues(catalogId): LookUpPriceModel                             │
│  • fetchLookUpModelFromKeyWithFallBack(key, defaultPrice): LookUpPriceModel │
│  • onItemChanged(itemKey, newQuantity, cartRepo)                            │
│  • setUpListners(flowListener: PricingStrategyFlowListner)                  │
└──────────────────────────┬──────────────────────────────────────────────────┘
                           │
             ┌─────────────┴─────────────┐
             ▼                           ▼
┌─────────────────────────┐ ┌─────────────────────────────────────────┐
│  StaticPricingStrategy  │ │        StaggeredPricingStrategy         │
│  Standard static prices │ │  Non-linear volume discounts            │
│  + coupons/credits      │ │  Multi-item bundle combinatorial lookup │
└─────────────────────────┘ └─────────────────────────────────────────┘
```

### 1.1 Strategy Classes and Roles

1. **`DynamicFragmentPricingActionListner`** (`com.urbanclap.urbanclap.ucshared.pricing_strategy.a`):
   - Client UI callback interface implemented by `DynamicPricingFragment`.
   - Methods:
     - `updateSubtotal(double subtotal, double originalTotal)`: Recalculates bottom sticky bar amount and strike-through savings.
     - `updateLookUpKeyItemsPrices(Map<String, LookUpPriceModel> priceMap)`: Rebinds price views across all visible package cards.
     - `updateOriginalPriceMap(Map<String, Double> originalMap)`: Preserves baseline MRP for discount percentage computation.
     - `updateItems()`: Triggers RecyclerView adapter payload diffing.
     - `toggleLoadingState(boolean isLoading)`: Shows shimmer skeleton while remote dynamic pricing resolves.

2. **`DynamicFragmentPricingManager`** (`com.urbanclap.urbanclap.ucshared.pricing_strategy.b`):
   - Mediator class coordinating user cart mutations, strategy calculations, and UI updates.
   - Holds a reference to the active `IDynamicFragmentPricingStrategy` (`c`).

3. **`IDynamicFragmentPricingStrategy`** (`com.urbanclap.urbanclap.ucshared.pricing_strategy.c`):
   - Algorithmic contract for price lookup and subtotal aggregation.
   - Declares:
     - `fetchItemValues()`
     - `fetchLookUpModelFromKeyWithFallBack()`
     - `onItemChanged()`
     - `setUpListners()`

4. **`PricingStrategyFlowListner`** (`com.urbanclap.urbanclap.ucshared.pricing_strategy.d`):
   - Internal pipeline interface communicating state transitions from background evaluation threads to the manager.

---

## 2. Dynamic Pricing Strategies: Static vs Staggered

Urban Company supports two distinct pricing strategies depending on service complexity:

### 2.1 Static Pricing Strategy (`StaticPricingStrategy.kt`)
- **Source**: `com.urbanclap.urbanclap.service_selection.fragments.dynamic_pricing.pricingstrategy.StaticPricingStrategy`
- **Application**: Simple, independent handiwork (e.g. replacing a single light switch or fixing a door knob).
- **Formula**:
  $$\text{Subtotal} = \sum_{i=1}^{n} (\text{quantity}_i \times \text{unitPrice}_i) - \text{Discount}_{\text{coupon}} - \text{Credits}$$
- **State Fields**:
  - `sectionItemList: LinkedHashMap<String, ItemData>`
  - `cartItemIdList: LinkedHashMap<String, Integer>`
  - `cartRepo: UCCartRepository`
- **Execution Flow**:
  1. `calculateCurrentSubtotal()` sums `item.price * quantity`.
  2. Updates local cart state via `updateCart()`.
  3. Dispatches `updateSubtotal()` to UI listener.

### 2.2 Staggered Pricing Strategy (`StaggeredPricingStrategy.kt`)
- **Source**: `com.urbanclap.urbanclap.service_selection.fragments.dynamic_pricing.pricingstrategy.StaggeredPricingStrategy`
- **Application**: High-volume appliance servicing, deep cleaning, or salon packages where servicing multiple units dramatically reduces technician transit overhead.
- **Concept**: Adding unit 2 or unit 3 is cheaper than unit 1 (marginal cost discounting).
  - *Example (AC Foam Jet Service)*:
    - 1 AC = ₹599
    - 2 ACs = ₹1,049 (₹524 per AC — Save ₹149)
    - 3 ACs = ₹1,499 (₹499 per AC — Save ₹298)

#### Algorithmic Resolution Workflow:

```
               Cart Mutation: Item Added or Incremented
                                  │
                                  ▼
                     `onItemChanged(itemKey, qty)`
                                  │
                                  ▼
           Construct Composite Lookup String Key via
                  `createCatalogIdList()` & `getLookUpKey()`
                  e.g. "ac_service_split:2|ac_gas_topup:1"
                                  │
                                  ▼
            Is Composite Key Cached in `priceMap`?
            ┌─────────────────────┴─────────────────────┐
           YES                                          NO
            ▼                                           ▼
 `fetchLookUpModelFromKey()`              Dispatch RPC Request:
 Returns pre-computed `LookUpPriceModel`   `DynamicPackagePricingRequestModel`
            │                                           │
            │                                           ▼
            │                             `onLookupResponse(response)`
            │                             Populates `priceMap` cache
            │                                           │
            └─────────────────────┬─────────────────────┘
                                  │
                                  ▼
         `getCurrentSubtotalAndNextLookup()`
          • Computes realized subtotal
          • Computes `getNextIndexLookUpSum()`
          • Generates pitch text: "Add 1 more AC to save ₹150!"
                                  │
                                  ▼
         `pricingStrageyFlowListner.updateSubtotal()`
```

#### Detailed Method Definitions:
- **`createCatalogIdList()`**: Serializes current cart items into a sorted tuple list `[(id_1, qty_1), (id_2, qty_2)]`.
- **`getLookUpKey()`**: Generates a deterministic hash or colon-delimited string key from the catalog tuple list.
- **`fetchKeysForCurrentLookUp()`**: Resolves active price from local `priceMap`.
- **`getNextIndexLookUpSum()` & `getNextLookUpKey()`**: Speculatively computes what the price *would be* if the customer adds +1 unit of the dominant service, enabling motivational upsell micro-copy in the cart footer.
- **`updateOriginalPriceMap()`**: Maintains the pre-discount base prices to compute "Total Savings" badges on the bottom sticky bar.

---

## 3. `LookUpPriceModel` Data Contract

The `LookUpPriceModel` represents the resolved unit pricing contract returned by dynamic lookup queries.

### 3.1 Authentic Source Definition
- **Class**: `com.urbanclap.urbanclap.ucshared.models.create_request.LookUpPriceModel` (`classes5.dex`, source: `LookUpPrice.kt`)

### 3.2 Constructor & Bytecode Fields

The Dalvik bytecode confirms the exact 4-argument constructor:
```java
public LookUpPriceModel(
    String lookupText,    // param 1: Promoted label / savings callout
    Integer lookupPrice,  // param 2: Computed dynamic price in currency units
    boolean isDiscounted, // param 3: True if price is discounted from MRP
    String lookupKey      // param 4: Unique combinatorial cache key
)
```

| Field Name | Type | Accessor | Description |
|---|---|---|---|
| `a` (`lookupText`) | `String` | `a()` | Dynamic pricing callout text (e.g. `"Combo Price Applied"`, `"Volume Discount: ₹150 OFF"`). |
| `b` (`lookupPrice`)| `Integer`| `b()` | Effective realized price for the queried combination in local currency units (e.g. `1049`). |
| `c` (`isDiscounted`)| `boolean`| `c()` | True if `lookupPrice` is strictly less than the baseline MRP. |
| `d` (`lookupKey`) | `String` | `d()` | Deterministic lookup identifier (e.g. `"ac_repair_split_2_unit"`). |

---

## 4. RPC Network Contracts: Dynamic Package Pricing

When local cached pricing keys do not cover a customer's specific item combination, the Android client dispatches an RPC request to the Growth Gateway.

### 4.1 Endpoint
- **HTTP Path**: `/v2/growth/customerJourney/getMinifiedListingPage` or `/v2/growth/customerJourney/getProductCarouselByServiceVariants`
- **Method**: `POST`
- **Header**: `Content-Type: application/json`

### 4.2 Request Model (`DynamicPackagePricingRequestModel`)
- **Class**: `com.urbanclap.urbanclap.ucshared.models.create_request.dynamic_pricing.DynamicPackagePricingRequestModel` (`classes5.dex`)
- **Inherits From**: `BodyBaseModel`

```json
{
  "categoryKey": "ac_repair",
  "cityKey": "city_delhi_v2",
  "location": {
    "lat": 28.5355,
    "long": 77.3910,
    "cityKey": "city_delhi_v2",
    "placeId": "ChIJ1234567890",
    "addressId": "addr_987654"
  },
  "catalogItemList": [
    {
      "refId": "pkg_foam_jet_split_ac",
      "quantity": 2,
      "variantId": "var_split_1_5_ton"
    },
    {
      "refId": "pkg_ac_gas_topup",
      "quantity": 1,
      "variantId": "var_r32_gas"
    }
  ]
}
```

### 4.3 Response Model (`DynamicPackagePricingResponseModel`)
- **Class**: `com.urbanclap.urbanclap.ucshared.models.create_request.dynamic_pricing.DynamicPackagePricingResponseModel` (`classes5.dex`)

```json
{
  "catalogs": [
    {
      "refId": "pkg_foam_jet_split_ac",
      "price": {
        "newPrice": 1049,
        "newPriceColor": "#0F8A43",
        "oldPrice": 1398,
        "oldPriceColor": "#757575",
        "happyHourPrice": 949,
        "priceInfoText": "₹524.50 per AC"
      }
    },
    {
      "refId": "pkg_ac_gas_topup",
      "price": {
        "newPrice": 1800,
        "newPriceColor": "#0F8A43",
        "oldPrice": 2200,
        "oldPriceColor": "#757575",
        "happyHourPrice": null,
        "priceInfoText": "Fixed price"
      }
    }
  ]
}
```

---

## 5. Surge Pricing Engine

Surge pricing compensates service professionals during extreme demand conditions, inclement weather, festival rushes, or severe supply shortages.

### 5.1 Architecture & Models
Surge pricing is governed by two models extracted from `classes5.dex`:
1. **`DayLevelSurgeDetailsModel`** (`DayLevelSurgeDetailsModel.kt`): High-level surge indicators across whole booking dates.
2. **`SurgeObject`** (`SurgeObject.java`): Transactional fee details appended to order drafts.

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                          DayLevelSurgeDetailsModel                          │
├──────────────────────────────────────┬──────────────────────────────────────┤
│ surgeIconDetails: SurgeIconDetails   │ surgeBannerDetails:                  │
│ • isVisible: Boolean                 │   SurgeBannerDetailsModel            │
│ • icon: PictureObject (lightning)    │ • isVisible: Boolean                 │
│                                      │ • headingText: "High Demand Day"     │
│                                      │ • subHeadingText: "Surge applies due │
│                                      │   to Diwali festival peak"           │
│                                      │ • icon: PictureObject                │
└──────────────────────────────────────┴──────────────────────────────────────┘
                                       │
                                       ▼ Applied to Slot
┌─────────────────────────────────────────────────────────────────────────────┐
│                                 SurgeObject                                 │
├─────────────────────────────────────────────────────────────────────────────┤
│ • type: String             ───► "SLOT_SURGE" | "RAIN_SURGE" | "DEMAND_SURGE"│
│ • value: Integer           ───► 100 (₹100 fee added to checkout total)      │
│ • surgeText: SurgeText     ───► { value: "₹100 Surge Applied",              │
│                                   color: "#D32F2F" (Red) }                  │
│ • footerText: String       ───► "100% of this fee goes directly to the pro"│
│ • surgeIconDetails: SurgeIconDetails                                        │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 5.2 Dynamic Slot Surge Resolution

During checkout scheduling, when the customer selects a time slot via `/v2/marketplace/capacityOrionPL/customerFacing/getCheckoutSlotPage`:
1. Each `TimeSlot` (`TimeSlot.java`) carries slot-level surge flags.
2. Prime slots (e.g. Saturday 10:00 AM) or slots with fewer than 3 available technicians trigger `SurgeObject`.
3. The checkout state machine updates the bill summary:
   $$\text{Final Payable} = \text{Service Subtotal} + \text{Surge Fee} + \text{Taxes} - \text{Discounts}$$
4. Transparency mandate: The UI displays `footerText`: `"100% of this surge fee is passed directly to your service partner"`, minimizing customer resistance.

---

## 6. Happy Hour Discount Engine

To balance marketplace supply during off-peak technician idle hours (typically 11:30 AM to 03:00 PM on Tuesdays through Thursdays), Urban Company employs the **Happy Hour Engine**.

### 6.1 Authentic Source Definition
- **Coordinator**: `com.urbanclap.urbanclap.service_selection.helpers.HappyHourManager` (`classes5.dex`)
- **Model**: `com.urbanclap.urbanclap.ucshared.models.happy_hour.HappyHourCartModel` (`classes5.dex`)
- **Context**: `com.urbanclap.urbanclap.ucshared.models.happy_hour.HappyHourContext` (`classes5.dex`)
- **Slot Model**: `com.urbanclap.urbanclap.ucshared.models.SlotModel$HappyHourSlotModel` (`classes5.dex`)

### 6.2 Mechanism and Flow

```
                Customer Browses Services or Enters Slot Picker
                                      │
                                      ▼
                 `HappyHourManager.init()` Reads LiveData
                       `MutableLiveData<HappyHourCartModel>`
                                      │
                         Is Happy Hour Slot Available?
                         ┌────────────┴────────────┐
                        YES                        NO
                         ▼                         ▼
            `HappyHourCartModel` Active      Standard Pricing
            • subTitle: "Book between        Standard Slot Rates
              12 PM - 3 PM to save ₹100!"
            • happyHourPrice resolved on
              `NewPackageItemModel.PriceModel`
                         │
                         ▼
             Customer Selects Happy Hour Slot
                         │
                         ▼
             Draft Order Locked at `happyHourPrice`
             via `HappyHourSchedulerModelCopy(postDiscountValue)`
```

1. **Reactive Updates**: `HappyHourManager` uses Android Architecture Components `MutableLiveData`. When a customer changes dates in the scheduler, `HappyHourManager` automatically recomputes and publishes slot discounts.
2. **Double Incentive**: If a customer adds a service package with `happyHourPrice != null` and schedules it inside a designated happy hour window, the lower price is automatically locked into `PackageCartItem.price`.

---

## 7. Rate Cards and Transparent Labor Pricing

For open-ended repair and maintenance services (such as plumbing, electrical work, and carpenter diagnostics), exact parts and labor costs cannot be determined prior to on-site physical inspection. To build consumer trust, Urban Company utilizes **Rate Cards**.

### 7.1 Architecture & Models
Extracted from `com.urbanclap.urbanclap.service_selection.fragments.area_price_summary.models`:

1. **`RateCardModel`** (`RateCardModel.kt`):
   - `rateCardType`: `String` (e.g. `"SPARE_PARTS"`, `"LABOR_CHARGES"`, `"DIAGNOSTICS"`).
   - `cta`: `CtaModel` (`title: String`, `isEnabled: boolean`).
   - `templates`: `ArrayList<RateCardTemplateData>`.

2. **`RateCardTemplateData`** (`RateCardTemplateData.kt`):
   - `a` (`type`): `String` (e.g. `"HEADER"`, `"ACCORDION_SECTION"`, `"TABLE"`).
   - `b` (`title`): `TextModel` (Section heading).
   - `c` (`description`): `TextModel` (Guidance notes).
   - `d` (`subtitle`): `String`.
   - `e` (`items`): `ArrayList<RateCardRowItemModel>`.

3. **`RateCardRowItemModel`** (`RateCardRowItemModel.kt`):
   - `title`: `TextModel` (e.g. `"Switch Replacement"`, `"Compressor Capacitor (50 MFD)"`).
   - `description`: `TextModel` (e.g. `"Includes removal of old switch & wire dressing"`).
   - `bullets`: `ArrayList<TextModel>` (Material specs, warranty terms e.g. `"30-day UC warranty"`).
   - `backgroundColor`: `String` (Card background hex color).

4. **`RateCardDisplayData`** (`RateCardDisplayData.kt`):
   - Renderable presentation contract combining titles, CTAs, and rows.

### 7.2 UI Rendering in the Android Client
- Clicking `"View Rate Card"` on an L1 category landing page or L3 package card launches `AreaPriceSummaryRateCardFragment`.
- The fragment displays a tabular breakdown of standard labor rates (e.g. First 30 mins: ₹99, Every subsequent 30 mins: ₹79) and fixed spare part prices, eliminating unexpected bill shock at the customer's doorstep.

---

## 8. Summary: Integrated Pricing Resolution Matrix

The final bill presented to the customer is the product of this deterministic multi-factor pipeline:

$$\mathbf{P}_{\text{final}} = \max\left(\mathbf{P}_{\text{MOV}}, \; \sum \mathbf{P}_{\text{dynamic}}(\text{SKU}, \text{Qty}) + \mathbf{S}_{\text{surge}} + \mathbf{T}_{\text{tax}} - \mathbf{D}_{\text{happy}} - \mathbf{D}_{\text{coupon}} - \mathbf{D}_{\text{wallet}}\right)$$

| Component | Controlling Class | Evaluated At | Description |
|---|---|---|---|
| **Base Price** | `NewPackageItemModel.PriceModel` | Catalogue load | Default published package price. |
| **Volume Discount** | `StaggeredPricingStrategy` | Cart item increment | Tiered discount computed via `LookUpPriceModel`. |
| **Dynamic Package Price**| `DynamicPackagePricingRequestModel`| Listing / Checkout | Cloud-computed rate based on user coordinates & live supply. |
| **Happy Hour** | `HappyHourManager` | Slot selection | Incentive discount applied for off-peak time slots. |
| **Surge Fee** | `DayLevelSurgeDetailsModel` / `SurgeObject` | Slot selection | Congestion surcharge on high-demand dates/slots. |
| **Minimum Order Floor** | `CategoryQuestions.minimumBookingAmount` | Checkout validation | Minimum order value (MOV) floor enforced at cart review. |
| **Rate Card Guarantee** | `RateCardModel` | Post-inspection | Bounded labor and spare part pricing for diagnostic visits. |
