# Handoff Report: API Contracts, Network Routing, and SDUI Schemas (M4 - R5)

**Worker**: `worker_api`  
**Milestone**: M4 - R5  
**Deliverable Directory**: `docs/reverse-engineering/api-contracts-and-network/`  
**Date**: 2026-10-30T11:47:00Z  

---

## 1. Observation

Direct extraction and structural inspection were conducted across `assets/config.json`, `assets/flavours.json`, `assets/cities.json`, the Hermes bytecode string corpus (`assets/react_native_default.js`), and Android native DEX classes (`classes.dex` through `classes6.dex`):

1. **Root Routing Manifest (`assets/config.json`)**:
   - Contains exactly 12 root route definitions: `home`, `wallet`, `refer`, `track/:requestId`, `provider_response/:requestID`, `test`, `journey/:groupName`, `p/:pageId`, `gifts`, `localityScreen`, `facialAnalysis`, `skinAnalysisReport`.
   - 3 execution targets: `NATIVE` (3 routes), `WEB_VIEW` (1 route), and `REACT_NATIVE` (8 routes).
   - Enforces boolean route guards (`isAuthenticationRequired`, `isLocationRequired`) and parameter schemas with `configurableValue` flags.

2. **Multi-Tenant Flavour Configurations (`assets/flavours.json`)**:
   - Defines 2 target brands: `urbanCompany` (`com.urbanclap.urbanclap`, `www.urbancompany.com`, scheme `urbancompany`, CleverTap `8W4-98R-484Z`, MoEngage `DATA_CENTER_3`) and `yammak` (`com.urbanclap.urbanclap.yammak`, `www.yammak.com`, scheme `yammak`, default country `KSA`, CleverTap `8RZ-RK4-647Z`, MoEngage `DATA_CENTER_2`).

3. **Operational Geography Database (`assets/cities.json`)**:
   - Defines configurations across 6 sovereign nations (`India` [54], `United States` [1], `Saudi Arabia / KSA` [2], `United Arab Emirates` [3], `Australia` [2], `Singapore` [1]).
   - Details 63 metropolitan cities with bounding box polygons `[minLat, minLng, maxLat, maxLng]`, centroid coordinates, local timezones, and 32 blacklisted Google Place IDs (`excluded_google_ids`).

4. **100% Absence of GraphQL**:
   - Full string extraction across 73,567 Hermes string literals and DEX symbol scanning revealed 0 GraphQL query ASTs, 0 Apollo/Relay libraries, and 0 GraphQL protocol parameters (`operationName`, `query`, `variables`).
   - Native HTTP requests are routed via Volley (`VolleyHttpRestApiImpl` and `PostOfficeClient`).

5. **REST Gateway Surface (771 Endpoints)**:
   - 771 endpoints extracted across 14 gateways: `/v2/growth` (287), `/v2/marketplace` (117), `/v2/appliance-gateway` (106), `/v2/supply` (67), `/v2/delivery` (66), `/v2/monet` (61), `/v2/communication-gateway` (33), `/api/mcp` (14), `/v2/help-recovery` (8), `/v2/platform-gateway` (6), `/v2/scotty-gateway` (2), `/categories/category_v2` (2), `/v1/customerrequests` (1), `/v1/userAction` (1).

6. **Server-Driven UI (Nebula Engine & 191 Page Loader Endpoints)**:
   - 191 Page Loader endpoints return structured `layout` trees and normalized `dataStore` entities.
   - Identified Nebula widget contracts: `ADS_PRIMARY_WIDGET`, `ADS_SECONDARY_WIDGET`, `ADS_L2_WIDGET`, `ADS_L3_WIDGET`, `BOLT_WIDGET`, `SAVE_CARD_CURRENT_VALUE_BOLT_WIDGET`, `CUSTOMIZATION_WIDGET`, `PACKAGE_CARD_WIDGET`, `PACKAGE_FULL_WIDTH_CARD`, `REQUEST_STATE_WIDGET`, `CLOSE_HOMESCREEN_REQUEST_STATE_WIDGET`, `LAZY_LOADER_WIDGET`, `CENTERLAYOUTS`, `FullWidthItemType`, `ScrollStack`.

---

## 2. Logic Chain

