## 2026-10-31T10:49:50Z

You are worker_plan.
Your working directory is: c:\workspace\urban-assist\.agents\teamwork\worker_plan
You must read ORIGINAL_REQUEST.md first: c:\workspace\urban-assist\.agents\teamwork\ORIGINAL_REQUEST.md
You must also read the master project scope document: c:\workspace\urban-assist\.agents\teamwork\orchestrator\PROJECT.md
And review the three survey reports:
- c:\workspace\urban-assist\.agents\teamwork\explorer_survey_provider\report.md
- c:\workspace\urban-assist\.agents\teamwork\explorer_survey_capacitor\report.md
- c:\workspace\urban-assist\.agents\teamwork\explorer_survey_blueprints\report.md

MANDATORY INTEGRITY WARNING:
DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A teamwork_auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.

File Write Ownership:
You own exclusively: `docs/plans/provider-android-apk-capacitor-engineering-plan.md` and metadata in your working directory.
(Create directory `docs/plans/` if it does not already exist).

Your Mission:
Author the definitive, exhaustive, phased engineering plan document at `docs/plans/provider-android-apk-capacitor-engineering-plan.md` for building and packaging the Provider Android APK (Urban Assist Pro) from `apps/provider` using Capacitor, preserving 100% of existing UI, styling, authentication, and business logic.

The plan must be rigorous, production-grade, and structured into logical phases:
1. Executive Summary & Architectural Overview:
   - Goals, principles, scope, and key deliverables.
   - Core decision: Hardened Hosted Shell with Native Bridges vs Static Export trade-off matrix (explaining in detail why Next.js 16.4.1 App Router Server Components, Server Actions, `@supabase/ssr` cookies, and 79 API route handlers require the Hosted Shell approach to guarantee 100% preservation).
2. Phase 1: Capacitor Core Initialization & Monorepo Configuration:
   - Dependencies (`@capacitor/core`, `@capacitor/android`, `@capacitor/cli`).
   - `capacitor.config.ts` specification with production server URL, local emulator URL (`http://10.0.2.2:3001`), cleartext traffic flags, Android package name (`uk.co.urbanassist.provider`), app name (`Urban Assist Pro`).
   - Android Studio project initialization (`npx cap add android`) within `apps/provider`.
   - Asset directory configuration and offline fallback (`offline.html`) strategy.
3. Phase 2: Runtime Architecture, Supabase Session Engine & Security:
   - Deep dive into session persistence across Android app backgrounding, task killing, and device reboots.
   - `MainActivity.java` native lifecycle overrides: `CookieManager.getInstance().flush()` on `onPause` and `onStop`.
   - Token re-hydration engine using `@capacitor/preferences` as a secure fallback.
   - Cookie domain and path handling with `@supabase/ssr`.
   - Network state detection via `@capacitor/network` and seamless reconnection.
4. Phase 3: Native Hardware Bridges and Plugin Specifications:
   - Camera Bridge (`@capacitor/camera`): KYC documents/selfie and job proof-of-work (before/after) photos. Android permissions (`CAMERA`, `READ_MEDIA_IMAGES`), configuration, integration with `apps/provider/lib/compress-image.ts`, web fallback.
   - Geolocation Bridge (`@capacitor/geolocation`): Doorstep arrival tracking and location telemetry. Android permissions (`ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`), integration with `apps/provider/lib/post-location.ts`, battery-conscious polling vs continuous tracking.
   - Push Notifications Bridge (`@capacitor/push-notifications`): Firebase Cloud Messaging (FCM) incoming lead dispatch alerts and booking status updates. Android permissions (`POST_NOTIFICATIONS`), `google-services.json` integration, Android notification channels (High Priority Lead Alert channel with custom sound/vibration), token registration with `POST /api/fcm-token`.
   - Core System Plugins: `@capacitor/haptics` (tactile feedback on sliders and actions), `@capacitor/app` (Android hardware back button handling), `@capacitor/status-bar` and `@capacitor/splash-screen`, `@capacitor/keyboard` (resize mode). Provide complete TypeScript bridge wrapper code snippets (e.g. `apps/provider/lib/native/camera.ts`, etc.).
5. Phase 4: Lifecycle & Blueprints Alignment (Urban Company FSM):
   - Direct integration with reverse-engineered blueprints from `docs/reverse-engineering/`.
   - The 6-stage booking lifecycle: `REQUESTED` -> `ACCEPTED` -> `ON_THE_WAY` -> `ARRIVED` -> `IN_PROGRESS` -> `COMPLETED`.
   - Provider Arrival Handshake: Haversine distance calculation (< 100m geofence), arrival trigger, offline handling.
   - Start OTP Verification: 4-digit code entry, PostgreSQL RPC `verify_booking_start_code` with `FOR UPDATE` lock and 5-attempt limit, Upstash Redis rate limiting.
   - Proof of Work: Before/after photographic evidence capture, metadata stamping (GPS + timestamp), Supabase storage upload, and IndexedDB outbox fallback (`apps/provider/lib/outbox.ts`).
   - Cash Collection Handshake: `POST /api/cash-confirm` and digital receipt signoff.
6. Phase 5: Android Build, Gradle Pipeline & Release Signing:
   - Toolchain requirements: JDK 17, Android SDK 34, Android Gradle Plugin (AGP) 8.2.1, Gradle 8.2+.
   - Configuration files: `android/build.gradle` (root), `android/app/build.gradle` (app dependencies, `minSdkVersion 24`, `targetSdkVersion 34`), `AndroidManifest.xml` (all required permissions, hardware features, notification channels, cleartext config).
   - Asset sync pipeline: `pnpm --filter @urban-assist/provider build` and `npx cap sync android`.
   - Debug APK compilation: `./gradlew assembleDebug` and output location.
   - Production Release APK pipeline: Keystore generation (`keytool`), Gradle release signing configuration (`signingConfigs.release`), `./gradlew assembleRelease`, `zipalign`, and `apksigner verify`.
7. Phase 6: Local Verification, Device Testing & QA Protocol:
   - Android Emulator setup and testing (`10.0.2.2:3001`).
   - Physical device USB debugging (`adb install -r`, `adb logcat`).
   - Chrome DevTools WebView inspection (`chrome://inspect/#devices`).
   - Comprehensive test verification checklist covering all acceptance criteria.

Deliverables:
- Write the complete plan to: `docs/plans/provider-android-apk-capacitor-engineering-plan.md`
- Write your handoff report to: `c:\workspace\urban-assist\.agents\teamwork\worker_plan\handoff.md`
- Communicate completion back to parent via `send_message`.
