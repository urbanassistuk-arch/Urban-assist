# Orion Micro-Frontend Engine Architecture & Dynamic Runtime Specification

## Architectural Overview

Urban Company's client runtime is powered by an in-house micro-frontend framework codenamed **Orion**. Rather than shipping the entire mobile experience as a single monolithic React Native bundle, Urban Company partitions complex vertical customer journeys into autonomous, independently versioned micro-frontend modules.

Static APK analysis identified:
- A starter micro-frontend embedded in the base APK: `assets/micro_frontends/orion-mf-getting-started/index.android.bundle` (HBC v84).
- Dynamic over-the-air (OTA) bundle downloading and differential patching primitives embedded directly into both the React Native JavaScript layer (`react_native_default.js`) and native Android runtime (`classes4.dex`, `classes5.dex`, `libbspatch.so`).
- An in-memory, publish-subscribe event bus (`MicroFrontendEventBus`) coordinating cross-bundle lifecycle events without tight coupling.

```
+--------------------------------------------------------------------------------------------------+
|                                  URBAN COMPANY HYBRID RUNTIME                                     |
+--------------------------------------------------------------------------------------------------+
|  Native Shell (Kotlin/Java)                                                                      |
|  - BottomNavigationBaseActivity  - TabLandingCoordinator       - BottomTabDataSource             |
|  - OrionLoginFragment            - OrionDialogRegistry         - ReactLaunchDelegate             |
+--------------------------------------------------------------------------------------------------+
|  Native Bridge & Plugin Layer (JSI / C++ / TurboModules)                                         |
|  - ReactBundleManagerModule (RN) - ReactBundleManagerPlugin    - ChunkManagerPlugin              |
|  - NativeChunkManagerModule (C++)- libbspatch.so (delta patch) - PluginRegistryObjectFactory     |
+--------------------------------------------------------------------------------------------------+
|  React Native Host Container (Hermes HBC v96)                                                    |
|  - react_native_default.js (27.5 MB Host Runtime)                                                |
|  - MicroFrontendEventBus & MicroFrontendEventsModule                                            |
|  - __loadBundleAsync(jsbundleUrl, bundleVersion, microFrontendName)                              |
+--------------------------------------------------------------------------------------------------+
|  Orion Micro-Frontend Subsystem (Dynamic OTA Loaded HBC)                                         |
|  - orion-mf-getting-started (Embedded v84 fallback)                                              |
|  - orion-mf-chat / chat_orion_sdk (Dynamic Chat & Helpdesk)                                      |
|  - orion-mf-smart-appliances (Locks, RO Water Purifier IoT Controllers)                          |
|  - orion-mf-bpr (Booking Post Request & Tracking Journey)                                        |
+--------------------------------------------------------------------------------------------------+
```

---

## Dynamic OTA Bundle Loading Pipeline

The Orion engine allows Urban Company to deploy new feature bundles, hotfixes, and screen variants instantly over-the-air without submitting an APK update to the Google Play Store.

### JavaScript Loading Primitive: `__loadBundleAsync`

In `react_native_default.js`, the core dynamic bundle loader function is bound to the global scope:

```typescript
/**
 * Asynchronously fetches, verifies, and executes an Orion Micro-Frontend bundle.
 * 
 * @param jsbundleUrl Remote CDN URL of the compiled Hermes Bytecode bundle or patch file
 * @param bundleVersion Semantic or hash version string of the incoming bundle
 * @param microFrontendName Unique registration name (e.g. "orion-mf-chat", "orion-mf-appliances")
 * @returns Promise<void> resolving when bundle is mounted into the Hermes runtime
 */
async function __loadBundleAsync(
  jsbundleUrl: string,
  bundleVersion: string,
  microFrontendName: string
): Promise<void>;
```

### Native Download, Patching & Verification Pipeline

When `__loadBundleAsync` is invoked, execution delegates via JSI to `ReactBundleManagerModule`. The native layer performs a 7-stage loading lifecycle:

```
[User Navigates]
       |
       v
+-------------------------------+
| Check Local Bundle Cache      | -> Found & Checksum Matches? ---> [Execute Hermes Bytecode]
+-------------------------------+                                           ^
       | No / Stale                                                         |
       v                                                                    |
+-------------------------------+                                           |
| Fetch Dynamic Bundle Config   |                                           |
| (/v2/growth/listing/...)      |                                           |
+-------------------------------+                                           |
       | Returns: { jsbundleUrl, bundlePatchUrl, bundleVersion, checksum }  |
       v                                                                    |
+-------------------------------+                                           |
| Download Delta / Base Bundle  |                                           |
| access$downloadBundle         |                                           |
+-------------------------------+                                           |
       |                                                                    |
       +---> Full Bundle (.js / .bundle) ---> Checksum Match? --------------+
       |                                           |
       +---> Patch File (.patch)                   |
                   |                               |
                   v                               |
         +-----------------------+                 |
         | Apply libbspatch.so   |                 |
         | (base + patch = new)  |                 |
         +-----------------------+                 |
                   |                               |
                   v                               |
         +-----------------------+                 |
         | Verify Checksum Info  | ----------------+
         | bundle_checksum_info  |
         +-----------------------+
```

