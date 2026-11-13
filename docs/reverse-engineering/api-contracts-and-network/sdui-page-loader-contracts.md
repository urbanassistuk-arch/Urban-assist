# Server-Driven UI (SDUI / Nebula) Architecture & Page Loader Contracts

## Executive Architectural Summary

Urban Company renders customer journeys, catalogue listings, slot pickers, and post-booking dashboards using a proprietary **Server-Driven UI (SDUI)** engine known internally as **Nebula**. 

Instead of hardcoding presentation layouts into React Native or Android client binaries, Urban Company decouples UI structure and state from client releases. The server delivers:
1. **`layout`**: An abstract structural tree defining visual containers, grids, alignment rules, shimmer skeletons, and widget identifiers.
2. **`dataStore`**: A normalized key-value data repository containing entities, prices, localized text strings, media URLs, CTA actions, and event bindings.
3. **`pageMetadata`**: Navigation titles, back-button configurations, refresh triggers, and analytics tracking context.

At runtime, the React Native client's **Nebula Runtime Engine** hydrates the layout tree by querying the `dataStore` for each widget's bound properties, rendering native views with zero client-side business logic.

---

## 1. The 191 Page Loader (PL) Endpoints

Urban Company designates SDUI endpoints as **Page Loaders (PL)**. These endpoints power 191 distinct mobile screens, bottom sheets, and modal drawers across 8 gateways:

```
Total Page Loader Endpoints: 191
├── /v2/growth: 77 screens (Homescreen, Curation, Minified Listing, Variants, Linked Packages, Coupons, AI Facial Analysis)
├── /v2/marketplace: 60 screens (Checkout Slots, Reschedule Slots, Booking Details, Cancellation BottomSheet, SOS)
├── /v2/delivery: 21 screens (BPR Dashboard, Live Map Updates, Proof of Work, Handshakes, Safety Verifications)
├── /v2/supply: 11 screens (Partner Appliance Dashboards, Genuine Product Audits, Review Cameras)
├── /v2/monet: 10 screens (Payment Options, Wallet Dashboard, Gift Card Purchase, Payout Screens)
├── /v2/communication-gateway: 8 screens (Chat Layout, History, Voice Notes Intro, VoIP Video Consultations)
├── /v2/appliance-gateway: 3 screens (Smart Lock Guest Screens, RO Address Screens, AC Presentation)
└── /v2/platform-gateway: 1 screen (Mandatory Consent & Legal Terms)
```

### 1.1 Complete Domain Index of Page Loader Endpoints

#### A. Growth Gateway Page Loaders (`/v2/growth` — 77 Endpoints)
- **Catalogue & Discovery**:
  - `/v2/growth/customerHomescreen/getCategoryNavigationScreen`: Main category grid and jump navigation.
  - `/v2/growth/customerHomescreen/getCurationPage`: Campaign landing pages (e.g. Diwali Cleaning, Summer AC).
  - `/v2/growth/customerHomescreen/getDiscoveryScreen`: Search and category discovery page.
  - `/v2/growth/customerJourney/getMinifiedListingPage`: Core service catalog with horizontal jump tabs, package cards, and sticky cart bar.
  - `/v2/growth/customerJourney/getVariantsScreen`: Service variant bottom sheet (e.g., 1 AC vs 2 ACs, Foam vs Classic).
  - `/v2/growth/customerJourney/getLinkedPackagesScreen`: Recommended add-on services sheet.
  - `/v2/growth/customerJourney/getEditablePackageDetailScreen`: Custom package configurator.
  - `/v2/growth/customerJourney/getProductHelpBottomSheet`: Contextual help and service scope explanation.
  - `/v2/growth/customerJourney/getCouponsAndOffersPageV2`: Promo codes, UC Plus membership discounts, and offer cards.
  - `/v2/growth/customerJourney/getEditJourneyConfirmationSheet`: Confirmation modal when altering cart category.
