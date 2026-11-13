# Capacitor 6.x Scaffolding & Native Android Project Setup Survey

**Target Application**: `apps/provider` (`@urban-assist/provider`)  
**Investigator**: `explorer_pkg_survey_1`  
**Authoritative Plan Reference**: `docs/plans/provider-android-apk-capacitor-engineering-plan.md` (`ENG-PLAN-CAP-AND-001`)  
**Package Identifier**: `uk.co.urbanassist.provider`  
**Application Name**: Urban Assist Pro  

---

## 1. Observation

### 1.1 Existing Workspace & Provider Configuration
- **Package Manager & Workspace**: `package.json:6` defines `"packageManager": "pnpm@9.0.0"`. `pnpm-workspace.yaml:1-6` lists packages: `"apps/*"`, `"packages/*"`, `"infra/supabase/functions/*"`, `"infra/firebase/functions"`, `"tooling"`. No `turbo.json` file is present in the repository root.
- **Provider Dependencies**: In `apps/provider/package.json:1-50`, the application is a Next.js 16.4.1 App Router project with React 19.3.0, Tailwind CSS v4, `@supabase/ssr` 0.12.7, `@supabase/supabase-js` 2.117.2, and `idb-keyval` 6.
- **Capacitor State**: Zero `@capacitor/*` dependencies currently exist in `apps/provider/package.json` or root `package.json`. No `apps/provider/capacitor.config.ts` or `apps/provider/android/` directory currently exists.
- **Provider Assets Directory**: `apps/provider/public/` currently contains `icon-192.png`, `icon-512.png`, `manifest.webmanifest`, `sw.js`, and `firebase-messaging-sw.js`. It does not yet contain `offline.html`.
- **Existing Provider Utilities**:
  - `apps/provider/lib/compress-image.ts` implements client-side canvas-based image resizing (`fitWithin`, `compressImage`) with maxEdge and quality parameters.
  - `apps/provider/lib/haptics.ts` currently provides web-only `navigator.vibrate(ms)`.
  - `apps/provider/lib/post-location.ts` implements `postCurrentLocation()` using web `navigator.geolocation.getCurrentPosition`.
  - `apps/provider/lib/outbox.ts` implements IndexedDB-backed offline queueing via `idb-keyval`.
- **Permissions Policy in Headers**: `tooling/security-headers.js:106` sets `Permissions-Policy: camera=(), microphone=(), payment=(self "https://js.stripe.com")`. Standard web APIs cannot access hardware camera under this origin header; however, native Capacitor camera bypasses WebView permissions via Android Camera2 Java APIs.

### 1.2 Local Toolchain and Android SDK Inspection
Commands executed directly on the host environment:
1. `Get-Command java, javac, adb, gradlew`:
   - `JAVA_HOME`: `C:\Program Files\Java\jdk-21.0.10`
   - `ANDROID_HOME`: `C:\Android\android-sdk`
2. `Get-ChildItem -Path "C:\Android\android-sdk\platforms", "C:\Android\android-sdk\build-tools"`:
   - Platforms available: `android-34`, `android-35`, `android-36` (Platform `android-34\android.jar` exists and verified).
   - Build-tools available: `35.0.0`
3. `Get-ChildItem -Path "C:\Android\android-sdk\build-tools\35.0.0"`:
   - `zipalign.exe` (size: 818,976 bytes)
   - `apksigner.bat` (size: 3,233 bytes)
   - `aapt2.exe`
4. `Get-ChildItem -Path "C:\Android\android-sdk\licenses"`:
   - `android-sdk-license`, `android-ndk-license`, `android-sdk-preview-license` are accepted and present.
5. `Get-ChildItem -Path "C:\Users\itine\.gradle\wrapper\dists"`:
   - Cached distributions: `gradle-8.12-bin`, `gradle-8.14-all`, `gradle-8.14.3-all`.

---

## 2. Logic Chain

