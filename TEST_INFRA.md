# Test Infrastructure & Specification: Urban Assist Pro Android APK (Capacitor)

**Document ID**: `TEST-INFRA-CAP-AND-001`  
**Target Package**: `apps/provider` (`uk.co.urbanassist.provider`)  
**Architecture**: Hardened Hosted Shell with Native Bridges & Offline Outbox  
**Integrity Level**: Opaque-Box, Requirement-Driven Verification  
**Author**: E2E Test Engineering Team (`test_writer_e2e`)  
**Status**: APPROVED / ACTIVE  

---

## 1. Test Philosophy & Design Principles

The Urban Assist Pro native Android application is the critical operational tool for UK field service professionals. Service technicians rely on it in high-stakes, erratic physical environments: underground parking garages, rural valleys with intermittent cellular reception, multi-story buildings with degraded GPS satellite reception, and during heavy multitasking where the Android operating system aggressively evicts background processes.

### 1.1 Opaque-Box, Requirement-Driven Mandate
The test suite operates under strict **opaque-box principles** derived directly from `ORIGINAL_REQUEST.md` (Requirements R1–R4), `PROJECT.md` (Features F01–F17), and the authoritative engineering plan `docs/plans/provider-android-apk-capacitor-engineering-plan.md`:
1. **Zero Implementation Bias**: Tests evaluate observable behavior, interface contracts, mathematical invariants, file system artifacts, build configurations, and state transitions against the specification, not against internal implementation shortcuts.
2. **Deterministic Authoritative Oracles**: Expected outputs are derived from mathematical equations (e.g., spherical Great-Circle Haversine distance with Earth radius $R = 6,371,000\text{ m}$), cryptographic standards (PKCS12 keystores, SHA-256 signatures), and documented finite state machine (FSM) rules from `docs/reverse-engineering/checkout-and-booking/booking-lifecycle-state-machine.md`.
3. **No Facade Tests**: Every test exercises genuine validation logic, boundary limits, and adversarial edge cases. Trivial pass-through assertions without domain logic are prohibited.
4. **Self-Contained & Isolated**: Every test fixture sets up its own state, executes independently of test execution order, and operates reliably in both CI and local developer workstations.

---

## 2. Feature Inventory & Requirements Mapping

Every feature identified in `PROJECT.md` is mapped to an authoritative requirement and assigned to specific test tiers:

| Feature ID | Feature Name | Requirement | Target Scope & Contract | Test Tier |
|:---|:---|:---|:---|:---:|
| **F01** | Capacitor 6.x Scaffolding | R1 | Dependency specification in `apps/provider/package.json` (`@capacitor/core`, `@capacitor/android`, `@capacitor/cli`, and 11 official plugins); npm scripts (`cap:sync`, `cap:open`, `cap:build:debug`, `cap:build:release`). | Tier 1 |
| **F02** | Capacitor Config Specification | R1, R2 | `apps/provider/capacitor.config.ts` verifying appId (`uk.co.urbanassist.provider`), appName (`Urban Assist Pro`), webDir (`public`), hosted server URL with cleartext toggles, errorPath (`offline.html`), navigation allowlist, and plugin definitions. | Tier 1 |
| **F03** | Native Android Project Generation | R1 | Native project directory layout in `apps/provider/android` adhering to Android Studio Gradle multi-project hierarchy (`build.gradle`, `app/build.gradle`, `AndroidManifest.xml`). | Tier 1 |
| **F04** | Native Android Custom Files | R1, R4 | Verification of `variables.gradle` (SDK 34), `local.properties`, root `build.gradle` (AGP 8.2.1, Google Services 4.4.1), `app/build.gradle` (signingConfigs, AAPT uncompressed audio), `strings.xml`, `styles.xml`, and `google-services.json`. | Tier 1 |
| **F05** | Cold Offline Fallback Asset | R2 | `apps/provider/public/offline.html` containing Urban Assist branding (`#092634`, `#FF6E42`, `#F9F9F9`), offline messaging, retry connection handler, and auto-reconnect listeners. | Tier 1, 2 |
| **F06** | Synchronous Cookie Persistence | R2 | `apps/provider/android/app/src/main/java/uk/co/urbanassist/provider/MainActivity.java` implementing synchronous `CookieManager.getInstance().flush()` on `onPause`, `onStop`, and `onDestroy`. | Tier 1, 3, 4 |
| **F07** | Client-Side Native Token Mirroring | R2 | `apps/provider/lib/native/session-vault.ts` mirroring Supabase session tokens (`access_token`, `refresh_token`, `expires_at`, `user_id`) to `@capacitor/preferences` (`ua_pro_session_vault`) and re-hydrating cold sessions. | Tier 1, 2, 4 |
| **F08** | Native Camera Bridge | R3 | `apps/provider/lib/native/camera.ts` using `@capacitor/camera` with in-memory `base64ToBlob` decoder (bypassing WebView mixed-content restrictions) and hardware shutter enforcement for Proof-of-Work. | Tier 1, 2, 3 |
| **F09** | Native Geolocation Bridge | R3 | `apps/provider/lib/native/geolocation.ts` using `@capacitor/geolocation` with Great-Circle Haversine distance formula ($\le 100\text{m}$ geofence) and dynamic indoor attenuation expansion ($150\text{m}$). | Tier 1, 2, 3 |
| **F10** | Native Push Notifications Bridge | R3 | `apps/provider/lib/native/push.ts` with pre-registration listener attachment, FCM token exchange ($\le 100$ char device string), `job_offers` notification channel, and deep linking (`/offers/[id]`, `/jobs/[id]`). | Tier 1, 2, 3 |
| **F11** | Native Haptics Bridge | R3 | `apps/provider/lib/native/haptics.ts` mapping tactile vibration feedback (`light`, `medium`, `heavy`, `success`, `warning`, `error`) and Web `navigator.vibrate` fallback. | Tier 1, 3 |
| **F12** | Native Back Button & App Lifecycle | R3 | `apps/provider/lib/native/app-lifecycle.ts` intercepting Android hardware back button for in-app history navigation on sub-screens and clean exit on root dashboard (`/` or `/dashboard`). | Tier 1, 3 |
| **F13** | Provider UI & Lifecycle Integration | R3 | Integration across `job-detail-client.tsx`, `onboarding-client.tsx`, `offer-card.tsx`, `push-registrar.tsx`, and `providers.tsx`. | Tier 1, 3, 4 |
| **F14** | Gradle Wrapper & Build Helper Script | R4 | `apps/provider/scripts/build-apk.mjs` cross-platform helper and `gradlew.bat` execution validation. | Tier 1 |
| **F15** | Debug APK Compilation | R4 | Build configuration and verification of debug APK target output (`app-debug.apk`) with cleartext traffic enabled for local development. | Tier 1 |
| **F16** | PKCS12 Keystore Generation | R4 | Cryptographic parameters of `urbanassist-provider-release.keystore` (RSA 2048-bit, 25+ year validity, PKCS12 format). | Tier 1 |
| **F17** | Release APK Compilation & Signing | R4 | Unsigned release compilation, 4-byte boundary `zipalign -v -p 4`, cryptographic signing via `apksigner sign`, and verification with `apksigner verify`. | Tier 1 |

---

## 3. Four-Tier Test Architecture

The test suite is structured into four progressive tiers that mirror real-world reliability horizons:

```
+----------------------------------------------------------------------------------------------------+
|                                    E2E TEST SUITE ARCHITECTURE                                     |
+----------------------------------------------------------------------------------------------------+
|                                                                                                    |
|  TIER 1: FEATURE COVERAGE (R1-R4, F01-F17)                                                         |
|  - Independent contract verification for all 17 features in isolation                             |
|  - Scaffolding, configs, Android XML/Java sources, math formulas, bridge schemas, build scripts    |
|                                                                                                    |
|  TIER 2: BOUNDARY & CORNER CASES                                                                  |
|  - Haversine mathematical limits (0m, exact 100m, antipodal coordinates, meridian crossings)       |
|  - GPS indoor attenuation dynamic expansion (accuracy 40m -> threshold 150m)                       |
|  - OTP brute-force limits (5 consecutive failures -> 429 lock, non-digits, length != 4)            |
|  - Token vault corruption, expired tokens, empty preferences, null session re-hydration            |
|  - In-memory base64ToBlob edge cases (empty strings, malformed base64, corrupted padding)          |
|  - Outbox queue FIFO ordering, fault isolation, and idempotency                                    |
|                                                                                                    |
|  TIER 3: CROSS-FEATURE COMBINATIONS                                                                |
|  - Chain 1: FCM Push Notification -> OfferCard Modal -> Accept Lead -> Haptics -> Job Details     |
|  - Chain 2: Start Route -> Background Activity -> Synchronous Cookie Flush -> Resume Session       |
|  - Chain 3: Geolocation Arrival -> Haversine Check -> OTP Verification -> FSM in_progress          |
|  - Chain 4: Camera Shutter -> In-Memory Blob -> Offline Outbox Storage -> Auto-Replay on Network   |
|                                                                                                    |
|  TIER 4: REAL-WORLD OPERATIONAL SCENARIOS                                                          |
|  - Scenario A: Multi-Job Urban Service Shift with Dense High-Rise GPS Multipath Drift              |
|  - Scenario B: Rural Basement Blackspot with Offline Outbox Queuing and Automatic Sync             |
|  - Scenario C: Low-Memory Android OS WebView Eviction and Cold-Boot Session Vault Re-hydration      |
|                                                                                                    |
+----------------------------------------------------------------------------------------------------+
```

