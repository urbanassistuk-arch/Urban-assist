# Comprehensive Reverse Engineering Survey: Decompiled Java/Kotlin Code & Architecture

**Agent**: Explorer Survey 2 (`explorer_survey_2`)  
**Target Package**: `com.urbanclap.urbanclap`  
**APK Location**: `c:\workspace\urban-assist\Urban-Company-apk-for-reverse engineering\base.apk`  
**Analyzed Scope**: `classes.dex`, `classes2.dex`, `classes3.dex`, `classes4.dex`, `classes5.dex`, `classes6.dex` (53,935 total classes; 7,325 `com.urbanclap.*` classes)

---

## 1. APK Layout & Bytecode Architecture

Urban Company's Android client package is a multi-DEX application comprising 6 Dalvik Executable (`.dex`) files totaling ~52.3 MB uncompressed:
- `classes.dex` (9.65 MB, 9,306 classes): Android runtime foundation, androidx support, core dependencies.
- `classes2.dex` (11.12 MB, 10,559 classes): React Native bridge runtimes, third-party SDKs, networking utilities.
- `classes3.dex` (8.98 MB, 11,779 classes): Third-party UI components, analytics, media rendering engines.
- `classes4.dex` (9.52 MB, 10,889 classes): Contains `com.urbanclap.checkoutcart` (38 classes), market navigation, analytics client.
- `classes5.dex` (11.16 MB, 9,403 classes): Main Urban Company product codebase (4,635 UC classes) including `com.urbanclap.urbanclap.ucshared`, `com.urbanclap.urbanclap.service_selection`, `com.urbanclap.urbanclap.core`, Room SQLite database, and category/service/pricing models.
- `classes6.dex` (1.89 MB, 1,999 classes): Miscellaneous companion utilities and background job workers.

---

## 2. Checkout & Cart Architecture (`com.urbanclap.checkoutcart` & `uccart`)

### 2.1 The `com.urbanclap.checkoutcart` Framework
Urban Company built an internal UI framework module (`com.urbanclap.checkoutcart`) designed as an extensible market-to-cart orchestration layer:

#### Core Interfaces & Components
1. **`frame_work.cart`**:
   - `ICart` (`com.urbanclap.checkoutcart.frame_work.cart.b` / `ICart.java`): Core cart contract exposing item mutation and retrieval methods (`a`, `b`).
   - `CartCallback` (`com.urbanclap.checkoutcart.frame_work.cart.a` / `CartCallback.java`): UI dispatch listener notified on cart item mutations (`b`, `c`).
2. **`frame_work.market`**:
   - `MarketManager` (`com.urbanclap.checkoutcart.frame_work.market.b` / `MarketManager.java`): Orchestrates section listings, navigation headers, and cart synchronization. Uses Builder pattern `MarketManager$Builder` (`b$a`).
   - `Section` (`com.urbanclap.checkoutcart.frame_work.market.c` / `Section.java`): Data model representing a catalog section (`a: String` sectionId/title, `b: List` items).
   - `ItemData` (`com.urbanclap.checkoutcart.frame_work.market.a` / `ItemData.java`): Represents item UI payloads.
3. **`frame_work.market.interfaces`**:
   - `IItemViewHolder` (`IItemViewHolder.java`): Enforces `onBindView(ItemData)`.
   - `IMarketView` (`IMarketView.java`): Contract for container views hosting market lists.
   - `MarketCallbacks` (`MarketCallbacks.java`): View lifecycle and item click dispatchers (`a`, `d`, `i`, `j`).
4. **`frame_work.navigation_bar`**:
   - `INavigationBar` (`INavigationBar.java`): Contract for horizontal section jump bars (`a`, `b`, `clear`, `getView`).
   - `INavigationFactory` (`INavigationFactory.java`): Instantiates navigation chips.
   - `NavigationItemView` (`NavigationItemView.java`): Interactive horizontal chip with `OnClickListener`.
   - `NavigationHorizontalScroll` (`com.urbanclap.checkoutcart.utils.b`): Smooth scrolling horizontal category navigation bar.
5. **`frame_work.sticky`**:
   - `IStickyView` (`IStickyView.java`): Enforces sticky view attachment contract.
   - `IStickyViewItem` (`IStickyViewItem.java`): Individual sticky item contracts for bottom cart summaries.
6. **`market_impl.recycler_view_market`**:
   - `RecyclerMarketManager` (`d.java`): Extends `MarketManager`, implements `CartCallback`. Coordinates `RecyclerView`, `LinearLayoutManager`, and `LinearSmoothScroller` (`d$a`) to scroll smoothly to sections when sticky navigation chips are tapped.
   - `RecyclerViewAdapter` (`e.java`): Manages item pools (`ItemPool`, `ItemPoolObject`), item factory (`RecyclerItemFactory`), and scroll callbacks (`RecyclerViewScrollCallbacks`).
   - `RecyclerItemViewHolder` (`c.java`): Base ViewHolder holding reference to `CartCallback`.