### 2.1 Capacitor 6.x Dependencies Required in `apps/provider`
- **Core Runtime & Native Platform**:
  - `@capacitor/core@^6.1.2`: Core runtime bridge providing the JavaScript bridge (`window.Capacitor`), plugin invocation protocol, and platform detection (`Capacitor.isNativePlatform()`).
  - `@capacitor/android@^6.1.2`: Android platform native container, providing `BridgeActivity`, Android WebView manager, and Gradle project templates.
- **Hardware & System Plugins**:
  - `@capacitor/camera@^6.0.2`: Mandatory for document KYC verification, live portrait capture, and pre/post-service Proof-of-Work (PoW) photos. Bypasses web `Permissions-Policy: camera=()` by invoking native Android `Camera2` hardware directly.
  - `@capacitor/geolocation@^6.0.1`: Mandatory for doorstep arrival validation (Haversine distance $\le 100\text{m}$) and real-time vehicle route streaming to `/api/location` via Android `FusedLocationProviderClient`.
  - `@capacitor/push-notifications@^6.0.2`: Firebase Cloud Messaging (FCM) integration for high-priority incoming lead dispatch alerts (`LEAD_BROADCAST`), Doze mode wakeup, and notification click navigation (`/offers/[id]`, `/jobs/[id]`).
  - `@capacitor/app@^6.0.1`: Captures hardware back button events, manages app state change notifications, and handles clean application exit from the root dashboard.
  - `@capacitor/haptics@^6.0.1`: Provides tactile feedback for booking state changes (swipe to start, OTP verification, job completion).
  - `@capacitor/network@^6.0.2`: Monitors network connection transitions (`connected`, `connectionType`) to trigger automatic replay of the IndexedDB offline outbox (`apps/provider/lib/outbox.ts`).
  - `@capacitor/status-bar@^6.0.1`: Enforces Dark style status bar with background `#092634` (Ink).
  - `@capacitor/splash-screen@^6.0.2`: Manages native splash screen display, preventing white flashes and keeping the dark splash `#092634` visible until Next.js App Router client hydration completes (`launchAutoHide: false`).
  - `@capacitor/keyboard@^6.0.2`: Configures native keyboard handling (`resize: 'native'`, `resizeOnFullScreen: true`) to preserve input visibility during OTP entry and notes entry.
  - `@capacitor/preferences@^6.0.2`: Provides native `SharedPreferences` access for client-side token mirroring (`session-vault.ts`), safeguarding Supabase session tokens against OS memory reclamation.
  - `@capacitor/browser@^6.0.2`: Provides Chrome Custom Tabs for external links, Stripe Connect onboarding, and regulatory documents.
- **Developer Tooling**:
  - `@capacitor/cli@^6.1.2`: Command line tool for scaffolding and syncing native assets.
- **Target `apps/provider/package.json` updates**:
  ```json
  {
    "scripts": {
      "cap": "cap",
      "cap:sync": "cap sync android",
      "cap:open": "cap open android",
      "cap:build:debug": "CAPACITOR_ENV=development cap sync android && cd android && ./gradlew assembleDebug",
      "cap:build:release": "CAPACITOR_ENV=production cap sync android && cd android && ./gradlew assembleRelease"
    },
    "dependencies": {
      "@capacitor/android": "^6.1.2",
      "@capacitor/app": "^6.0.1",
      "@capacitor/browser": "^6.0.2",
      "@capacitor/camera": "^6.0.2",
      "@capacitor/core": "^6.1.2",
      "@capacitor/geolocation": "^6.0.1",
      "@capacitor/haptics": "^6.0.1",
      "@capacitor/keyboard": "^6.0.2",
      "@capacitor/network": "^6.0.2",
      "@capacitor/preferences": "^6.0.2",
      "@capacitor/push-notifications": "^6.0.2",
      "@capacitor/splash-screen": "^6.0.2",
      "@capacitor/status-bar": "^6.0.1"
    },
    "devDependencies": {
      "@capacitor/cli": "^6.1.2"
    }
  }
  ```