- **Smart Appliances Onboarding**:
  - `/v2/growth/Appliances/getAppliancesHomeScreen`, `/v2/growth/Appliances/getApplianceOnboardingScreen`, `/v2/growth/Appliances/getApplianceSetupScreen`, `/v2/growth/Appliances/getWifiSetupScreen`
  - `/v2/growth/appliances/getHomeScreen`, `/v2/growth/appliances/getOnboardingScreen`, `/v2/growth/appliances/getDetailsScreen`, `/v2/growth/appliances/getSetupScreen`, `/v2/growth/appliances/getSetupInstructionsScreen`, `/v2/growth/appliances/getWifiSetupScreen`
- **AI Skin & Facial Analysis**:
  - `/v2/growth/facialAnalysis/getFacialAnalysisPL`: Camera scanning screen for AI facial diagnostics.
  - `/v2/growth/skinAnalysis/getSkinAnalysisReportPL`: Personalized salon and dermatological diagnostic report.
- **Gifting, Rewards & Referrals**:
  - `/v2/growth/gifting/getGiftsListPage`, `/v2/growth/gifting/getGiftDetailPage`, `/v2/growth/gifting/getStandaloneGiftDetailPage`
  - `/v2/growth/rewards/getScratchCardPageData`, `/v2/growth/customerReferrals/createInviteScreenData`
- **Quotes & Scoping**:
  - `/v2/growth/quote/getLeadPageData`, `/v2/growth/quote/getMultiQuoteDetailsScreen`, `/v2/growth/quote/getContractorProfileScreen`, `/v2/growth/quote/getLeadDetailsScreen`

#### B. Marketplace Gateway Page Loaders (`/v2/marketplace` — 60 Endpoints)
- **Capacity & Slots (`capacityOrionPL`)**:
  - `/v2/marketplace/capacityOrionPL/customerFacing/getCheckoutSlotPage`: Primary slot picker (date tabs, morning/afternoon/evening grids, surge badges).
  - `/v2/marketplace/capacityOrionPL/customerFacing/getCheckoutJourneySlotPage`: Multi-service booking slot synchronization.
  - `/v2/marketplace/capacityOrionPL/customerFacing/getRescheduleSlotPage`: Slot selector configured for free rescheduling.
  - `/v2/marketplace/capacityOrionPL/customerFacing/getManageScheduledBookingSlotPage`: Recurring slot management screen.
  - `/v2/marketplace/capacityOrionPL/customerFacing/getCancelAndRescheduleReasonsBottomPage`: Cancellation reason selector.
  - `/v2/marketplace/capacityOrionPL/customerFacing/getRescheduleCancellationBottomSheet`: Cancellation policy review sheet.
  - `/v2/marketplace/capacityOrionPL/customerFacing/getBPRSlotPage`: Technician arrival reschedule sheet.
  - `/v2/marketplace/capacityOrionPL/customerFacing/getPlanEditSlotPage`: Custom renovation plan slot picker.
- **Booking Management & Policies**:
  - `/v2/marketplace/booking/getBookingsList`: Active and historical bookings list screen.
  - `/v2/marketplace/booking/getBookingPageData`: Full booking details screen.
  - `/v2/marketplace/booking/getCancellationPolicyBottomSheetData`: Fee breakdown bottom sheet.
  - `/v2/marketplace/policyDisplay/getPlanPolicyBottomSheet`: Service warranty and insurance terms sheet.
  - `/v2/marketplace/policyDisplay/getRequestCancellationRescheduleBottomSheet`: Multi-category cancellation terms.
  - `/v2/marketplace/feeWaiver/getRequestFeeWaiverBottomSheet`: Waiver request sheet.
- **Emergency Safety & Support**:
  - `/v2/marketplace/sos/getSOSScreenPL`: Real-time emergency escalation sheet.
  - `/v2/marketplace/sos/getSafetyCallScreenPL`: Direct VoIP safety call screen.
  - `/v2/marketplace/ticket/getLowServiceRatingRecoveryScreen`: Customer retention sheet for poor ratings.
  - `/v2/marketplace/chatHC/getMyBookingsPage`, `/v2/marketplace/chatHC/getHomeScreenPL`, `/v2/marketplace/chatHC/getLineItemSelectorPL`