### 3.1 Tier 1: Feature Coverage (Isolation)
Tests every requirement and feature specification directly:
- **Scaffolding & Configs**: Parses `apps/provider/package.json` and `capacitor.config.ts` to ensure exact package IDs, plugins, allowed navigation hosts, error paths, and splash/status bar configurations.
- **Android Manifest & Java**: Validates Android permissions (Camera, Fine/Coarse Location, Foreground Service Location, Notifications, Wake Lock), deep link intent filters, singleTask launchMode, and `MainActivity.java` lifecycle hooks.
- **Mathematical Bridges**: Tests pure implementation of `calculateHaversineDistance` using known geographic benchmarks (e.g., Trafalgar Square to Big Ben, Greenwich Meridian).
- **Session Vault & Bridges**: Tests serialization formats, base64 to binary Blob transformations, haptic feedback types, and back button routing rules.

### 3.2 Tier 2: Boundary & Corner Cases (Stress & Invariants)
Tests non-standard, boundary, and hostile edge conditions:
- **Haversine Extremes**: 
  - Colocated points ($d = 0.000\text{m}$).
  - Exact boundary conditions ($d = 100.000\text{m} \implies \text{VALID}$, $d = 100.001\text{m} \implies \text{REJECTED}$).
  - Antipodal coordinates ($\phi_1 = -90^\circ, \phi_2 = 90^\circ \implies d \approx 20,015,114\text{m}$).
  - 180th meridian crossing ($\lambda_1 = 179.99^\circ, \lambda_2 = -179.99^\circ$).
- **Dynamic Attenuation Expansion**:
  - Clear sky ($\text{accuracy} = 8\text{m} \implies \text{threshold} = 100\text{m}$).
  - Heavy urban canyon ($\text{accuracy} = 40\text{m} \implies \text{threshold} = 150\text{m}$).
  - Over-limit attenuation ($\text{accuracy} = 80\text{m} \implies \text{threshold capped at } 150\text{m}$).
- **OTP Anti-Brute-Force**:
  - Rate limiting strictly enforced at 5 failed attempts per 15 minutes.
  - Rejection of alphanumeric characters, symbols, non-4-digit strings, and whitespace padding.
- **Session Vault Corruption**:
  - Malformed JSON strings in preferences.
  - Expired tokens (`expires_at < current_timestamp`).
  - Missing refresh tokens and partial payloads.
- **In-Memory Base64 Decoder**:
  - Corrupted base64 sequences, missing padding, invalid ASCII bytes, and null payloads.

### 3.3 Tier 3: Cross-Feature Combinations (Integration)
Simulates multi-bridge interaction pipelines where hardware and software components exchange data:
- **Lead Dispatch to Acceptance Pipeline**: Push notification triggers `pushNotificationActionPerformed` with `{ offer_id: 'off-101' }`, routes to `/offers/off-101`, triggers `Haptics.impact({ style: 'Medium' })` on provider acceptance, and transitions state machine to `ACCEPTED`.
- **Doorstep Arrival & Start Verification**: Provider coordinates feed into `calculateHaversineDistance`, validate geofence within 100m, trigger `Haptics.notification({ type: 'Success' })`, unlock OTP modal, verify customer 4-digit code, and advance booking to `IN_PROGRESS`.
- **Proof-of-Work to Outbox Sync**: Hardware shutter captures photo, encodes to base64, converts in-memory to Blob without WebView mixed-content violations, enqueues to IndexedDB Outbox while disconnected, and automatically flushes upon network reconnection.

