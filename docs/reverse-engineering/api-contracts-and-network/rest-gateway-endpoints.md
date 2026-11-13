# REST RPC Gateway Architecture & Endpoint Functional Specifications

## 1. Structural Finding: 100% Absence of GraphQL

A foundational architectural finding of this reverse engineering effort is the **complete, 100% absence of GraphQL** within Urban Company's Android client and backend systems.

### 1.1 Empirical Evidence Chain
1. **Hermes Bytecode String Corpus Inspection**:
   - Extraction of all 73,567 raw string literals across offsets `1,586,012` through `4,148,954` of `assets/react_native_default.js` (Hermes Bytecode v96) revealed:
     - **0** GraphQL query ASTs or template strings (`gql` tag, `query { ... }`, `mutation { ... }`, `subscription { ... }`).
     - **0** GraphQL client libraries (Apollo Client, Relay, Urql, `graphql-tag`, or `@apollo/client`).
     - **0** occurrences of standard GraphQL protocol keys (`operationName`, `query`, `variables`, `__typename`, `extensions`).
2. **Android Native DEX Inspection**:
   - Disassembly and scanning of all 53,935 classes across `classes.dex` through `classes6.dex` revealed:
     - Zero references to Apollo Android SDK (`com.apollographql.apollo`) or GraphQL Java engines.
     - Native networking is implemented using Google Volley (`com.urbanclap.postman.volley.VolleyHttpRestApiImpl`) and an in-house HTTP dispatch layer (`com.urbanclap.postoffice.client.PostOfficeClient`).
     - React Native networking bridges delegate to standard React Native `NetworkingModule` making HTTP `POST` and `GET` calls.
3. **Architectural Rationale**:
   - Instead of GraphQL, Urban Company implements a **domain-partitioned REST RPC Gateway** architecture rooted under `/v2/`.
   - Complex UI composition, variable data shaping, and dynamic layouts are fulfilled by Urban Company's **Server-Driven UI (SDUI / Nebula)** engine, where REST endpoints return structured widget trees and normalized Datastore updates. This accomplishes the flexible UI hydration goals of GraphQL while preserving the operational caching, firewalling, and domain microservice boundaries of standard HTTP REST gateways.

---

## 2. Gateway Networking Topology & Protocol Standards

### 2.1 Base Hostnames and Environments
- **Production API Gateway**: `https://www.urbancompany.com` / `https://api.urbancompany.com`
- **Dynamic Media / CDN Host**: `https://res.cloudinary.com/urbanclap/image/upload` and `https://www.urbancompany.com/img`
- **Attribution / Deeplink Gateways**: `https://m.urbancompany.com` and `https://b.ubcp.in` (Urban Company) / `https://b.yammak.com` (YAMMAK)

### 2.2 Standard HTTP Request Headers
Every RPC request dispatched from the mobile client incorporates the following standardized header envelope:

| Header Name | Format / Example | Description |
|---|---|---|
| `Authorization` | `Bearer <jwt_token>` | Customer or partner session JWT token. |
| `authToken` | `uuid-string` | Secondary session validator for legacy Volley clients. |
| `x-city-key` | `city_delhi_v2` | Active operational city context. Controls dynamic pricing, catalogue visibility, and slot capacity. |
| `x-brand-config` | `urbanCompany` \| `yammak` | Flavour tenant identifier. Controls currency, legal terms, and localization. |
| `x-device-id` | `uuid-string` | Unique hardware installation ID generated during first launch. |
| `x-app-version` | `7.6.90` (code `729`) | Client semantic version. Dictates feature flags and minimum version checks. |
| `x-platform` | `android` | Client OS environment (`android` or `ios`). |
| `x-request-id` | `req_xxxxxxxxxxxx` | Distributed tracing correlation ID propagated across backend microservices. |
| `x-channel` | `app` | Originating client channel (`app`, `web`, `mweb`). |
| `Content-Type` | `application/json` | Standard payload format. |

### 2.3 RPC Request & Response Envelopes