### 2.2 Client-Side Cart Persistence: Room SQLite Schema
In `classes5.dex`, Urban Company uses Android Jetpack Room (`UCDatabase_Impl.java`) for local cart persistence:

```sql
CREATE TABLE IF NOT EXISTS `packageItems` (
  `itemId` TEXT NOT NULL,
  `quantity` INTEGER NOT NULL,
  `sectionId` TEXT NOT NULL,
  `categoryKey` TEXT NOT NULL,
  `cityKey` TEXT NOT NULL,
  `metaDataJson` TEXT,
  `updatedAt` INTEGER NOT NULL,
  PRIMARY KEY(`itemId`)
);

CREATE TABLE IF NOT EXISTS `questions` (
  `questionId` TEXT NOT NULL,
  `questionType` TEXT NOT NULL,
  `cityKey` TEXT NOT NULL,
  `categoryKey` TEXT NOT NULL,
  `updatedAt` INTEGER NOT NULL,
  PRIMARY KEY(`questionId`)
);
```

#### Authentic Cart Mutations (Extracted SQL Statements)
- **Increment item**: `UPDATE packageItems SET quantity = quantity + 1, updatedAt = CURRENT_TIMESTAMP WHERE itemId = ?`
- **Decrement item**: `UPDATE packageItems SET quantity = quantity - 1, updatedAt = CURRENT_TIMESTAMP WHERE itemId = ? AND quantity > 0`
- **Delete item**: `DELETE FROM packageItems WHERE itemId = ?`
- **Scope Purge / Reset**: `DELETE FROM packageItems WHERE categoryKey = ? AND cityKey = ?`
- **Active Cart Query**: `SELECT * FROM packageItems ORDER BY updatedAt DESC`

### 2.3 Cart Business Models (`ucshared.models.uccart` & `create_request`)
- `CartRepository` (`com.urbanclap.urbanclap.ucshared.models.uccart.c`):
  - State observation via `MutableLiveData` (items, total amount, validation status, sticky bar visibility).
  - In-memory `HashMap` mirrors local DB to prevent UI jank.
  - Multi-market constraint: A cart is strictly scoped to `(categoryKey, cityKey)`. Switching categories triggers purge or prompt.
- `PackageCartItem` (`PackageCartItem.java`):
  - `a: NewPackageItemModel`: Catalog item definition.
  - `b: String`: Unique cart item ID.
  - `d: boolean`: Selection status.
  - `e: boolean`: Validation status.
  - `ItemType`: Enum differentiating standard services vs package bundles.
- `AddButton2` (`com.urbanclap.urbanclap.widgetstore.add_button_2.AddButton2`):
  - Reactive 3-state CTA: `ADD` (state 0) -> `COUNTER [- 1 +]` (state 1) -> `LOADING` (state 2).
  - Callbacks: `setIncrementCallback`, `setDecrementCallback`, `setQuantity`, `setButtonType`.
- `AddButtonNudge`: Displays animated pricing savings / discounts when adding items.

---

## 3. Booking Lifecycle & Scheduling Architecture

### 3.1 Booking States & Lifecycle
Extracted constants and models confirm the authentic lifecycle state machine for Urban Company bookings:
1. `REQUESTED`: Initial state when booking payload is submitted (`PostRequest`). Professional matching initiated.
2. `CONFIRMED`: Professional assigned and slot locked (`BookingsStatusResponseModel`).
3. `RESCHEDULED`: Slot modified via `RescheduleRequestHandler` / `SingleSelectOptionActivity`.
4. `IN_PROGRESS`: Professional arrived and service execution underway (`KEY_IN_PROGRESS_LABEL`).
5. `COMPLETED`: Service finalized, OTP verified, payment settled (`COMPLETED_STATES`, `RESPONSE_COMPLETED_REASON_SUCCESS`).
6. `CANCELLED`: Order cancelled by user or timeout (`STOP_REASON_CANCELLED_BY_APP`, `RESULT_REQUEST_CANCELLED`).

### 3.2 Scheduling State Machine & Slot Models
- `ScheduledBookingFlow` (Kotlin Enum in `ScheduledBookingsModel.kt`):
  - `OPT_IN`: First-time scheduled frequency opt-in (e.g. weekly/monthly cleaning).
  - `MODIFY`: Altering existing recurrence or frequency.
  - `RESCHEDULE`: Moving an upcoming booking instance to a different date/slot.
- `ScheduledBookingContext` (`ScheduledBookingContext.kt`):
  - `bookingId: String`
  - `bookingTime: String`
  - `startDate: Long`
  - `endDate: Long`
  - `optInId: String`
  - `optedFrequency: String`
  - `planId: String`
  - `actionKey: String`, `ctaActionKey: String`
- `QuestionSchedulerModel` (`QuestionSchedulerModel.java`):
  - Embedded in question-based checkout flow (`QuestionBaseModel`).
  - Fields: `addressId`, `bookingTime`, `bookingEndTime`, `lat`, `lng`, `locationAccuracy`, `preferredProvider`, `SlotModel`.
  - Methods: `validateAnswer()`, `shouldAddToCraObject()`, `getAnswerTags()`.