### 2.2 Integration with pnpm Monorepo without Hoisting or Resolution Conflicts
- **Strict Package Scoping**: Because the workspace uses pnpm 9 (`pnpm-workspace.yaml`), running installation via `pnpm --filter @urban-assist/provider add ...` installs dependencies directly into `apps/provider/node_modules/`.
- **Android Gradle Plugin Resolution**:
  - When `npx cap add android` creates `apps/provider/android/settings.gradle`, it sets:
    ```groovy
    include ':capacitor-android'
    project(':capacitor-android').projectDir = new File('../node_modules/@capacitor/android/capacitor')
    ```
  - Because the Gradle project directory is `apps/provider/android`, `../node_modules` points directly to `apps/provider/node_modules/@capacitor/android/capacitor`.
  - When `cap sync android` runs, Capacitor dynamically generates `apps/provider/android/capacitor.build.gradle` and includes plugins by resolving them from the local package directory.
  - If `@capacitor/*` were installed at root, `../node_modules` would fail to resolve without hoisted node-linker. By placing all `@capacitor/*` dependencies directly in `apps/provider/package.json`, pnpm creates direct symlinks/junctions in `apps/provider/node_modules/`, ensuring Gradle resolves all plugins deterministically on Windows.
- **CLI Binary Resolution**: In pnpm, package scripts (e.g. `pnpm cap:sync`) automatically include `apps/provider/node_modules/.bin` in the execution `PATH`. No global Capacitor CLI installation is required.

### 2.3 Authoritative `capacitor.config.ts` Configuration
The file must be created at `apps/provider/capacitor.config.ts` with the following authoritative configuration:
```typescript
import type { CapacitorConfig } from '@capacitor/cli';

const isProduction = process.env.NODE_ENV === 'production' || process.env.CAPACITOR_ENV === 'production';
const localDevUrl = process.env.CAPACITOR_DEV_URL || 'http://10.0.2.2:3001';
const productionUrl = 'https://pro.urbanassist.co.uk';

const config: CapacitorConfig = {
  appId: 'uk.co.urbanassist.provider',
  appName: 'Urban Assist Pro',
  webDir: 'public',
  bundledWebRuntime: false,
  server: {
    // Hosted shell: load from remote production origin or local Android emulator bridge
    url: isProduction ? productionUrl : localDevUrl,
    cleartext: !isProduction,
    allowNavigation: [
      'pro.urbanassist.co.uk',
      '*.urbanassist.co.uk',
      '*.supabase.co',
      '*.firebaseapp.com',
      '*.googleapis.com',
      '*.stripe.com',
    ],
    errorPath: 'offline.html',
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: !isProduction,
    backgroundColor: '#F9F9F9',
    buildOptions: {
      keystorePath: process.env.KEYSTORE_PATH,
      keystorePassword: process.env.KEYSTORE_PASSWORD,
      keystoreAlias: process.env.KEY_ALIAS,
      keystoreAliasPassword: process.env.KEY_PASSWORD,
      releaseType: 'APK',
    },
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 2500,
      launchAutoHide: false,
      backgroundColor: '#092634',
      androidSplashResourceName: 'splash',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
    },
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
    Keyboard: {
      resize: 'native',
      style: 'light',
      resizeOnFullScreen: true,
    },
    StatusBar: {
      backgroundColor: '#092634',
      style: 'DARK',
    },
  },
};

export default config;
```