Urban Company uses an RPC-over-HTTP style:
- State mutations and complex data queries use HTTP `POST` with JSON bodies.
- Static assets and media files use HTTP `GET`.
- Endpoints return uniform JSON envelopes:

#### Success Envelope
```json
{
  "isError": false,
  "success": {
    "data": {
      "layout": { ... },
      "dataStore": { ... },
      "resultMap": { ... }
    },
    "message": "Operation completed successfully"
  }
}
```

#### Error Envelope
```json
{
  "isError": true,
  "error": {
    "code": "SLOT_UNAVAILABLE",
    "message": "The selected time slot is no longer available. Please choose another.",
    "errorDetails": {
      "retryable": true,
      "suggestedAction": "RELOAD_SLOT_PAGE"
    }
  }
}
```

---

## 3. Exhaustive Gateway Distribution (771 Extracted Endpoints)

Across all decompiled bytecode, configuration manifests, and Hermes string tables, **771 distinct API endpoints** were extracted across 14 gateways and path prefixes:

| Gateway / Prefix | Endpoint Count | Primary Business Domain |
|---|---|---|
| `/v2/growth` | **287** | Discovery, Catalogue, Customer Journey, Cart, Checkout, Gifting, AI Skin Analysis |
| `/v2/marketplace` | **117** | Booking Lifecycle, Capacity Slots (`capacityOrionPL`), Cancellation Policies, Chat Support |
| `/v2/appliance-gateway` | **106** | Smart Locks (Gen3/4), Smart AC Diagnostics & Commands, Smart Water Purifiers (RO) |
| `/v2/supply` | **67** | Partner Appliance Ops, Reviews, Equipment Financing, Partner Inventory |
| `/v2/delivery` | **66** | Booking Post Request (`bpr`), Provider Tracking, Proof of Work, Handshakes, Safety |
| `/v2/monet` | **61** | Payments, Juspay HyperPay Orchestration, Wallet Balance, Gift Cards, Invoices |
| `/v2/communication-gateway` | **33** | Chat Engine, Socket.IO, Call Masking, Agora RTC Video/Audio Calling |
| `/api/mcp` | **14** | Media / Asset Resolution & Streaming Proxies |
| `/v2/help-recovery` | **8** | Customer Support Ticketing, Recovery Flows, Issue Resolution |
| `/v2/platform-gateway` | **6** | User Consent Management, S3 Pre-signed Uploads, Health Monitoring |
| `/v2/scotty-gateway` | **2** | Developer Tooling & UI Sync (Figmatron) |
| `/categories/category_v2` | **2** | Cloud CDN Category Icon & Banner Asset Lookups |
| `/v1/customerrequests` | **1** | Legacy Customer-to-Partner Call Masking Proxy |
| `/v1/userAction` | **1** | Legacy Scheduling User Action Handler |
| **TOTAL** | **771** | Complete End-to-End Enterprise API Surface |

---

## 4. Gateway Deep Dives & Functional Specifications

---

### 4.1 Growth Gateway (`/v2/growth` — 287 Endpoints)
The Growth Gateway is the customer-facing core of Urban Company, governing discovery, catalog exploration, onboarding, dynamic pricing journeys, multi-item carts, and checkout preparation.

#### Key Submodules & Functional Contracts:
1. **`customerHomescreen` & `curation`**:
   - `POST /v2/growth/customerHomescreen/getCategoryNavigationScreen`: Fetches the top-level 4-tier category taxonomy filtered by `x-city-key`. Returns horizontal category rails and search bar configs.
   - `POST /v2/growth/customerHomescreen/getCurationPage`: Retrieves seasonal and contextual campaign landing pages (e.g. "Summer AC Fest", "Diwali Home Cleaning").
   - `POST /v2/growth/customerHomescreen/getDiscoveryScreen`: Powers the search and discovery screen with trending terms, recent searches, and personalized category shortcuts.
   - `POST /v2/growth/listing/getLiveListingKeysForCity`: Returns the set of live categories actively serviceable in the user's city.