### 3.4 Tier 4: Real-World Scenarios (End-to-End Operational Shifts)
Simulates end-to-end operational days for field technicians:
- **Scenario A (Urban High-Rise Shift)**: Multiple consecutive service bookings in central London. Handles urban multipath GPS drift where raw readings fluctuate between 30m and 120m, dynamically expanding geofence thresholds to allow smooth doorstep arrival.
- **Scenario B (Basement Repair with Zero Connectivity)**: Heating engineer descends into residential basement with zero cellular signal. Hosted shell triggers `offline.html` when navigating external routes, preserves local state, captures before/after photos into IndexedDB outbox, and replays all mutations in FIFO order once returning to street level.
- **Scenario C (OS Process Eviction & Cold Recovery)**: Android operating system evicts WebView while provider is performing an active 45-minute repair. `MainActivity.onPause()` and `onDestroy()` trigger synchronous `CookieManager.flush()`. Upon device restart or relaunch, `NativeAuthSyncProvider` loads mirrored tokens from native `Preferences` vault, transparently re-authenticating the provider without forcing a redirect to `/login`.

---

## 4. Test Suite Directory Layout

All test suites and supporting runners reside in `tests/e2e-provider-apk/`:

```
c:\workspace\urban-assist\
├── TEST_INFRA.md                       # This document: Architecture & contracts
├── TEST_READY.md                       # Test suite readiness & execution verification
└── tests/
    └── e2e-provider-apk/
        ├── index.ts                    # Main entrypoint exporting all tiers
        ├── runner.ts                   # Standalone test runner with granular reporting
        ├── run-all.mjs                 # Executable Node runner script (zero-dependency)
        ├── vitest.config.ts            # Dedicated Vitest runner configuration
        ├── support/
        │   ├── bridge-mocks.ts         # Mock implementations for Capacitor native plugins
        │   ├── fixtures.ts             # Authoritative test fixtures (coordinates, tokens, jobs)
        │   └── contracts.ts            # Structural validators for files, XML, and Gradle configs
        ├── tier1-features.spec.ts      # Tier 1: Feature coverage (F01 - F17)
        ├── tier2-boundaries.spec.ts    # Tier 2: Boundary, corner cases, and stress limits
        ├── tier3-cross-feature.spec.ts # Tier 3: Cross-feature operational pipelines
        └── tier4-scenarios.spec.ts     # Tier 4: Real-world operational provider shifts
```

---

## 5. Execution Commands & Runner Invocations

### 5.1 Standalone Test Runner (Recommended)
Executes all four tiers with granular progress, execution timing, and formatted summary tables:

```bash
# Direct Node runner (zero-dependency, works everywhere)
node tests/e2e-provider-apk/run-all.mjs

# Granular filter by Tier:
node tests/e2e-provider-apk/run-all.mjs --tier=1
node tests/e2e-provider-apk/run-all.mjs --tier=2
node tests/e2e-provider-apk/run-all.mjs --tier=3
node tests/e2e-provider-apk/run-all.mjs --tier=4
```

### 5.2 Vitest Integration Runner
Executes the test suite through the project's Vitest harness:

```bash
# Execute provider APK E2E suite via Vitest
npx vitest run tests/e2e-provider-apk/ --config tests/e2e-provider-apk/vitest.config.ts
```

### 5.3 Runner Exit Codes
- `0`: All test cases in all active tiers passed successfully.
- `1`: One or more test assertions failed, or an unexpected runtime error occurred.

---

## 6. Verification & Acceptance Criteria
The test infrastructure is deemed **READY** when:
1. `TEST_INFRA.md` is authored and committed at the workspace root.
2. All 17 features from `PROJECT.md` have dedicated assertions in Tier 1.
3. Tiers 2, 3, and 4 cover all specified edge cases, integration chains, and real-world scenarios.
4. The standalone runner executes cleanly with exit code 0 and reports 100% pass rate.
5. `TEST_READY.md` is published at the project root with the comprehensive test summary table.