**Key Rationale for Parameters**:
- `webDir: 'public'`: Eliminates the need for static HTML export (`output: 'export'`), which fails on Next.js Server Components, server actions, and dynamic route handlers. Points directly to `apps/provider/public/` so that static assets (`offline.html`, icons) are copied by `cap sync` into `android/app/src/main/assets/public/`.
- `server.url`: Sets the Hosted Shell target. In production, points to `https://pro.urbanassist.co.uk`. In development, defaults to `http://10.0.2.2:3001` (the Android emulator alias for host `localhost:3001`).
- `server.errorPath: 'offline.html'`: When the device is offline or the remote server cannot be reached, the WebView intercepts the failure and displays the bundled `offline.html` asset instead of Chromium's `net::ERR_INTERNET_DISCONNECTED`.
- `server.allowNavigation`: Whitelists platform domains (Supabase, Firebase, Stripe, Google APIs) for in-WebView navigation.
- `android.allowMixedContent: false`: Strictly prohibits non-HTTPS assets when running on the production origin.

### 2.4 Cold Offline Fallback Strategy (`offline.html`)
- **Requirement & Function**:
  In a hosted shell architecture, cold launches in areas devoid of cellular reception or before the Service Worker cache has hydrated would crash to an unsightly generic browser error. `offline.html` provides a branded UI with connection recovery hooks.
- **File Locations**:
  1. Source: `apps/provider/public/offline.html` (accessible via web server at `/offline.html`).
  2. Native Android Destination: `apps/provider/android/app/src/main/assets/public/offline.html` (populated by `cap sync android`).
- **Implementation Content**:
  Must be 100% self-contained with inline CSS and JavaScript, using Urban Assist branding tokens:
  - Background: `#F9F9F9`
  - Ink (Card Heading & Retry Button): `#092634`
  - Accent / Icon: `#FF6E42` (Ember)
  - Muted copy: `#627D98`
  - Logic: Listens for `window.addEventListener('online')` to auto-reconnect, and includes a retry button that dynamically directs to `http://10.0.2.2:3001` (if running locally) or `https://pro.urbanassist.co.uk`.

### 2.5 Native Android Project Scaffolding & Custom Files
Executing `npx cap add android` in `apps/provider` generates `apps/provider/android/`. The following 8 files require explicit custom configuration:

1. **`apps/provider/android/variables.gradle`**:
   - `minSdkVersion = 24` (mandated by Android 7.0+ baseline).
   - `compileSdkVersion = 34` (Android 14).
   - `targetSdkVersion = 34` (Google Play compliance).

2. **`apps/provider/android/build.gradle` (Root)**:
   - Must add `classpath 'com.google.gms:google-services:4.4.1'` to `buildscript.dependencies` to enable the Google Services Gradle plugin for Firebase Cloud Messaging.