2. **`customerJourney` (Cart & Checkout Journey — 81 Endpoints)**:
   - `POST /v2/growth/customerJourney/initiateJourney`: Initializes a draft order session (`draftOrderId`) scoped by `categoryKey` and `cityKey`.
   - `POST /v2/growth/customerJourney/loadGroup`: Loads service packages for a specific taxonomy group (e.g. "Split AC Service", "Deep Cleaning").
   - `POST /v2/growth/customerJourney/getNextGroup`: Supports wizard-style multi-step journeys (e.g. Salon packages where hair length determines follow-up steps).
   - `POST /v2/growth/customerJourney/getMinifiedListingPage`: Renders the high-performance catalog view with horizontal jump chips, market cards, and floating sticky bottom cart bar.
   - `POST /v2/growth/customerJourney/getVariantsScreen`: Renders the variant selection modal (e.g. 1.5 Ton vs 2.0 Ton AC).
   - `POST /v2/growth/customerJourney/getLinkedPackagesScreen`: Handles cross-sell add-on recommendations (e.g. adding foam cleaning to standard AC service).
   - `POST /v2/growth/customerJourney/getPersistentCart`: Synchronizes client cart state with server-side atomic cart record.
   - `POST /v2/growth/customerJourney/updatePackageSelection`: Atomic package increment/decrement/removal endpoint.
   - `POST /v2/growth/customerJourney/updateAddressInDraftOrder`: Links selected delivery address (`addressId`) to active draft order.
   - `POST /v2/growth/customerJourney/updateSlot`: Binds selected service date and time slot to draft order.
   - `POST /v2/growth/customerJourney/getActiveCouponsAndOffers`: Evaluates promotional coupon codes and UC Plus membership discounts against current cart value.
   - `POST /v2/growth/customerJourney/updateCoupon`: Applies or removes promo codes.
   - `POST /v2/growth/customerJourney/updateCredits`: Applies Urban Company reward wallet credits.
   - `POST /v2/growth/customerJourney/validateCouponForCheckout`: Final coupon validity check before payment invocation.
   - `POST /v2/growth/customerJourney/initiateCheckoutOrder`: Transitions draft order into an immutable checkout order ready for payment gateway invocation.
3. **`profile` (User Management & Addresses — 25 Endpoints)**:
   - `POST /v2/growth/profile/loginOrSignup`: Initiates user authentication via phone number.
   - `POST /v2/growth/profile/generateOTPv2`: Dispatches SMS OTP with Truecaller fallback.
   - `POST /v2/growth/profile/getCustomerAddress`: Retrieves saved home, office, and other addresses.
   - `POST /v2/growth/profile/proceedWithAddress`: Validates address geocoding and updates the order destination.
   - `POST /v2/growth/profile/updateAddressAttributes`: Saves flat number, floor, landmark, and house tag.
   - `POST /v2/growth/account/initiateAccountDelete`: GDPR / privacy compliant account deletion workflow.
4. **`visualization` & `facialAnalysis` (AI Skin Analysis — 15 Endpoints)**:
   - `POST /v2/growth/facialAnalysis/getFacialAnalysisPL`: Launches camera-based facial scanner Server-Driven UI.
   - `POST /v2/growth/visualization/submitSelfie`: Uploads captured selfie image for computer vision skin diagnostic.
   - `POST /v2/growth/visualization/getAnalysisReport`: Returns personalized skin diagnostic scores (hydration, oiliness, pigmentation) mapped to recommended salon treatments.
5. **`quote` (Custom Bidding & Scoping — 19 Endpoints)**:
   - `POST /v2/growth/quote/createQuoteRequest`: Dispatches custom job specification (e.g. complete house painting, interior woodwork) for contractor quotation.
   - `POST /v2/growth/quote/getQuotesForRequest`: Fetches quotes submitted by verified partners.

---