#### C. Delivery & Fulfillment Gateway Page Loaders (`/v2/delivery` — 21 Endpoints)
- **Booking Post Request (BPR)**:
  - `/v2/delivery/bpr/getBookingPostRequestPage`: Central live tracking screen (`bprScreenV2`).
  - `/v2/delivery/bpr/proofOfWork/getProofOfWorkScreen`: Before/after service verification photos.
  - `/v2/delivery/bpr/getEditSubscriptionBottomSheet`: Recurring booking interval editor.
- **Digital Handshake & Pricing**:
  - `/v2/delivery/basePriceClosure/handshake/getPostBookingHandshakeScreen`: In-person scope expansion modal.
  - `/v2/delivery/categoryPlaybookInstance/getDetailsPage`, `/v2/delivery/categoryPlaybookInstance/getPaymentSummaryPage`
- **Household Safety Protocols**:
  - `/v2/delivery/safety/household/getPreRequestVerificationPage`: Pre-service COVID-19/health declaration.
  - `/v2/delivery/safety/household/getSelfieSubmissionPage`, `/v2/delivery/safety/household/getSelfieVerificationResultPage`
  - `/v2/delivery/safety/household/getIdentificationPage`, `/v2/delivery/safety/household/getDeclerationPage`
- **Audits & Quality Assurance**:
  - `/v2/delivery/jobAuditPage/getAuditListPage`, `/v2/delivery/jobAuditPage/getAuditTaskPage`, `/v2/delivery/jobAuditPage/getProofsAuditPage`, `/v2/delivery/jobAuditPage/getAuditMediaPreviewPage`

#### D. Monetization Gateway Page Loaders (`/v2/monet` — 10 Endpoints)
- `/v2/monet/customers/getPaymentOptionsScreen`: Comprehensive checkout payment options screen (Cards, UPI, Netbanking, Wallets, Cash After Service).
- `/v2/monet/customers/getPaymentOptionsScreenForJourneyResumption`: Resumed draft order payment selector.
- `/v2/monet/customers/getWalletPageData`: User wallet balance and transaction ledger.
- `/v2/monet/customers/getAddMoneyPageData`: Wallet top-up amount selector.
- `/v2/monet/customers/getGiftCardPurchasePageData`, `/v2/monet/customers/getGiftCardHistoryPageData`
- `/v2/monet/customers/managePaymentOptionsScreen`: Saved credit/debit card management.
- `/v2/monet/providers/getPaymentOptionsScreen`, `/v2/monet/providers/managePaymentOptionsScreen`

#### E. Communication Gateway Page Loaders (`/v2/communication-gateway` — 8 Endpoints)
- `/v2/communication-gateway/chat/getLayout`: Customer-partner in-app messaging screen.
- `/v2/communication-gateway/chat/getHistoryLayout`: Chat thread history loader.
- `/v2/communication-gateway/chat/bot/getLayout`: Automated bot support triage screen.
- `/v2/communication-gateway/chat/getVoiceNotesIntroPL`: Voice notes onboarding bottom sheet.
- `/v2/communication-gateway/chat_socket_io/getChatPage`: Live WebSocket chat screen.
- `/v2/communication-gateway/voicebot/getCallScreen`: Automated voicebot call screen.
- `/v2/communication-gateway/voip/getCallScreen`: Real-time VoIP audio/video consultation screen.
- `/v2/communication-gateway/consent_management/getUserSettingsPage`: Privacy and marketing communication preferences.