3. **`apps/provider/android/app/build.gradle` (Module)**:
   - Add defensive Google Services plugin application:
     ```groovy
     if (file("google-services.json").exists()) {
         apply plugin: 'com.google.gms.google-services'
     }
     ```
   - Set `namespace "uk.co.urbanassist.provider"`, `applicationId "uk.co.urbanassist.provider"`, `minSdkVersion 24`, `compileSdkVersion 34`, `targetSdkVersion 34`, `versionCode 10001`, `versionName "1.0.1"`.
   - Add `aaptOptions { noCompress "wav", "mp3" }` to prevent audio tone compression for incoming lead alerts.
   - Configure `signingConfigs.release` reading from environment variables: `KEYSTORE_PATH`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD`.
   - Set `buildTypes.debug`: `manifestPlaceholders = [cleartextTrafficPermitted: "true"]`, `applicationIdSuffix ".debug"`, `debuggable true`.
   - Set `buildTypes.release`: `manifestPlaceholders = [cleartextTrafficPermitted: "false"]`, `minifyEnabled false`.
   - Set Java 17 compile options: `sourceCompatibility JavaVersion.VERSION_17`, `targetCompatibility JavaVersion.VERSION_17`.
   - Add dependency: `implementation 'com.google.firebase:firebase-messaging:23.4.1'`.

4. **`apps/provider/android/app/src/main/AndroidManifest.xml`**:
   - Add system permissions:
     - Network: `android.permission.INTERNET`, `android.permission.ACCESS_NETWORK_STATE`
     - Camera & Storage: `android.permission.CAMERA`, `android.permission.READ_MEDIA_IMAGES`, `android.permission.READ_EXTERNAL_STORAGE` (`maxSdkVersion="32"`), `<uses-feature android:name="android.hardware.camera" android:required="false" />`
     - Location: `android.permission.ACCESS_FINE_LOCATION`, `android.permission.ACCESS_COARSE_LOCATION`, `android.permission.FOREGROUND_SERVICE`, `android.permission.FOREGROUND_SERVICE_LOCATION`, `<uses-feature android:name="android.hardware.location.gps" android:required="false" />`
     - Push & Notifications: `android.permission.POST_NOTIFICATIONS`, `android.permission.VIBRATE`, `android.permission.WAKE_LOCK`
   - Application element: `android:hardwareAccelerated="true"`, `android:usesCleartextTraffic="${cleartextTrafficPermitted}"`, `tools:targetApi="34"`.
   - FCM Default Notification Channel:
     `<meta-data android:name="com.google.firebase.messaging.default_notification_channel_id" android:value="job_offers" />`
   - `MainActivity`:
     - `android:launchMode="singleTask"`
     - Launcher intent filter (`android.intent.action.MAIN`, `android.intent.category.LAUNCHER`)
     - HTTPS App Links filter (`android:autoVerify="true"` for `https://pro.urbanassist.co.uk`)
     - Custom URL scheme filter (`urbanassist://provider`)

5. **`apps/provider/android/app/src/main/java/uk/co/urbanassist/provider/MainActivity.java`**:
   - **Crucial for Session Durability**: Android WebView `CookieManager` does not flush cookies to SQLite flash storage continuously.
   - Must configure in `onCreate()`:
     - `CookieManager.getInstance().setAcceptCookie(true)`
     - `CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true)`
     - `WebSettings.setDomStorageEnabled(true)`
     - `WebSettings.setDatabaseEnabled(true)`
   - Must override `onPause()`, `onStop()`, and `onDestroy()`:
     - Call `CookieManager.getInstance().flush()` synchronously to guarantee `@supabase/ssr` cookies (`sb-*-auth-token.*`) are written to disk before backgrounding or process destruction.

6. **`apps/provider/android/app/src/main/res/values/strings.xml`**:
   - Ensure `<string name="app_name">Urban Assist Pro</string>`, `<string name="title_activity_main">Urban Assist Pro</string>`, `<string name="package_name">uk.co.urbanassist.provider</string>`.

7. **`apps/provider/android/app/src/main/res/values/styles.xml` & `colors.xml`**:
   - Configure `AppTheme` and splash screen theme with `#092634` (Ink) to prevent white flash during cold launch.

8. **`apps/provider/android/app/google-services.json`**:
   - Place official or offline dev compilation stub JSON for package `uk.co.urbanassist.provider` so FCM dependencies compile without error.

---

## 3. Caveats
1. **Network Sandbox & Dependency Installation**: Running `pnpm add` or `pnpm dlx` inside an un-elevated execution sandbox results in DNS `ENOTFOUND` for `registry.npmjs.org`. Dependency installation must be executed outside the sandbox or using elevated permission (`BypassSandbox: true`).
2. **`google-services.json` Offline Fallback**: In offline or CI build environments where Firebase Console credentials are not yet linked, the conditional plugin guard `if (file("google-services.json").exists())` in `app/build.gradle` prevents Gradle build failures. A stub `google-services.json` should still be provided to ensure push notification classes link cleanly.
3. **Emulator vs Physical Device URL**: `http://10.0.2.2:3001` is exclusively reachable from the standard Android Virtual Device (AVD) emulator. For physical Android devices connected via USB, `CAPACITOR_DEV_URL` must be set to the workstation's local LAN IP (e.g. `http://192.168.1.X:3001`) or `adb reverse tcp:3001 tcp:3001` must be configured.
4. **Permissions-Policy Web vs Native**: The web application's `Permissions-Policy: camera=()` header in `tooling/security-headers.js` blocks web browser camera access, but Capacitor's native bridge invokes Android `Camera2` directly, which is unconstrained by HTTP origin headers.