### Decompiled Method Artifacts in `ReactBundleManagerModule`

Static decompilation of `classes4.dex` (`com.urbanclap.reactnative.modules.impl.ReactBundleManagerModule`) identified the following internal methods:

1. `access$fetchJSBundles`: Queries remote config for the latest bundle metadata mapped by city and app version.
2. `access$fetchDy`: Resolves dynamic module chunks (`ChunkManagerModule`).
3. `access$downloadBundle`: Downloads binary assets from CloudFront / Akamai CDN with retry logic.
4. `access$execute`: Executes binary patch recreation using `libbspatch.so`.
5. `access$isValid`: Validates SHA-256 and MD5 checksums against `bundle_checksum_info`.
6. `access$loadBundle`: Directs `libhermes.so` to parse and evaluate the newly prepared bytecode in the current JavaScript runtime.
7. `access$logOTADownloadSuccess` / `access$logOTADownloadFailure`: Telemetry emitters reporting OTA bundle latency and failure codes.
8. `access$emitToJs`: Fires lifecycle notifications to React Native indicating the bundle has loaded.

### Differential Patching Engine (`libbspatch.so`)

To minimize mobile data usage and ensure fast OTA updates over 4G/5G networks in India and the Middle East, Urban Company bundles `libbspatch.so` (72,424 bytes in `split_config.arm64_v8a.apk`). 
- **Algorithm**: BSDIFF40 binary differential compression.
- **Workflow**: Instead of downloading a full 25+ MB bundle, the client downloads a delta patch (typically 100 KB - 500 KB) containing only bytecode diffs between release $N$ and $N+1$.
- `libbspatch.so` reconstructs the new bytecode file locally on flash storage before Hermes evaluates it.

---

## `MicroFrontendEventBus` & Inter-Bundle Communication Contracts

Because micro-frontends are decoupled, they cannot directly import JavaScript symbols or state singletons from each other. Urban Company resolves cross-bundle communication through the **`MicroFrontendEventBus`**.

### Architecture & Initialization

In `react_native_default.js`, the bus is initialized as a singleton:
```javascript
// Bytecode string literal extracted from react_native_default.js:
"MicroFrontendEventBus::init::Event bus instance exists."
"MicroFrontendEventsModule"
"getMicroFrontendEventsModule"
"microFrontendEventBus"
"microFrontendEventConsumers"
"microFrontendName"
```

The bus exposes an event subscription registry:
```typescript
interface MicroFrontendEvent<T = any> {
  eventId: string;
  sourceModule: string;        // e.g. "orion-mf-chat", "host-container", "native-shell"
  targetModule?: string;       // Optional target consumer filter
  timestamp: number;
  payload: T;
}

interface IMicroFrontendEventBus {
  emit(event: MicroFrontendEvent): void;
  subscribe(
    consumerName: string,
    eventFilter: string | RegExp,
    handler: (event: MicroFrontendEvent) => void
  ): () => void; // Unsubscribe callback
  getConsumers(): string[];
}
```

### Core Inter-Bundle Event Contracts

String and symbol analysis across the bundles revealed four major event communication channels:

#### 1. VOIP & Agora Intercom Events
```javascript
// Extracted string:
"VOIPCallModule: MicroFrontendEventBus not available"
```
When an incoming call is received (e.g. professional arriving at customer premises, or smart doorbell ring from a Gen4 smart lock), the native Agora RTC stack broadcasts an event via `MicroFrontendEventBus`. If the active screen does not have the event bus mounted, the runtime logs the error above and falls back to a native system notification.

#### 2. Chat & Customer Support Orchestration
```javascript
// Extracted strings:
"action/open_chat_orion"
"load_chat_orion"
"chat_orion"
"chat_orion_sdk"
"/v2/communication-gateway/chat_orion_sdk/getChatStatus"
"/v2/communication-gateway/chat_orion_sdk/attemptCall"
```
The customer support journey is isolated into an on-demand micro-frontend (`chat_orion`). The host app dispatches `action/open_chat_orion` through the event bus. The bus triggers `__loadBundleAsync` to fetch the chat micro-frontend, initializes the session via `/v2/communication-gateway/chat_orion_sdk/getChatStatus`, and mounts the interactive chat view.