#### F. Supply, Appliance & Platform Page Loaders (15 Endpoints)
- `/v2/appliance-gateway/presentation/product/getGuestScreen`, `/v2/appliance-gateway/presentation/product/getScreen`, `/v2/appliance-gateway/presentation/ro/getApplianceAddressPage`
- `/v2/supply/appliances/getScreenDetails`, `/v2/supply/appliances/getWaterConsumptionScreen`, `/v2/supply/product/getGenuineProductsPage`, `/v2/supply/product/getProductReviewScreen`, `/v2/supply/review/getCustomerRequestReviewScreen`, `/v2/supply/review/getReviewCameraScreen`
- `/v2/platform-gateway/consentManagement/policy/getMandatoryConsentPage`: Mandatory legal terms and privacy policy consent screen.

---

## 2. Nebula Widget Taxonomy & Component Contracts

The Nebula SDUI engine organizes views into a strict layout hierarchy:

```
PageLoaderResponse
└── layout
    └── Root Container (BASE_LAYOUT / HEADER_LAYOUT / GRID_LAYOUT)
        └── Sections (ScrollStack / CENTERLAYOUTS / FullWidthItemType)
            └── Widgets (ADS_PRIMARY_WIDGET, BOLT_WIDGET, etc.)
                └── Cards (FULL_WIDTH_CARD, PACKAGE_CARD, etc.)
                    └── Items (LINE_ITEM, ICON_ITEM, CTA_ITEM)
```

### 2.1 Core Layout Containers
1. **`BASE_LAYOUT`**: Standard vertical scrolling container with sticky header and bottom bar slots.
2. **`HEADER_LAYOUT`**: Top app bar containing navigation icons, dynamic search bars, and locality indicators.
3. **`GRID_LAYOUT`**: 2-column or 3-column uniform grid used for category landing pages and service icons.
4. **`CENTERLAYOUTS`**: Centered modal dialog or alert container with background scrim.
5. **`FullWidthItemType`**: Edge-to-edge section container supporting horizontal padding and background tints.
6. **`ScrollStack`**: Horizontal scroll container with snap-to-item behavior (used for date selectors and promotional carousels).

### 2.2 Core Nebula Widget Catalog

| Widget Identifier | Functional Purpose | Bound Datastore Entities | Rendered Native Component |
|---|---|---|---|
| **`ADS_PRIMARY_WIDGET`** | High-priority hero carousel banner with promotional discounts, video previews, and one-tap deep links. | `dataStore.bannerWidgets`, `dataStore.tracking_data` | Swiper with auto-paging, aspect-ratio scaling, and impression trackers. |
| **`ADS_SECONDARY_WIDGET`** | Mid-page promotional banner with category upsells and UC Plus subscription banners. | `dataStore.adsSecondary` | Compact banner card with chevron CTA. |
| **`ADS_L2_WIDGET` / `ADS_L3_WIDGET`** | Contextual banners placed inside L2/L3 category sub-pages. | `dataStore.l2Ads` | Mini promotional chip. |
| **`BOLT_WIDGET`** | High-velocity micro-interaction card (e.g. 1-click slot re-selection, quick repeat booking, instant coupon apply). | `dataStore.boltActions`, `dataStore.boltCurrentValue` | Interactive chip with inline loading spinner and optimistic state update. |
| **`SAVE_CARD_CURRENT_VALUE_BOLT_WIDGET`** | Form-integrated Bolt widget that persists user selection into the active checkout draft order. | `dataStore.savedValues` | Radio toggle card with auto-save callback. |
| **`CUSTOMIZATION_WIDGET`** | Wizard step widget for custom options (e.g. hair length, AC brand, room count). | `dataStore.customizationSteps`, `dataStore.selectedSteps` | Stepper with radio options, visual thumbnails, and validation rules. |
| **`PACKAGE_CARD_WIDGET`** | Primary service catalogue item card with title, rating, time estimate, discounted price, and add/increment buttons. | `dataStore.packagesData`, `dataStore.selectedPackages` | Multi-line card with expandable "View Details" drawer and atomic counter. |
| **`PACKAGE_FULL_WIDTH_CARD`** | Extended service card displaying inclusions, exclusions, and warranty badges. | `dataStore.fullWidthPackages` | Full-width container with collapsible bullet lists. |
| **`REQUEST_STATE_WIDGET`** | Live booking status tracker displaying technician photo, OTP, arrival time, and call button. | `dataStore.requestStatusLiveActivity`, `dataStore.requestDetails` | Sticky top/bottom card with progress bar and Agora VOIP launch action. |
| **`CLOSE_HOMESCREEN_REQUEST_STATE_WIDGET`** | Action widget enabling users to dismiss or minimize the active booking tracker on the homescreen. | `dataStore.requestStateDismiss` | Dismissible banner with close icon. |
| **`LAZY_LOADER_WIDGET`** | Asynchronous placeholder widget that triggers pagination or deferred secondary data loading upon scroll intersection. | `dataStore.lazyLoaderConfig` | Shimmer skeleton connected to an intersection observer. |
| **`CONCIERGE_ENTRY_WIDGET`** | Direct entry point to Urban Company VIP concierge support. | `dataStore.concierge` | Gradient floating action card. |
| **`CALL_FAB_WIDGET_TYPE`** | Floating action button initiating masked phone calls to assigned professionals. | `dataStore.callFabConfig` | Circular floating action button with phone icon. |
| **`ADDRESS_AND_PROFILE_BAR_WIDGET_ID`** | Top navigation bar displaying selected locality and user avatar. | `dataStore.headerData.locationSelectorEvent` | Horizontal bar with pin icon, address string, and down arrow. |