- `TimeSlot` (`TimeSlot.java`):
  - `a: String`: Time window label (e.g. `09:00 AM - 10:00 AM`).
  - `b: boolean`: Slot availability flag.
  - `c: boolean`: User selection flag.
- `SchedulerDateTimeSlotsEntityCopy`:
  - Contains slots array, `ReminderModel`, `UcAddress`, `PaymentDisplayModelCopy`.
  - Contains `HappyHourSchedulerModelCopy`: Non-peak slot discount model (`happyHourId`, discounted pricing).

---

## 4. Service Taxonomy, Catalogue & Pricing Models

### 4.1 Service Taxonomy & Category Hierarchy
Urban Company organizes services into a 4-level hierarchy:
1. **L1 Root Category**: `Category` (`postbox.request_models.common.Category` / `Category.kt`):
   - `mId`, `mKeyname` (e.g., `salon_for_women`, `appliance_repair`, `home_painting`).
   - `mDisplayName`, `displayText`, `mColor`, `mFontName`, `mOrderIndex`, `pictureObject`.
   - `gsv: Double` (Gross Service Value benchmark).
   - Flow flags: `isEnableFastBookingFlow`, `isTwoClickBookingEnabled`, `isSinglePageQnAEnabled`, `isProviderPreferenceEnabled`, `mIsLuminosityEnabled`.
2. **Category Questions & Discovery**: `CategoryQuestions` (`CategoryQuestions.java`):
   - `category_key`, `categoryQuestionsId`, `title`.
   - `categoryNameModel`: `categoryNameSingular`, `categoryNamePlural`, `categoryNameArticle`, `categoryNameService`.
   - `minimumBookingAmount: int` (Minimum order threshold rule).
   - `taxModel: TaxModel`, `rateCardInfo: RateCardInfo`, `voucherDetails: VoucherDetails`.
3. **Luminosity / Media Landing Page**:
   - `CategoryLandingPageResponseModel`: `templates: List`, `subscriptionDetail`, `is_luminosity_enabled`.
   - `CategoryLandingPageHeaderStoriesViewHolder`: Video/Image story banners powered by `SimpleExoPlayer` and `UcCarouselView`.
4. **Service Packages & Items**: `NewPackageItemModel` (`NewPackageItemModel.java`):
   - `uniqueItemId: String`, `itemKey: String`, `bundleId: String`, `carePackagePlanId: String`.
   - `title: String`, `subtitle: String`, `titleColor: String`.
   - `duration: Duration`: Estimated execution time.
   - `price: PriceModel`: Standard, discounted, and lookup prices.
   - `customerRatings: CustomerRatingsModel`, `ratingsAndReviews: List`.
   - `selectButtonModel: SelectButtonModel`: Action button configuration.
   - `serviceItemSubtype`: Controls tweakable vs default layout (`TweakableSubtypeController`, `DefaultSubtypeController`).
5. **Variants**: `Variant` & `VariantDetails` (`Variant.kt`):
   - `name: String`, `description: String`, `rating: Double`, `review: String`.
   - `bullets: List<String>`, `image: PictureObject`.
   - `attributes: Object`: Parameterized options (e.g. 1 BHK vs 2 BHK, foam vs water wash).
   - `prices: VariantPrices`: `currentPrice: double`, `strikedOffPrice: double`.
   - `maxQuantity: Integer`.
6. **Add-Ons**:
   - `AddOnDialogFragment` / `AddOnsManager` (`AddOnsManager.kt`).
   - `AddOnsDetailsRequestModel` (`packages: List`, `category_key`, `city_key`, `location`).
   - Triggered post-selection or within bottom sheet before final checkout transition.

### 4.2 Dynamic Pricing & Surge Logic
- `DynamicFragmentPricingManager` (`ucshared.pricing_strategy.b`):
  - Interface `IDynamicFragmentPricingStrategy`: `fetchItemValues()`, `fetchLookUpModelFromKeyWithFallBack()`, `onItemChanged()`.
  - Action listener `DynamicFragmentPricingActionListner`: `updateSubtotal()`, `updateLookUpKeyItemsPrices()`, `updateOriginalPriceMap()`, `toggleLoadingState()`.
- Surge Pricing Models:
  - `DayLevelSurgeDetailsModel`: Holds `SurgeBannerDetailsModel` and `SurgeIconDetails`.
  - `SurgeObject`: `type: String`, `value: Integer`, `surgeText: SurgeText`, `footerText: String`.
- Convenience Charges:
  - Tracked via `info_convenience_charges_clicked` and `summary_selected_convenience_charges_clicked`.
- Happy Hour Dynamic Discounts:
  - `HappyHourManager` (`HappyHourManager.kt`): Controls `MutableLiveData<HappyHourCartModel>` allowing discounted slot booking during technician idle windows.
