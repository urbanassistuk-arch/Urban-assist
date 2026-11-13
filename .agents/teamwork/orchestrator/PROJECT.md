# Project: Urban Assist Pro — Provider Android APK Implementation

## Architecture
- **Framework & Runtime**: Capacitor 6.x packaging the Next.js 16.4.1 (React 19.3.0) App Router application (`apps/provider`).
- **Runtime Strategy**: Hardened Hosted Shell (`server.url` in `capacitor.config.ts`) with native hardware bridges and local offline fallback (`offline.html` + IndexedDB outbox queue). Preserves 100% of existing SSR layouts, dynamic Server Components, Server Actions, and 27 dedicated API route handlers without refactoring.
- **Authentication**: Supabase `@supabase/ssr` cookie-based session management. Android native persistence guaranteed via `CookieManager.getInstance().flush()` on activity pause/stop/destroy, backed by `@capacitor/preferences` token mirroring for cold-start re-hydration.
- **Native Hardware Bridges**:
  - Camera (`@capacitor/camera`): KYC verification selfie/documents and pre/post job proof-of-work photos with in-memory `base64ToBlob` decoder bypassing WebView mixed-content restrictions. Enforces hardware sensor shutter for proof-of-work.
  - Geolocation (`@capacitor/geolocation`): Doorstep arrival geofencing (Haversine formula $\le 100\text{m}$) and provider location telemetry.
  - Push Notifications (`@capacitor/push-notifications`): Firebase Cloud Messaging (FCM) high-priority lead dispatch alerts (`job_offers` channel) with pre-attached listeners before `register()`.
  - Haptics (`@capacitor/haptics`): Tactical feedback on lead accept, OTP verify, and status changes.
  - Back Button (`@capacitor/app`): In-app history traversal and exit confirmation prompt on root dashboard.
- **Android Build & Toolchain**: Android Studio Gradle pipeline in `apps/provider/android`, JDK 21 LTS (`C:\Program Files\Java\jdk-21.0.10`), Android SDK Platform 34 (`C:\Android\android-sdk\platforms\android-34`), Build-Tools 35.0.0 (`zipalign.exe`, `apksigner.bat`), AGP 8.2.1, Gradle Wrapper 8.5 (`gradlew.bat`), debug APK (`assembleDebug`), and PKCS12 release APK signing (`keytool`, `zipalign`, `apksigner`).

---

## Feature Inventory
Every feature identified during Survey appears here with its assigned milestone:

| # | Feature | Description | Milestone | Source |
|---|---------|-------------|-----------|--------|
| F01 | Capacitor 6.x Scaffolding | Install `@capacitor/core`, `@capacitor/android`, 11 plugins, and `@capacitor/cli` in `apps/provider` with pnpm local scoping | M1 | Survey (Explorer 1) |
| F02 | Capacitor Config Specification | Create `apps/provider/capacitor.config.ts` (appId: `uk.co.urbanassist.provider`, appName: "Urban Assist Pro", webDir: "public", hosted server URL, errorPath: "offline.html", allowNavigation) | M1 | Survey (Explorer 1) |
| F03 | Native Android Project Generation | Generate `apps/provider/android` via `npx cap add android` and initial `cap sync` | M1 | Survey (Explorer 1) |
| F04 | Native Android Project Custom Files | Configure `variables.gradle`, `local.properties`, root `build.gradle`, `app/build.gradle`, `strings.xml`, `styles.xml`, and `google-services.json` | M1 | Survey (Explorer 1, 3) |
| F05 | Cold Offline Fallback Asset | Create `apps/provider/public/offline.html` with Urban Assist branding, inline CSS/SVG, and auto-reconnect JavaScript, synced to native assets | M2 | Survey (Explorer 1, 2) |
| F06 | Synchronous Cookie Persistence | Implement `apps/provider/android/app/src/main/java/uk/co/urbanassist/provider/MainActivity.java` with synchronous `CookieManager.getInstance().flush()` on `onPause`, `onStop`, `onDestroy` | M2 | Survey (Explorer 1, 2) |
| F07 | Client-Side Native Token Mirroring | Implement `apps/provider/lib/native/session-vault.ts` using `@capacitor/preferences` with cold-boot session rehydration | M2 | Survey (Explorer 2) |
| F08 | Native Camera Bridge | Implement `apps/provider/lib/native/camera.ts` using `@capacitor/camera` with in-memory base64 to Blob conversion and PoW hardware shutter enforcement | M3 | Survey (Explorer 2) |
| F09 | Native Geolocation Bridge | Implement `apps/provider/lib/native/geolocation.ts` using `@capacitor/geolocation` with Haversine distance geofence ($\le 100\text{m}$) and telemetry integration | M3 | Survey (Explorer 2) |
| F10 | Native Push Notifications Bridge | Implement `apps/provider/lib/native/push.ts` using `@capacitor/push-notifications` with FCM token exchange ($\le 100$ char device string), `job_offers` channel, and deep linking | M3 | Survey (Explorer 2) |
| F11 | Native Haptics Bridge | Implement `apps/provider/lib/native/haptics.ts` using `@capacitor/haptics` with tactical vibration feedback mapping | M3 | Survey (Explorer 2) |
| F12 | Native Back Button & App Lifecycle | Implement `apps/provider/lib/native/app-lifecycle.ts` using `@capacitor/app` for in-app history navigation and root dashboard exit prompt | M3 | Survey (Explorer 2) |
| F13 | Provider UI & Booking Lifecycle Integration | Wire bridges into `job-detail-client.tsx`, `onboarding-client.tsx`, `offer-card.tsx`, `push-registrar.tsx`, `providers.tsx` | M3 | Survey (Explorer 2) |
| F14 | Gradle Wrapper & Build Helper Script | Configure `gradlew.bat`, `apps/provider/scripts/build-apk.mjs` cross-platform helper, and `package.json` scripts | M4 | Survey (Explorer 3) |
| F15 | Debug APK Compilation | Compile and verify `apps/provider/android/app/build/outputs/apk/debug/app-debug.apk` via `gradlew.bat assembleDebug` | M4 | Survey (Explorer 3) |
| F16 | PKCS12 Keystore Generation | Generate `urbanassist-provider-release.keystore` using `keytool` non-interactively with PKCS12 storetype | M4 | Survey (Explorer 3) |
| F17 | Release APK Compilation & Verification | Compile unsigned release APK, align with `zipalign -v -p 4`, cryptographically sign with `apksigner sign`, and verify with `zipalign -c` and `apksigner verify` | M4 | Survey (Explorer 3) |
| F18 | E2E Test Suite Creation | Comprehensive opaque-box test suite across Tiers 1-4 covering all features, runner, and assertions | E2E | Dual Track |
| F19 | Final E2E Pass & Adversarial Hardening | Pass 100% of E2E tests (Tiers 1-4) and complete Tier 5 Adversarial Coverage Hardening | M5 | Dual Track Final Milestone |