---

## 3. Client-Side Datastore Hydration & State Synchronization

Urban Company's SDUI engine solves the over-fetching and view-state synchronization problems through **Normalized Datastore Hydration**.

### 3.1 Separation of Layout and Data

A Page Loader response separates structural pointers from entity state:
- The `layout` tree contains only structural nodes and IDs (e.g. `widgetId: "package_card_split_ac_service"`).
- The `dataStore` contains the canonical data object mapped under that ID (or under normalized domain paths such as `dataStore.skus`, `dataStore.selectedPackages`, `dataStore.dimensions.cityKey`).

### 3.2 The Hydration Lifecycle

The client hydration cycle follows a 5-stage state machine:

```
[Server PL Request]
        │
        ▼
1. Shimmer Pre-Paint (pageLoader/paintBeforeLoad)
   - Native client mounts designated Shimmer Layout (e.g. MINIFIED_LISTING_SHIMMER_LAYOUT)
        │
        ▼
2. Network Response Ingestion
   - Response envelope unpacked: { layout, dataStore, pageMetadata }
        │
        ▼
3. Atomic Datastore Hydration (_dataStoreUpdates)
   - Server dataStore is deeply merged into client Redux / Datastore state
   - Active filters and draftOrderId are bound
        │
        ▼
4. Structural Tree Resolution (loadPage)
   - Nebula engine traverses layout nodes
   - Resolves each widgetId against merged Datastore
   - Replaces shimmer nodes with live native components
        │
        ▼
5. Interactive Action Binding (onTapActionDataStore)
   - Dynamic click handlers (navigation, package add, slot select, modal open) are bound
```

### 3.3 Shimmer State Machine

To deliver instantaneous perceived performance, every Page Loader endpoint defines a corresponding shimmer skeleton:

| Target Screen | Shimmer Layout Identifier | Rendered Skeletons |
|---|---|---|
| Minified Listing Screen | `MINIFIED_LISTING_SHIMMER_LAYOUT` | Horizontal category tab bar + 4 stacked package cards with animated gradient shimmer. |
| Coupons & Offers Page | `COUPONS_AND_OFFERS_V2_SHIMMER_LAYOUT` | Promo banner card + 3 dashed coupon ticket outlines. |
| Post-Booking Dashboard | `BPR_DWEB_SHIMMER_LAYOUT` | Circular provider avatar skeleton + map rectangle + checklist lines. |
| Add Tip Bottom Sheet | `ADD_TIP_SHEET_SHIMMER_LAYOUT` | Preset tip circular chips (₹50, ₹100, ₹150) + text input box. |
| Policy Bottom Sheet | `POLICY_BOTTOM_SHEET_SHIMMER_LAYOUT` | Paragraph text blocks with varying widths (80%, 95%, 60%). |
| Editable Package Screen | `EDITABLE_PACKAGE_SCREEN_LAYOUT` | Accordion step containers with checkbox placeholders. |