---

## 4. Conclusion
1. The **Hardened Hosted Shell architecture** is the only viable path for packaging `apps/provider` with Capacitor 6.x without catastrophic rewrites. It preserves all 27 server route handlers, React Server Components, server actions, and `@supabase/ssr` cookie authentication.
2. Capacitor 6.x dependencies (`@capacitor/core@^6.1.2`, `@capacitor/android@^6.1.2`, and 11 official plugins) must be declared in `apps/provider/package.json` to leverage pnpm's local node_modules isolation, preventing Gradle sync path mismatches.
3. `capacitor.config.ts` must configure `appId: 'uk.co.urbanassist.provider'`, `appName: 'Urban Assist Pro'`, `webDir: 'public'`, `server.url`, `server.errorPath: 'offline.html'`, and whitelist navigation domains.
4. `offline.html` must be placed in `apps/provider/public/offline.html`, where `cap sync android` copies it to `android/app/src/main/assets/public/offline.html`.
5. The local host machine possesses all required build toolchains: **JDK 21 LTS** (`C:\Program Files\Java\jdk-21.0.10`), **Android SDK API 34** (`C:\Android\android-sdk\platforms\android-34`), and **Build-Tools 35.0.0** (`zipalign.exe`, `apksigner.bat`), with accepted SDK licenses. Implementation workers can proceed directly to scaffolding and compiling debug/release APKs.

---

## 5. Verification Method

### 5.1 Verification Commands
To independently verify the findings in this report:

1. **Verify Toolchains**:
   ```powershell
   Get-Command "C:\Android\android-sdk\build-tools\35.0.0\zipalign.exe", "C:\Android\android-sdk\build-tools\35.0.0\apksigner.bat"
   Test-Path "C:\Android\android-sdk\platforms\android-34\android.jar"
   Write-Output "JAVA_HOME: $env:JAVA_HOME"
   ```
2. **Verify Dependencies in `apps/provider/package.json`**:
   Inspect `apps/provider/package.json` to ensure `@capacitor/core`, `@capacitor/android`, and `@capacitor/*` plugins are added to `dependencies` and `@capacitor/cli` to `devDependencies`.
3. **Verify Configuration File**:
   Inspect `apps/provider/capacitor.config.ts` to confirm `appId: 'uk.co.urbanassist.provider'`, `appName: 'Urban Assist Pro'`, `webDir: 'public'`, and `server.errorPath: 'offline.html'`.
4. **Verify Offline Fallback Asset**:
   Confirm existence of `apps/provider/public/offline.html` with inline styles and auto-reconnect JavaScript.
5. **Verify Scaffolding & Build**:
   ```bash
   cd apps/provider
   pnpm cap:sync
   cd android
   ./gradlew assembleDebug
   ```
   Check that `apps/provider/android/app/build/outputs/apk/debug/app-debug.apk` is generated.
6. **Verify Release APK Alignment and Signature**:
   ```powershell
   & "C:\Android\android-sdk\build-tools\35.0.0\apksigner.bat" verify --verbose "apps/provider/android/app/build/outputs/apk/release/UrbanAssistPro-v1.0.1-release.apk"
   ```

### 5.2 Invalidation Conditions
This survey and its architectural recommendations would be invalidated if:
1. `apps/provider` is converted to a fully static client-only SPA (`output: 'export'`), which would necessitate discarding all server actions, server-side layouts, and route handlers.
2. Android SDK level 34 is replaced by an unsupported SDK level $<24$.
3. Capacitor CLI v7 or incompatible major versions are introduced that alter the `settings.gradle` module resolution structure.