---

## Milestones

| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| M1 | Capacitor Scaffolding & Native Project Initialization | F01, F02, F03, F04 | none | DONE |
| M2 | Hardened Hosted Shell, Session Vault & Offline Fallback | F05, F06, F07 | M1 | DONE |
| M3 | Native Hardware Bridges & Booking Lifecycle Integration | F08, F09, F10, F11, F12, F13 | M1, M2 | DONE |
| M4 | Gradle Build Pipeline, Keystore Signing & Release Packaging | F14, F15, F16, F17 | M1, M2, M3 | DONE |
| M5 | Final Milestone: E2E Test Pass (Tiers 1-4) & Adversarial Hardening (Tier 5) | F19 | M1, M2, M3, M4, TEST_READY | IN_PROGRESS |

---

## Interface Contracts

### M1 ↔ M2 (Scaffolding ↔ Hosted Shell & Session)
- `apps/provider/capacitor.config.ts`: Must export default `CapacitorConfig` with `appId: 'uk.co.urbanassist.provider'`, `appName: 'Urban Assist Pro'`, `webDir: 'public'`, and `server.errorPath: 'offline.html'`.
- Android Package Directory: Native source must reside under `apps/provider/android/app/src/main/java/uk/co/urbanassist/provider/`.

### M2 ↔ M3 (Hosted Shell ↔ Hardware Bridges)
- `session-vault.ts`:
  - `mirrorSessionToNative(session: Session | null): Promise<void>`
  - `rehydrateSessionFromNative(): Promise<{ access_token: string; refresh_token: string } | null>`
- `camera.ts`:
  - `captureNativeImage(options?: NativeCaptureOptions): Promise<File | null>`
- `geolocation.ts`:
  - `getNativeCurrentPosition(): Promise<Coordinates | null>`
  - `calculateHaversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number`
- `push.ts`:
  - `registerNativePushNotifications(router: any, onLeadReceived?: (offerId: string) => void): Promise<void>`
- `haptics.ts`:
  - `triggerHapticFeedback(type: 'light' | 'medium' | 'heavy' | 'success' | 'warning' | 'error'): Promise<void>`
  - `buzz(ms?: number): void`
- `app-lifecycle.ts`:
  - `setupHardwareBackButton(router: { back: () => void }): void`

### M3 ↔ M4 (Bridges ↔ Build Pipeline)
- `apps/provider/android/app/build.gradle`: Must include all Capacitor plugin dependencies generated by `cap sync android` and compile against SDK 34 with Java 17 compatibility.
- Gradle Wrapper: `apps/provider/android/gradlew.bat` must execute without error on Windows.

---

## Code Layout

- `apps/provider/package.json`: Capacitor dependencies & scripts
- `apps/provider/capacitor.config.ts`: Master Capacitor configuration
- `apps/provider/public/offline.html`: Cold offline fallback UI
- `apps/provider/scripts/build-apk.mjs`: Cross-platform build automation script
- `apps/provider/lib/native/`:
  - `session-vault.ts`: Native token mirroring via `@capacitor/preferences`
  - `camera.ts`: Native camera bridge via `@capacitor/camera`
  - `geolocation.ts`: Geolocation and Haversine distance via `@capacitor/geolocation`
  - `push.ts`: Push notification handling via `@capacitor/push-notifications`
  - `haptics.ts`: Native haptics via `@capacitor/haptics`
  - `app-lifecycle.ts`: Hardware back button and lifecycle via `@capacitor/app`
- `apps/provider/android/`:
  - `local.properties`: Android SDK path configuration (`sdk.dir=C\:\\Android\\android-sdk`)
  - `variables.gradle`: Version definitions (`compileSdkVersion = 34`, `minSdkVersion = 24`, `targetSdkVersion = 34`)
  - `build.gradle`: Root Gradle script with AGP 8.2.1 and Google Services 4.4.1
  - `app/build.gradle`: App module Gradle script with signingConfigs, buildTypes, and dependencies
  - `app/google-services.json`: Firebase client configuration stub
  - `app/src/main/AndroidManifest.xml`: Android manifest with hardware permissions, intent filters, and FCM channel
  - `app/src/main/java/uk/co/urbanassist/provider/MainActivity.java`: Native activity with synchronous cookie persistence
  - `app/src/main/res/values/strings.xml`: Application name & package identifier
  - `app/src/main/res/values/styles.xml`: Splash and activity themes