---

## 4. Formal JSON Schema & Structural Specifications

### 4.1 Page Loader Response Envelope Schema
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "PageLoaderResponse",
  "type": "object",
  "required": ["isError", "success"],
  "properties": {
    "isError": { "type": "boolean" },
    "success": {
      "type": "object",
      "required": ["data"],
      "properties": {
        "message": { "type": "string" },
        "data": {
          "type": "object",
          "required": ["layout", "dataStore"],
          "properties": {
            "pageMetadata": {
              "type": "object",
              "properties": {
                "title": { "type": "string" },
                "showBackButton": { "type": "boolean" },
                "screenAlias": { "type": "string" },
                "screenType": { "type": "string" },
                "analyticsEventName": { "type": "string" }
              }
            },
            "layout": {
              "type": "object",
              "required": ["id", "type", "sections"],
              "properties": {
                "id": { "type": "string" },
                "type": { "type": "string", "enum": ["BASE_LAYOUT", "HEADER_LAYOUT", "GRID_LAYOUT", "CENTERLAYOUTS"] },
                "shimmerLayout": { "type": "string" },
                "sections": {
                  "type": "array",
                  "items": { "$ref": "#/definitions/LayoutSection" }
                }
              }
            },
            "dataStore": {
              "type": "object",
              "additionalProperties": true
            }
          }
        }
      }
    }
  },
  "definitions": {
    "LayoutSection": {
      "type": "object",
      "required": ["id", "type", "widgets"],
      "properties": {
        "id": { "type": "string" },
        "type": { "type": "string", "enum": ["FullWidthItemType", "ScrollStack", "GridSection"] },
        "horizontalAlignment": { "type": "string", "enum": ["LEFT", "CENTER", "RIGHT", "SPACE_BETWEEN"] },
        "widgets": {
          "type": "array",
          "items": { "$ref": "#/definitions/WidgetReference" }
        }
      }
    },
    "WidgetReference": {
      "type": "object",
      "required": ["widgetId", "widgetType", "dataStorePath"],
      "properties": {
        "widgetId": { "type": "string" },
        "widgetType": { "type": "string" },
        "dataStorePath": { "type": "string" },
        "visibleCondition": { "type": "string" }
      }
    }
  }
}
```

### 4.2 Concrete Payload Example: `getCheckoutSlotPage`
Below is a concrete payload demonstrating how `/v2/marketplace/capacityOrionPL/customerFacing/getCheckoutSlotPage` delivers an interactive slot picker:

```json
{
  "isError": false,
  "success": {
    "data": {
      "pageMetadata": {
        "title": "Select Date & Time",
        "showBackButton": true,
        "screenAlias": "CheckoutSlotPage",
        "analyticsEventName": "viewed_checkout_slot_page"
      },
      "layout": {
        "id": "checkout_slot_layout",
        "type": "BASE_LAYOUT",
        "shimmerLayout": "SLOT_PICKER_SHIMMER_LAYOUT",
        "sections": [
          {
            "id": "date_carousel_section",
            "type": "ScrollStack",
            "horizontalAlignment": "LEFT",
            "widgets": [
              {
                "widgetId": "date_carousel_widget",
                "widgetType": "BOLT_WIDGET",
                "dataStorePath": "dataStore.onTapActionDataStore.dateStackTapActionDS"
              }
            ]
          },
          {
            "id": "slot_grid_section",
            "type": "FullWidthItemType",
            "widgets": [
              {
                "widgetId": "morning_slots_widget",
                "widgetType": "BOLT_WIDGET",
                "dataStorePath": "dataStore.onTapActionDataStore.slotGridTapActionDS.morning"
              },
              {
                "widgetId": "afternoon_slots_widget",
                "widgetType": "BOLT_WIDGET",
                "dataStorePath": "dataStore.onTapActionDataStore.slotGridTapActionDS.afternoon"
              },
              {
                "widgetId": "evening_slots_widget",
                "widgetType": "BOLT_WIDGET",
                "dataStorePath": "dataStore.onTapActionDataStore.slotGridTapActionDS.evening"
              }
            ]
          },
          {
            "id": "footer_proceed_section",
            "type": "FullWidthItemType",
            "widgets": [
              {
                "widgetId": "checkout_footer_widget",
                "widgetType": "BOLT_WIDGET",
                "dataStorePath": "dataStore.checkoutBottomFooter"
              }
            ]
          }
        ]
      },
      "dataStore": {
        "dimensions": {
          "cityKey": "city_delhi_v2",
          "draftOrderId": "draft_ord_9823101"
        },
        "onTapActionDataStore": {
          "dateStackTapActionDS": {
            "selectedDate": "2026-11-01",
            "dates": [
              { "date": "2026-11-01", "dayName": "Sun", "dayNumber": "01", "isAvailable": true, "badge": "Happy Hour (₹50 Off)" },
              { "date": "2026-11-02", "dayName": "Mon", "dayNumber": "02", "isAvailable": true, "badge": null },
              { "date": "2026-11-03", "dayName": "Tue", "dayNumber": "03", "isAvailable": true, "badge": null },
              { "date": "2026-11-04", "dayName": "Wed", "dayNumber": "04", "isAvailable": false, "badge": "Sold Out" }
            ]
          },
          "slotGridTapActionDS": {
            "morning": [
              { "slotId": "slot_08_00", "timeString": "08:00 AM", "isAvailable": true, "surgeFee": 0 },
              { "slotId": "slot_09_00", "timeString": "09:00 AM", "isAvailable": true, "surgeFee": 0 },
              { "slotId": "slot_10_00", "timeString": "10:00 AM", "isAvailable": false, "surgeFee": 0 }
            ],
            "afternoon": [
              { "slotId": "slot_13_00", "timeString": "01:00 PM", "isAvailable": true, "discount": 50 },
              { "slotId": "slot_14_00", "timeString": "02:00 PM", "isAvailable": true, "discount": 50 }
            ],
            "evening": [
              { "slotId": "slot_17_00", "timeString": "05:00 PM", "isAvailable": true, "surgeFee": 49, "badge": "High Demand" },
              { "slotId": "slot_18_00", "timeString": "06:00 PM", "isAvailable": true, "surgeFee": 49, "badge": "High Demand" }
            ]
          }
        },
        "checkoutBottomFooter": {
          "isEnabled": true,
          "primaryCta": {
            "title": "Proceed to Checkout",
            "action": "action/updateSlotAndProceed",
            "targetEndpoint": "/v2/growth/customerJourney/updateSlot"
          }
        }
      }
    }
  }
}
```

---

## 5. Architectural Implementation Guide for `urban-assist`

When designing `urban-assist` packages and UI layers:
1. **Model SDUI Component Factories**: Construct a component factory in React / React Native that parses the `layout.sections` array and dynamically renders corresponding React components (`AdsPrimaryWidget`, `BoltWidget`, `PackageCardWidget`).
2. **Implement Datastore Context Provider**: Create a central React context / Zustand store holding the normalized `dataStore`. Widgets must read their state via property path queries (e.g. `useDatastorePath(props.dataStorePath)`).
3. **Handle Optimistic Actions**: Implement action interpreters for `action/reloadPage`, `action/updatePackageSelection`, and `action/updateSlotAndProceed` that optimistically update the client Datastore before awaiting backend RPC confirmation.
4. **Shimmer Skeletons**: Maintain mirror shimmer layouts matching `MINIFIED_LISTING_SHIMMER_LAYOUT` and `SLOT_PICKER_SHIMMER_LAYOUT` to preserve Urban Company's fluid visual experience.
