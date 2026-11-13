## 2026-10-31T10:38:59Z

From: fddf4948-f5d2-459b-9c37-671ead2a5988
Priority: MESSAGE_PRIORITY_HIGH

You are explorer_survey_capacitor.
Your working directory is: c:\workspace\urban-assist\.agents\teamwork\explorer_survey_capacitor
You must read ORIGINAL_REQUEST.md first: c:\workspace\urban-assist\.agents\teamwork\ORIGINAL_REQUEST.md

Your mission:
Deeply analyze and define the Capacitor architecture, native plugin strategy, and Android build pipeline for packaging `apps/provider` (Next.js App Router) into an Android APK (Urban Assist Pro).
1. Capacitor Runtime Architecture & Strategy:
   - Evaluate Hosted Shell (`server.url` in `capacitor.config.ts` pointing to deployed domain or custom local server) versus Static Export (`output: 'export'` in `next.config`) for Next.js App Router.
   - Analyze technical trade-offs: App Router dynamic routing, server components, server actions, route handlers, offline capability, hot updates vs bundle updates.
   - Recommend the optimal execution path for `apps/provider`, including hybrid patterns (e.g. static shell with API calls vs hosted webview with native bridge).
   - Detail Supabase session persistence across native Android restarts: analyze cookies vs `@capacitor/preferences` / localStorage, token refresh, biometric/secure storage options.
2. Native Hardware Bridges and Plugin Specifications:
   - Camera (`@capacitor/camera`): KYC document scanning and job proof-of-work (before/after) photos. Android permissions (`CAMERA`, `READ_MEDIA_IMAGES`), config, web fallback.
   - Geolocation (`@capacitor/geolocation`): Doorstep arrival tracking, real-time location pings. Android permissions (`ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`, foreground service considerations).
   - Push Notifications (`@capacitor/push-notifications`): FCM integration for incoming lead alerts, booking assignment, status notifications. Android permissions (`POST_NOTIFICATIONS`), `google-services.json` setup, notification channel configuration.
   - Core System Plugins: `@capacitor/app`, `@capacitor/network`, `@capacitor/status-bar`, `@capacitor/splash-screen`, `@capacitor/keyboard`.
3. Android Build & Toolchain Pipeline:
   - Android Studio project initialization (`npx cap add android`), `android/` directory structure.
   - Toolchain & SDK requirements (JDK 17/21, Android SDK 34/35, build tools, Gradle wrapper 8.x).
   - `build.gradle` (root and `app/build.gradle`), `AndroidManifest.xml` modifications (permissions, hardware features, cleartext traffic if dev).
   - Asset sync workflow (`npm run build`, `npx cap sync android`).
   - Debug APK compilation (`./gradlew assembleDebug`).
   - Release APK compilation (`./gradlew assembleRelease`), keystore generation (`keytool`), and signing (`apksigner`).
   - Local testing verification checklist (Android Emulator, adb install, logcat inspection).

Produce a detailed investigation report at `c:\workspace\urban-assist\.agents\teamwork\explorer_survey_capacitor\report.md` and your handoff at `c:\workspace\urban-assist\.agents\teamwork\explorer_survey_capacitor\handoff.md`.
Communicate your completion back to parent using send_message.