1. **Routing and Container Boundaries**:
   - From `config.json`, the client determines whether to load native Android view controllers or instantiate React Native root views (`bprScreenV2`, `customerRequestJourney`, `static_page`, `gifts`, `localityScreen`, `facialAnalysis`, `skinAnalysisReport`). This demonstrates that `journey/:groupName` is the primary React Native host for customer journeys.

2. **Absence of GraphQL and Adoption of Domain-Partitioned REST RPC**:
   - The complete lack of GraphQL ASTs or clients in the Hermes bundle and DEX files confirms that Urban Company relies exclusively on domain-partitioned REST gateways. Flexible view hydration is achieved via Server-Driven UI (SDUI) rather than GraphQL resolvers.

3. **SDUI Datastore Hydration Model**:
   - The decoupling of `layout` (visual hierarchy and widget placement) and `dataStore` (normalized entity dictionary) enables dynamic updates without client binary deploys. The client executes `pageLoader/paintBeforeLoad` with shimmer layouts, merges the server's `dataStore` atomically via `_dataStoreUpdates`, and binds click actions via `onTapActionDataStore`.

4. **Multi-Tenant and Geographic Localization**:
   - By bundling `cities.json` and `flavours.json`, the app executes client-side geofencing against 63 operational cities and applies tenant-specific branding (Urban Company vs YAMMAK) before initiating network calls.

---

## 3. Caveats

1. **Dynamic Remote Bundles**: The base APK embeds only the Orion starter bundle (`orion-mf-getting-started`). Additional micro-frontends are fetched dynamically over the network via `__loadBundleAsync`.
2. **Dynamic Server Payloads**: Endpoints were cataloged and typed from decompiled bytecode ASTs, string literals, and asset schemas rather than live network proxy capture (which was outside the read-only static analysis scope).

---

## 4. Conclusion

The M4 (R5) requirements have been fulfilled with five authoritative deliverables stored in `docs/reverse-engineering/api-contracts-and-network/`:

1. `network-routing-and-multitenancy.md`: Full documentation of the 12 root route definitions in `config.json`, multi-brand tenancy in `flavours.json` (`urbanCompany` and `yammak`), and the 63 operational cities across 6 countries in `cities.json` with 32 excluded Google Place IDs.
2. `rest-gateway-endpoints.md`: Exhaustive functional specifications and architectural analysis of the 771 REST endpoints across all 14 gateways, detailing authentication, methods, envelopes, and the structural finding of 100% absence of GraphQL.
3. `sdui-page-loader-contracts.md`: Detailed architecture of Urban Company's Server-Driven UI (Nebula), covering 191 Page Loader endpoints, widget contracts (`ADS_PRIMARY_WIDGET`, `BOLT_WIDGET`, `CENTERLAYOUTS`, `FullWidthItemType`), and client-side Datastore hydration.
4. `api-payload-types.ts`: Strictly valid TypeScript schemas covering request and response payloads across growth, journey, cart, checkout, slots, payment, booking, and SDUI models. Verified via `npx tsc --noEmit` with zero errors.
5. `extracted-endpoints.json`: Complete, structured JSON array of all 771 endpoints with gateway, submodule, action, domain, HTTP method, auth requirement, page-loader indicator, parameters, and description. Verified via `json.load`.

---

## 5. Verification Method

To independently verify the deliverables, execute the following commands in PowerShell from the project root:

1. **Verify TypeScript Compilation (Zero Errors)**:
   ```powershell
   npx tsc --noEmit docs/reverse-engineering/api-contracts-and-network/api-payload-types.ts
   ```
   *Expected*: Command exits with code 0 and no errors.

2. **Verify JSON Endpoint Catalog (771 Entries)**:
   ```powershell
   python -c "import json; data = json.load(open('docs/reverse-engineering/api-contracts-and-network/extracted-endpoints.json', 'r', encoding='utf-8')); print('Total endpoints:', len(data)); assert len(data) == 771"
   ```
   *Expected*: `Total endpoints: 771`.

3. **Verify File Existence & Deliverable Directory**:
   ```powershell
   Get-ChildItem -Path "docs/reverse-engineering/api-contracts-and-network"
   ```
   *Expected*: 5 deliverable files present.
