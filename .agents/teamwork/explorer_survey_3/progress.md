# Progress Tracker - explorer_survey_3

Last visited: 2026-10-30T11:51:00Z

## Status
Investigation completed. Synthesizing final handoff report.

## Completed Milestones
1. Examined `Urban-Company-apk-for-reverse engineering` archives:
   - Inspected `base.apk`, `split_config.arm64_v8a.apk`, `split_config.xxhdpi.apk`.
   - Identified all assets under `assets/`, including `assets/config.json`, `assets/flavours.json`, `assets/cities.json`, `assets/juspay/...`, `assets/micro_frontends/orion-mf-getting-started/index.android.bundle`, and `assets/react_native_default.js`.
2. Analyzed Hermes Bytecode (HBC) format:
   - `orion-mf-getting-started/index.android.bundle`: Hermes bytecode version 84 (0x54), size 2,347 bytes, 7 functions, 47 strings.
   - `react_native_default.js`: Hermes bytecode version 96 (0x60), size 27,487,063 bytes, 69,934 functions, 41,872 identifiers, 72,714 strings, 853 overflow strings, string storage 2,562,942 bytes.
   - `assets/index.js`: Plain JavaScript (Chromium offline / net error template, 88,498 bytes).
3. Analyzed Micro-Frontend runtime architecture:
   - Discovered Orion Micro Frontend dynamic bundle loading: `__loadBundleAsync`, `jsbundleUrl`, `bundleVersion`, `microFrontendName`.
   - Event communication: `MicroFrontendEventBus`, `MicroFrontendEventsModule`, `microFrontendEventConsumers`.
   - Native integration: `com.urbanclap.plugins.type.ReactBundleManagerPlugin`, `com.urbanclap.reactnative.modules.impl.ReactBundleManagerModule`, `BottomTabDataSource`, `TabLandingCoordinator`.
4. Extracted and mapped routing definitions in `assets/config.json`:
   - 12 route definitions with page types (`NATIVE`, `REACT_NATIVE`, `WEB_VIEW`), authentication requirements, location requirements, and parameters.
5. Surveyed API contracts and endpoints:
   - Decoded all 73,567 strings from Hermes bytecode storage with custom bitfield decoder.
   - Identified 771 multi-segment API endpoints across 10 backend gateways (`/v2/growth`, `/v2/marketplace`, `/v2/monet`, `/v2/delivery`, `/v2/supply`, `/v2/appliance-gateway`, `/v2/communication-gateway`, `/v2/help-recovery`, `/v2/platform-gateway`, `/v2/scotty-gateway`).
   - Catalogued endpoints for Catalogue & Taxonomy (93+), User Profile & Address (268+), Cart & Checkout (21+), Payments & Wallet (106+), Slots & Scheduling (29+), Bookings & BPR (78+), and Orion Page Loaders (191 PL endpoints).
   - Tested DEX bytecode (`classes.dex` through `classes6.dex`) and bundle strings for GraphQL: confirmed GraphQL is completely absent; architecture uses REST RPC (`PostOfficeClient`, Volley, `NetworkModule`) with server-driven UI (`Nebula` widgets and `Datastore`).