#### 3. Cart & Booking State Synchronization
When an add-on or service variant is selected inside a category landing page micro-frontend, an event is emitted on `microFrontendEventBus`. The host container's `PersistentCart` updates its badge count and bottom bar (`PROCEED_TO_CART_WITH_CUSTOMIZABLE_WIDGET`) without requiring a whole-page reload.

#### 4. Live Activities & Fulfillment Tracking
Events from `NativeUCLiveActivityModule` update the live status widget (`REQUEST_STATE_WIDGET`) across active journey screens.

---

## Native Android Bridges & Orion Plugin Ecosystem

Urban Company implements a **Dual-Bridge Architecture** to connect native Android capabilities to the Orion micro-frontend runtime:
1. **React Native Bridge Modules**: Expose standard React Native `@ReactMethod` bindings and JSI TurboModules.
2. **Orion Plugin Architecture (`com.urbancompany.orion.plugins`)**: A modular plugin registry allowing dynamic micro-frontends to interact directly with native sensors, audio buffers, camera streams, and preferences.

### The Orion Plugin Registry

In `classes5.dex`, Orion initializes plugins using the abstract factory pattern:
```java
// Decompiled signature in classes5.dex:
public class com.urbancompany.orion.plugins.a 
    extends com.urbanclap.plugins.PluginRegistryAbstractObjectFactory { ... }
```

### Exhaustive Orion Plugin Catalog

Decompilation of `classes4.dex` and `classes5.dex` identified 14 specialized Orion plugins:

| Plugin Name | Java/Kotlin Interface | Implementation Class | Functional Role |
|---|---|---|---|
| `ReactBundleManagerPlugin` | `com.urbanclap.plugins.type.ReactBundleManagerPlugin` | `com.urbancompany.orion.plugins.impl.r1` | Dynamic bundle lifecycle, OTA loading, checksum verification |
| `ChunkManagerPlugin` | `com.urbanclap.plugins.type.ChunkManagerPlugin` | `com.urbancompany.orion.plugins.impl.t` | Resolves code-split JavaScript chunks at runtime |
| `RouteDetailsPlugin` | `com.urbanclap.plugins.type.RouteDetailsPlugin` | `com.urbancompany.orion.plugins.impl.t1` | Provides deep link parameters and back-stack history to MFs |
| `SmartAppliancePlugin` | `com.urbanclap.plugins.type.SmartAppliancePlugin` | `com.urbancompany.orion.plugins.impl.v1` | Bridges BLE and WiFi socket provisioning for Smart Locks and RO Purifiers |
| `BTBPCameraPlugin` | `com.urbanclap.plugins.type.BTBPCameraPlugin` | `com.urbancompany.orion.plugins.impl.s` | Direct camera feed bridge for AI facial/skin analysis and proof-of-work |
| `CommunicationPlugin` | `com.urbanclap.plugins.type.CommunicationPlugin` | `com.urbancompany.orion.plugins.impl.w` | Voice over IP, call masking, and real-time chat sockets |
| `AudioBufferPlayerPlugin` | `com.urbanclap.plugins.type.AudioBufferPlayerPlugin` | `com.urbancompany.orion.plugins.impl.AudioBufferPlayerPluginImpl` | Low-latency audio playback for voice instructions and alert chimes |
| `AudioBufferRecorderPlugin` | `com.urbanclap.plugins.type.AudioBufferRecorderPlugin` | `com.urbancompany.orion.plugins.impl.AudioBufferRecorderPluginImpl` | Voice note recording for customer delivery feedback |
| `ContactsPlugin` | `com.urbanclap.plugins.type.ContactsPlugin` | `com.urbancompany.orion.plugins.impl.x` | Native address book reader for referral invite flows (`/refer`) |
| `SmsPlugin` | `com.urbanclap.plugins.type.SmsPlugin` | `com.urbancompany.orion.plugins.impl.w1` | Android SMS Retriever API for automatic OTP verification |
| `PreferencePlugin` | `com.urbanclap.plugins.type.PreferencePlugin` | `com.urbancompany.orion.plugins.impl.q1` | Encrypted SharedPreferences storage for user tokens and flags |
| `ResourcePlugin` | `com.urbanclap.plugins.type.ResourcePlugin` | `com.urbancompany.orion.plugins.impl.s1` | Accesses compiled Android drawable assets and string resources |
| `SessionRecorderPlugin` | `com.urbanclap.plugins.type.SessionRecorderPlugin` | `com.urbancompany.orion.plugins.impl.u1` | Diagnostic user session capture for crash reproduction |
| `CrashlyticsPlugin` | `com.urbanclap.plugins.type.CrashlyticsPlugin` | `com.urbancompany.orion.plugins.impl.y` | Native crash reporting and custom breadcrumb logging |