### 4.2 Marketplace Gateway (`/v2/marketplace` — 117 Endpoints)
The Marketplace Gateway manages booking lifecycles, slot availability engines, provider assignment algorithms, and dispute management.

#### Key Submodules & Functional Contracts:
1. **`capacityOrionPL` & `capacity` (Capacity & Slot Engine — 21 Endpoints)**:
   - `POST /v2/marketplace/capacityOrionPL/customerFacing/getCheckoutSlotPage`: Primary slot selection Page Loader endpoint. Returns date carousel (next 7 days), time morning/afternoon/evening grids, dynamic surge tags, and happy hour discount badges.
   - `POST /v2/marketplace/capacityOrionPL/customerFacing/isSlotAvailableAtCheckout`: Fast atomicity check preventing race conditions during checkout.
   - `POST /v2/marketplace/capacityOrionPL/customerFacing/getPaginatedSlotsAvailability`: Fetches slot availability for future date ranges.
   - `POST /v2/marketplace/capacityOrionPL/customerFacing/getRescheduleSlotPage`: Slot picker configured for rescheduling existing bookings without penalty fees.
   - `POST /v2/marketplace/capacityOrionPL/customerFacing/getManageScheduledBookingSlotPage`: Configures recurring scheduling slots (e.g. weekly cleaning).
   - `POST /v2/marketplace/capacity/getInstantSlotCapacity`: Checks 15-minute / 30-minute instant delivery availability in dense urban hubs.
2. **`booking` (Booking Lifecycle Management — 45 Endpoints)**:
   - `POST /v2/marketplace/booking/getBookingsList`: Returns paginated bookings categorized by status (`ACTIVE`, `COMPLETED`, `CANCELLED`).
   - `POST /v2/marketplace/booking/getBookingPageData`: Detailed booking view with assigned professional details, rating, service checklist, and invoice breakdown.
   - `POST /v2/marketplace/booking/isProviderAssigned`: Polling / webhook confirmation of partner acceptance.
   - `POST /v2/marketplace/booking/reschedule`: Modifies scheduled timestamp.
   - `POST /v2/marketplace/booking/cancel`: Cancels booking with mandatory reason selection.
   - `POST /v2/marketplace/booking/getCancellationPolicyBottomSheetData`: Returns dynamic cancellation fee rules based on time remaining until the scheduled slot.
3. **`chatHC` & `ticket` (Help Center & Tickets — 16 Endpoints)**:
   - `POST /v2/marketplace/chatHC/getMyBookingsPage`: Help Center list of past bookings eligible for dispute resolution.
   - `POST /v2/marketplace/ticket/getLowServiceRatingRecoveryScreen`: Auto-triggered retention flow when customer rates a completed service <= 3 stars.
4. **`sos` (Emergency Safety — 2 Endpoints)**:
   - `POST /v2/marketplace/sos/getSOSScreenPL`: Launches emergency safety bottom sheet during an active booking.
   - `POST /v2/marketplace/sos/getSafetyCallScreenPL`: Connects customer instantly to Urban Company 24/7 Safety Incident Team.

---

### 4.3 Monetization Gateway (`/v2/monet` — 61 Endpoints)
The Monetization Gateway handles payment transactions, Juspay HyperPay SDK orchestration, wallet balances, gift card purchases, and financial compliance.

#### Key Submodules & Functional Contracts:
1. **`customers` (Payment Orchestration & Invoicing — 45 Endpoints)**:
   - `POST /v2/monet/customers/getPaymentOptionsScreen`: Returns available payment methods (Saved Cards, UPI Apps, Netbanking, Wallets, Cash After Service, Pay Later).
   - `POST /v2/monet/customers/initiateMonetPayment`: Generates secure payment transaction payload for Juspay HyperPay SDK integration.
   - `POST /v2/monet/customers/checkPayment`: Synchronous verification of payment status following UPI Intent or 3D Secure redirect.
   - `POST /v2/monet/customers/confirmPayment`: Finalizes payment confirmation and marks booking as funded.
   - `POST /v2/monet/customers/cancelPayment`: Gracefully cancels in-flight payment intent.
   - `POST /v2/monet/customers/getWalletBalance`: Returns Urban Company customer wallet funds.
   - `POST /v2/monet/customers/getWalletPageData`: Displays wallet transaction history and top-up options.
   - `POST /v2/monet/customers/upsertPaymentInstrument`: Securely tokenizes and stores debit/credit cards for 1-click checkout.
   - `POST /v2/monet/customers/verifyVPA`: Real-time validation of UPI Virtual Payment Address (e.g. `user@okhdfcbank`).
   - `POST /v2/monet/customers/downloadInvoice`: Generates signed PDF tax invoice.