---

## Native Navigation & Tab Landing Coordination

Orion micro-frontends are mounted inside native Android view containers managed by `TabLandingCoordinator` and `BottomTabDataSource` (`com.urbanclap.urbanclap.core.bottomnavigation.orion`).

### Navigation Hierarchy

```
BottomNavigationBaseActivity
       |
       +---> TabLandingCoordinator
                   |
                   +---> BottomTabDataSource (Manages Tab Keys: home, services, bookings, rewards, profile)
                   |
                   +---> Orion Fragment Container (Hosts React Native / Orion MF Views)
```

1. **Tab Keys**: The native bottom navigation bar defines discrete tab keys (`home`, `services`, `bookings`, `rewards`, `profile`).
2. **Tab Coordination**: When a user switches tabs or launches a deep link with a `tab_key` parameter (e.g. `journey/:groupName?tab_key=services`), `TabLandingCoordinator` determines whether the tab should render:
   - A Native Activity / Fragment (e.g. `OrionLoginFragment`, `MySubscriptionActivity`)
   - An Orion Micro-Frontend React Native Surface (e.g. `customerRequestJourney`, `bprScreenV2`).
3. **Dynamic Tab Switching**: The coordinator listens for language changes (`TabLandingCoordinator$onLanguageChange`) and city switches, invalidating cached micro-frontend views to guarantee refreshed localized content.

---

## Technical Evaluation & Architecture Sequence Diagrams

### Dynamic Bundle Loading & Execution Sequence

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant Router as Navigation Router (config.json)
    participant Host as Host RN Bundle (react_native_default.js)
    participant JSI as JSI TurboModule (ChunkManager / BundleManager)
    participant Native as ReactBundleManagerModule (Kotlin)
    participant Patch as libbspatch.so
    participant Hermes as libhermes.so Runtime

    User->>Router: Tap Category Card / Deep Link
    Router->>Host: Mount Route (e.g. customerRequestJourney)
    Host->>Host: Check if Micro-Frontend bundle is loaded
    alt Bundle Not Loaded
        Host->>Host: __loadBundleAsync(jsbundleUrl, bundleVersion, mfName)
        Host->>JSI: ReactBundleManager.loadBundle(url, version)
        JSI->>Native: access$downloadBundle(url)
        alt Patch Available
            Native->>Patch: bspatch(base_bundle, patch_file, target_path)
            Patch-->>Native: target_path (patched HBC)
        end
        Native->>Native: access$isValid(checksum)
        Native->>Hermes: Evaluate Bytecode Buffer
        Hermes-->>Host: Register Metro Modules (__d)
        Native->>Host: access$emitToJs (BundleLoadedEvent)
    end
    Host->>Host: Mount Orion Root Component (standardPageProps)
    Host-->>User: Render Server-Driven UI (Nebula Widgets)
```

### MicroFrontendEventBus Inter-Bundle Communication Sequence

```mermaid
sequenceDiagram
    autonumber
    participant MF1 as Category MF (orion-mf-catalogue)
    participant Bus as MicroFrontendEventBus
    participant Native as Native Bridge (SmartAppliancePlugin)
    participant MF2 as Support MF (chat_orion)

    MF1->>Bus: emit({ eventId: "CART_PACKAGE_ADDED", payload: { sku: "ac_service_1" } })
    Bus->>MF1: Dispatch to subscribers (PersistentCart)
    
    Note over Native,Bus: External Event (IoT Doorbell Alert)
    Native->>Bus: emit({ eventId: "VOIP_INTERCOM_RING", payload: { applianceId: "lock_gen4_01" } })
    Bus->>MF2: Dispatch to Chat / VOIP Handler
    MF2->>MF2: Open Agora Audio/Video Intercom Modal
```

---

## Summary of Reusable Architectural Patterns for `urban-assist`

1. **Decoupled Vertical Micro-Frontends**: Rather than building a large monolithic frontend bundle, partition customer onboarding, service catalogues, real-time booking tracking, and chat support into independent sub-bundles.
2. **Dynamic In-Memory Event Bus**: Use a strongly-typed `MicroFrontendEventBus` to decouple feature modules while retaining high-speed inter-feature event passing.
3. **Pluggable Abstract Factory Pattern**: Mirror `PluginRegistryAbstractObjectFactory` to provide standard interfaces for device hardware, native storage, audio streaming, and push alerts.
4. **Resilient Fallback Runtimes**: Retain embedded fallback bundles (`orion-mf-getting-started`) to guarantee baseline functionality even when network connectivity limits dynamic bundle downloading.