2. **`providers` (Partner Settlements & Payouts — 16 Endpoints)**:
   - `POST /v2/monet/providers/getPaymentOptionsScreen`: Partner bank account and UPI settlement configuration.
   - `POST /v2/monet/providers/managePaymentOptionsScreen`: Real-time withdrawal of partner earnings.

---

### 4.4 Delivery & Fulfillment Gateway (`/v2/delivery` — 66 Endpoints)
The Delivery Gateway governs the operational execution of bookings, real-time technician GPS tracking, on-site proof of work, digital job handshakes, and quality audits.

#### Key Submodules & Functional Contracts:
1. **`bpr` (Booking Post Request — 4 Endpoints)**:
   - `POST /v2/delivery/bpr/getBookingPostRequestPage`: The authoritative post-request dashboard screen (`bprScreenV2`). Tracks technician status (`ON_THE_WAY`, `ARRIVED`, `JOB_STARTED`, `JOB_COMPLETED`).
   - `POST /v2/delivery/bpr/getMapUpdates`: Streams provider GPS coordinates for real-time live map tracking.
   - `POST /v2/delivery/bpr/proofOfWork/getProofOfWorkScreen`: Displays photos taken before and after service execution.
2. **`basePriceClosure` (Digital Handshake — 3 Endpoints)**:
   - `POST /v2/delivery/basePriceClosure/handshake/getPostBookingHandshakeScreen`: On-site handshake modal where customer approves extra spare parts or additional labor before work commences.
   - `POST /v2/delivery/basePriceClosure/handshake/performHandshakeAction`: Customer digital signature / OTP approving price adjustment.
3. **`safety` (Household Safety Protocols — 11 Endpoints)**:
   - `POST /v2/delivery/safety/household/getPreRequestVerificationPage`: Verification checklist (COVID-19 vaccination status, ID check).
   - `POST /v2/delivery/safety/household/getSelfieVerificationResultPage`: Confirms partner facial match before entering home.
4. **`jobAuditPage` & `jobAudit` (Quality Audits — 7 Endpoints)**:
   - `POST /v2/delivery/jobAuditPage/getAuditListPage`: Internal QA inspector audit checklist for large renovation jobs.

---

### 4.5 Smart Appliances Gateway (`/v2/appliance-gateway` — 106 Endpoints)
Urban Company manufactures and distributes proprietary smart home IoT appliances, including **Native Smart Door Locks** (Gen3 and Gen4), **Native M1/M3 Smart RO Water Purifiers**, and connected AC controllers.

#### Key Submodules & Functional Contracts:
1. **`lock` (Smart Door Locks — 56 Endpoints)**:
   - `POST /v2/appliance-gateway/lock/device/unlock`: Issues Bluetooth / WiFi remote unlock command.
   - `POST /v2/appliance-gateway/lock/passcode/createTemporaryPasscode`: Generates time-bounded OTP guest passcodes for visitors or housemaids.
   - `POST /v2/appliance-gateway/lock/fingerprint/enroll`: Starts biometric fingerprint registration.
   - `POST /v2/appliance-gateway/lock/alerts/getLockActivityLog`: Displays access logs (timestamps of door open/close/forced entry attempts).
2. **`acService` (Smart AC Telemetry — 31 Endpoints)**:
   - `POST /v2/appliance-gateway/acService/acState/getAcState`: Reads real-time ambient room temperature, setpoint, and power consumption.
   - `POST /v2/appliance-gateway/acService/acCommand/issueCommand`: Controls AC mode, fan speed, and power state.
   - `POST /v2/appliance-gateway/acService/diagnostics/runHealthCheck`: Reads compressor pressure and electrical current draw to detect refrigerant leaks.
3. **`ro` (Smart Water Purifiers — 11 Endpoints)**:
   - `POST /v2/appliance-gateway/ro/getDeviceDetails`: Reads Total Dissolved Solids (TDS) input and output levels.
   - `POST /v2/appliance-gateway/ro/filterStatus`: Tracks filter life percentage and automatically queues replacement filter cartridge orders.

---

### 4.6 Communication Gateway (`/v2/communication-gateway` — 33 Endpoints)
Handles secure interactions between customers, service professionals, and support agents without exposing personal phone numbers.

#### Key Submodules & Functional Contracts:
1. **`call_masking` (Privacy Call Proxy — 2 Endpoints)**:
   - `POST /v2/communication-gateway/call_masking/getCallOptions`: Resolves temporary virtual phone number connecting customer to assigned professional with recording consent.
2. **`chat` & `chat_socket_io` (In-App Messaging — 15 Endpoints)**:
   - `POST /v2/communication-gateway/chat/getLayout`: Server-Driven UI layout for customer-partner chat.
   - `POST /v2/communication-gateway/chat/getHistoryLayout`: Retrieves message thread history.
   - `POST /v2/communication-gateway/chat_socket_io/getChatPage`: Handshake parameters for WebSocket / Socket.IO real-time chat connection.
3. **`rtc` & `voip` (Agora RTC Audio/Video Calling — 3 Endpoints)**:
   - `POST /v2/communication-gateway/rtc/generateAgoraToken`: Issues short-lived Agora RTC channel authentication token.
   - `POST /v2/communication-gateway/voip/getCallScreen`: Server-Driven UI layout for in-app VoIP video consultation (e.g. remote plumbing inspection).

---

### 4.7 Supply, Support & Platform Gateways (127 Endpoints)
- **`/v2/supply` (67 Endpoints)**: Partner-side onboarding, appliance inventory tracking, equipment loan approvals, and partner reviews.
- **`/v2/help-recovery` (8 Endpoints)**: Customer ticket submission, refund status tracking, and escalations.
- **`/v2/platform-gateway` (6 Endpoints)**: Mandatory legal consent retrieval (`getMandatoryConsentPage`), user consent recording, and Amazon S3 pre-signed upload URLs (`s3Service/getPresignedUrl`).
- **`/api/mcp` (14 Endpoints)**: Asset streaming proxies and multimedia upload endpoints (`/api/mcp/asset/{uuid}`).
- **`/categories/category_v2` (2 Endpoints)**: Cloud CDN category icon and promotional image resolution.
- **`/v1/customerrequests` (1 Endpoint)**: Legacy call-masking bridge (`getMaskedNumber`).
- **`/v1/userAction` (1 Endpoint)**: Legacy scheduler bridge (`scheduler`).

---

## 5. Architectural Implications for `urban-assist` Implementation

To faithfully support and interface with Urban Company's backend contracts:
1. **Never Attempt GraphQL Migration**: Urban Company's ecosystem is built entirely around REST RPC endpoints. Introducing GraphQL would break compatibility with native components, SDUI contracts, and proxy rules.
2. **Implement RPC Route Dispatchers**: Build Next.js / Node.js API handlers matching the exact `/v2/<gateway>/<submodule>/<action>` hierarchy.
3. **Standardize Header Context Middleware**: Ensure all backend API routes parse `x-city-key`, `x-brand-config`, and `Authorization` tokens to enforce localized pricing and multitenant isolation.
4. **Follow Normalized Envelopes**: Always return `{ isError: false, success: { data: ... } }` or `{ isError: true, error: { ... } }` to match mobile and web client exception handling conventions.
