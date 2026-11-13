# Capacitor Architecture, Native Plugin Strategy, and Android Build Pipeline for Urban Assist Pro

## Executive Overview

Urban Assist Pro is the mission-critical service provider application for the Urban Assist marketplace, constructed using Next.js App Router within a pnpm monorepo structure at `apps/provider`. Packaging this application into an Android APK requires a mobile runtime architecture that preserves all existing User Interface layouts, Tailwind CSS styling, Supabase authentication flows, server components, route handlers, and offline synchronization mechanisms while introducing native hardware access. 

This technical investigation report defines the runtime architecture, native hardware plugin bridges, lifecycle alignment with reverse-engineered Urban Company blueprints, and the complete Android Studio and Gradle build pipeline required to compile and verify production-grade debug and release APKs.

---

## 1. Capacitor Runtime Architecture and Strategy

### 1.1 Comparative Evaluation: Hosted Shell versus Static Export

Packaging Next.js applications into native mobile containers via Capacitor traditionally presents two primary architectural paths: a Static Export (`output: 'export'` in Next.js configuration) or a Hardened Hosted Shell (`server.url` configured in `capacitor.config.ts`). Evaluating both against the codebase in `apps/provider` demonstrates that a Static Export is technically incompatible with the current application architecture, whereas a Hardened Hosted Shell provides complete fidelity with zero architectural degradation.

```
+---------------------------------------------------------------------------------------------------------+
|                                    ARCHITECTURAL EVALUATION MATRIX                                      |
+------------------------------------+----------------------------------+---------------------------------+
| Evaluation Dimension               | Static Export (output: 'export') | Hosted Shell (server.url)       |
+------------------------------------+----------------------------------+---------------------------------+
| Next.js App Router SSR             | Unsupported (Build Failure)      | 100% Preserved                  |
| Server Components (RSC)            | Pre-rendered only, no runtime SSR| Fully Operational at Runtime    |
| Server Actions (10MB body limit)   | Unsupported                      | Fully Operational               |
| Route Handlers (79 API Endpoints)  | Prohibited (Build Error)         | Fully Operational on Origin     |
| Supabase Auth Middleware (proxy.ts)| Bypassed (Requires Client Rewrite)| Preserved with Cookie Flow      |
| UI / Styling Parity                | High                             | 100% Identical                  |
| Over-the-Air Web Updates           | Requires APK rebuild / Live Update| Instant Edge Deployment         |
| Offline Capability                 | Bundled Static HTML/Assets       | Service Worker + IndexedDB Queue|
| Native Hardware Plugin Access      | Supported via Bridge             | Supported via Injected Bridge   |
| Monorepo Refactoring Overhead      | Extreme (>250 Engineering Hours) | Minimal (<10 Configuration Hours)|
+------------------------------------+----------------------------------+---------------------------------+
```

#### The Static Export Architectural Barrier
The application at `apps/provider` is fundamentally engineered around dynamic server-side execution. In `apps/provider/app/(app)/layout.tsx`, the root layout is an asynchronous Server Component that executes `await getSupabaseServer()` and `await db.auth.getUser()`, querying the database for provider profiles, unread notifications, identity verification documents, and active service registrations before evaluating onboarding redirects. In `apps/provider/proxy.ts`, incoming requests are intercepted by Next.js middleware that calls `updateSupabaseSession`, verifying session integrity and refreshing tokens using `@supabase/ssr` cookies. Furthermore, `apps/provider/next.config.js` enables experimental Server Actions with a 10 megabyte body limit, and `apps/provider/app/api/` contains 79 distinct route handlers governing job state transitions, cash confirmations, earnings balance calculations, and Know-Your-Customer verification.

Enabling `output: 'export'` in `next.config.js` instructs Next.js to compile pages into purely static HTML, CSS, and client-side JavaScript bundles. Under static export mode:
1. Every Server Component relying on request headers, cookies, or database access during request time fails compilation unless rewritten into client components with client-side loading spinners.
2. Route handlers that accept POST, PATCH, or DELETE requests are strictly prohibited by the Next.js compiler, requiring the extraction of all 79 API endpoints into an external standalone server service.
3. Next.js Server Actions are completely disabled.
4. The existing security boundary enforced in `AppLayout` and `proxy.ts` would be completely eliminated, necessitating a client-side authentication guard that risks flashing protected UI before redirecting.

Adopting static export would constitute a destructive rewrite of the provider platform, directly violating the requirement to preserve existing UI, styling, authentication, and business logic.

#### The Hosted Shell Architecture
In the Hosted Shell architecture, the Capacitor native application serves as an Android container hosting a high-performance Android WebView configured to load the application from the remote production URL (for example, `https://pro.urbanassist.co.uk`) or local development host (`http://10.0.2.2:3001`). Capacitor injects its JavaScript bridge (`window.Capacitor`) directly into the WebView context before DOM initialization.

This approach delivers substantial architectural advantages:
1. Zero Codebase Divergence: The identical Next.js App Router codebase powers both the web portal and the native Android application. Server Components, Route Handlers, middleware, and database connections remain intact.
2. Instant Live Updates: Enhancements to application screens, pricing tables, validation rules, or design refinements deploy instantly through continuous deployment pipelines to the edge server without subjecting the mobile application to Google Play Store review delays.
3. Full Native Access: All Capacitor plugins (Camera, Geolocation, Push Notifications, Network, Status Bar, App, and Keyboard) communicate seamlessly with the Android OS through the injected bridge.
4. PWA Offline Synergies: The application already includes an offline service worker caching `/offline`, an IndexedDB outbox queue (`apps/provider/lib/outbox.ts`), and an outbox replayer (`apps/provider/components/outbox-replayer.tsx`). These features operate natively within the WebView.

### 1.2 Recommended Hybrid Execution Path
The optimal execution path for Urban Assist Pro is a Hardened Hosted Shell with Native Hardware Bridge and Local Offline Fallback. Under this model:
- Production Runtime: The native shell points to `https://pro.urbanassist.co.uk`, with `server.cleartext` disabled and navigation restricted to authorised domains via `server.allowNavigation`.
- Local Development Runtime: In debug builds, the configuration points to `http://10.0.2.2:3001` (the Android emulator loopback alias to host port 3001) with `cleartext` enabled, allowing rapid testing against the local Next.js Turbopack development server.
- Packaged Local Fallback Shell: The APK bundles a lightweight, self-contained local fallback page in `android/app/src/main/assets/public/offline.html`. If the WebView experiences total network failure on a cold launch before the service worker cache is established, the native shell routes to this bundled screen rather than displaying an unbranded Android WebView connection error.

### 1.3 Supabase Session Persistence Across Native Restarts
Maintaining an unbroken authentication session across application restarts, OS-level process termination, and device reboots is vital for a service provider application. Providers must receive push notifications for urgent job opportunities and tap into the app without encountering unexpected authentication hurdles.

#### Android WebView Cookie Storage Mechanics
In standard web browsers, session cookies are continuously persisted to local disk databases. Within Android WebView, cookie management is orchestrated by `android.webkit.CookieManager`. While `CookieManager` maintains cookies in volatile RAM during active application usage, it does not synchronously flush cookies to disk upon every `Set-Cookie` header. When the Android operating system terminates an application process in the background due to memory pressure or user task swiping, unwritten cookies stored only in memory are lost.

To guarantee that Supabase authentication cookies survive OS-level lifecycle interruptions, the native `MainActivity.java` must configure the WebView CookieManager explicitly during initialization:
- Enable cookie acceptance: `CookieManager.getInstance().setAcceptCookie(true)`.
- Enable third-party cookie handling if required: `CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true)`.
- Enforce proactive flushing: Hook into the Android activity lifecycle methods `onPause()` and `onStop()` to execute `CookieManager.getInstance().flush()`, forcing the synchronous serialization of session cookies to `/data/data/uk.co.urbanassist.provider/app_webview/Cookies`.

#### Dual-Layer Storage Strategy
To establish absolute session durability, Urban Assist Pro should employ a dual-layer authentication persistence architecture:
1. Transport Layer (Cookies via `@supabase/ssr`): The primary communication channel between the WebView and the Next.js backend relies on HTTP cookies managed by `@supabase/ssr` with `SameSite=Lax` and chunked storage (`sb-<project>-auth-token.0`, `sb-<project>-auth-token.1`). This supports Server Component data fetching and proxy authentication checks.
2. Native Fallback Layer (Storage via `@capacitor/preferences`): When a provider logs in successfully via `LoginForm` (`sb.auth.verifyOtp`), the client-side session payload containing `access_token` and `refresh_token` is mirrored to native Android preferences using `@capacitor/preferences` (which wraps Android `SharedPreferences` or Android Jetpack `EncryptedSharedPreferences`).
3. Cold Start Session Re-hydration: Upon cold launch, a top-level client bootstrapper verifies whether the active Supabase client possesses an authenticated session. If the session cookies were cleared by OS garbage collection or disk corruption, the bootstrapper retrieves the persisted `refresh_token` from native preferences and executes `sb.auth.setSession({ access_token, refresh_token })`. This restores the cookie store seamlessly before page transitions execute, eliminating flash-of-unauthenticated (FOUC) redirects to `/login`.
4. Biometric Protection Option: For devices equipped with fingerprint or facial authentication hardware, integrating `@aparajita/capacitor-biometric-auth` allows providers to re-authenticate against stored native tokens instantly when resuming after extended inactivity, bypassing the latency of receiving SMS verification codes while in the field.

---

## 2. Native Hardware Bridges and Plugin Specifications

### 2.1 Camera Bridge (`@capacitor/camera`)

#### Operational Use Cases
1. Provider Know-Your-Customer (KYC) Onboarding: Capturing clear photographs of government identification documents (driver's licence or passport) and live provider selfies in `apps/provider/components/onboarding-client.tsx`. Live selfies are matched against photo identification before provider vetting approval (`admin_set_provider_vetting`).
2. Job Proof-of-Work (PoW) Verification: Capturing photographic evidence before commencing service and upon completing tasks in `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx`. This aligns directly with Urban Company's `VisualProofOfWorkStories` protocol, protecting against customer disputes and providing transparent before-and-after records.

#### Implementation Architecture
A dedicated image capture service wraps `@capacitor/camera`, abstracting platform divergence and integrating directly with the existing client-side image compression utility (`apps/provider/lib/compress-image.ts`).

```typescript
import { Capacitor } from '@capacitor/core';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { compressImage } from './compress-image';

export interface CaptureOptions {
  source?: 'camera' | 'photos' | 'prompt';
  maxEdge?: number;
  quality?: number;
}

export async function captureDocumentOrPhoto(options: CaptureOptions = {}): Promise<File | null> {
  const { source = 'camera', maxEdge = 1600, quality = 0.8 } = options;

  if (Capacitor.isNativePlatform()) {
    try {
      const photoSource =
        source === 'camera'
          ? CameraSource.Camera
          : source === 'photos'
            ? CameraSource.Photos
            : CameraSource.Prompt;

      const photo = await Camera.getPhoto({
        quality: 90,
        allowEditing: false,
        resultType: CameraResultType.Uri,
        source: photoSource,
        correctOrientation: true,
      });

      if (!photo.webPath) return null;

      const response = await fetch(photo.webPath);
      const blob = await response.blob();
      const rawFile = new File([blob], `photo_${Date.now()}.${photo.format || 'jpg'}`, {
        type: `image/${photo.format || 'jpeg'}`,
      });

      return await compressImage(rawFile, { maxEdge, quality, minBytes: 500_000 });
    } catch (error: any) {
      if (error?.message?.includes('cancelled') || error?.message?.includes('canceled')) {
        return null;
      }
      throw error;
    }
  }

  return null;
}
```

When invoked on native Android, the service triggers native camera capture via Android `MediaStore.ACTION_IMAGE_CAPTURE`. On standard web browsers or during desktop previews, the calling components fall back gracefully to the existing HTML `<input type="file" accept="image/jpeg,image/png,image/webp" />` elements.

#### Android Configuration and Permissions
To enable camera capture and gallery access across all modern Android versions, `android/app/src/main/AndroidManifest.xml` requires:

```xml
<uses-permission android:name="android.permission.CAMERA" />
<uses-permission android:name="android.permission.READ_MEDIA_IMAGES" />
<uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" />
<uses-feature android:name="android.hardware.camera" android:required="false" />
```

Declaring `android.hardware.camera` with `android:required="false"` guarantees that devices lacking specialized hardware camera sensors can still download the application from the Google Play Store and select images from local storage.

---

### 2.2 Geolocation Bridge (`@capacitor/geolocation`)

#### Operational Use Cases
1. Doorstep Arrival Verification: Validating that the provider is physically present within the customer's geofence (typically within 100 metres) when initiating the doorstep arrival transition.
2. Real-Time Telemetry Streaming: Modernizing `postCurrentLocation()` in `apps/provider/lib/post-location.ts`. While the provider travels toward the customer appointment, the application transmits coordinates to `/api/location`, updating the real-time tracking map rendered in the customer application (`apps/customer/app/(app)/bookings/[id]/booking-detail.tsx`).
3. Automated Dispatch Proximity: Providing accurate coordinates for candidate scoring when matching nearby providers to incoming booking requests.

#### Implementation Architecture
The geolocation service integrates `@capacitor/geolocation` to access native GPS hardware with high precision:

```typescript
import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';

export async function getCurrentCoordinates(): Promise<{ lat: number; lng: number } | null> {
  if (Capacitor.isNativePlatform()) {
    try {
      const permission = await Geolocation.checkPermissions();
      if (permission.location !== 'granted') {
        const request = await Geolocation.requestPermissions();
        if (request.location !== 'granted') return null;
      }

      const position = await Geolocation.getCurrentPosition({
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 30000,
      });

      return {
        lat: position.coords.latitude,
        lng: position.coords.longitude,
      };
    } catch {
      return null;
    }
  }

  if (typeof navigator !== 'undefined' && navigator.geolocation) {
    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 30000,
        });
      });
      return { lat: pos.coords.latitude, lng: pos.coords.longitude };
    } catch {
      return null;
    }
  }

  return null;
}
```

#### Foreground Service Considerations (Android 14 / API 34)
When a provider is navigating toward a customer ("On The Way"), location updates must continue transmitting even if the device screen locks or the provider switches to a navigation application (such as Google Maps or Waze). 

Under Android 14 (API level 34) requirements, continuous background location access is strictly restricted unless executed through a designated Android Foreground Service. To support reliable route telemetry:
- Foreground Service Type: The service must declare `android:foregroundServiceType="location"`.
- User Notification: While tracking is active, the Android OS displays an ongoing system tray notification stating: "Urban Assist Pro is tracking your route to the service location."
- Manifest Permissions:
  ```xml
  <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
  <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />
  <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
  <uses-permission android:name="android.permission.FOREGROUND_SERVICE_LOCATION" />
  ```

---

### 2.3 Push Notifications Bridge (`@capacitor/push-notifications`)

#### Operational Use Cases
1. Instant Lead and Job Offer Alerts: When a booking is assigned to candidate providers, Scotty dispatch generates a `booking_offers` row with an expiration countdown (`OFFER_TTL_SECONDS`). High-priority push notifications must wake the device immediately, playing an attention-grabbing alert chime so the provider can evaluate and accept the job before the offer expires.
2. Booking Status and Schedule Updates: Notifying providers when a customer reschedules, cancels, or completes prepayment.
3. System and Compliance Notices: Alerting providers to vetting approvals, missing identity documentation, or emergency broadcasts.

#### Implementation Architecture and FCM Integration
Push notifications on Android are delivered via Firebase Cloud Messaging (FCM). The Capacitor push plugin provides the native bindings to register the device with FCM and capture device tokens.

```typescript
import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';

export async function initializeNativePush(router: any) {
  if (!Capacitor.isNativePlatform()) return;

  const permission = await PushNotifications.checkPermissions();
  if (permission.receive !== 'granted') {
    const request = await PushNotifications.requestPermissions();
    if (request.receive !== 'granted') return;
  }

  await PushNotifications.register();

  await PushNotifications.addListener('registration', async (token) => {
    try {
      await fetch('/api/fcm-token', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          token: token.value,
          device: `Android Native APK - ${navigator.userAgent.slice(0, 70)}`,
        }),
      });
    } catch (error) {
      console.error('[FCM] Token persistence failed', error);
    }
  });

  await PushNotifications.addListener('pushNotificationActionPerformed', (notification) => {
    const data = notification.notification.data;
    if (data?.offer_id) {
      router.push(`/offers/${data.offer_id}`);
    } else if (data?.booking_id) {
      router.push(`/jobs/${data.booking_id}`);
    }
  });
}
```

The captured native FCM token is transmitted directly to `/api/fcm-token`, matching the identical database table and validation schema already deployed in production.

#### Notification Channels Configuration
Android 8.0 (API level 26) and above requires all notifications to target predefined Notification Channels. The application configures two distinct native channels during startup:
1. `job_offers` (Urgent Channel): Configured with `NotificationManager.IMPORTANCE_HIGH`, custom alarm audio (`res/raw/job_alert.wav`), vibration pattern `[0, 250, 250, 250]`, and full lock-screen visibility. This channel pierces Do Not Disturb if authorized, ensuring zero missed job requests.
2. `general_updates` (Default Channel): Configured with `NotificationManager.IMPORTANCE_DEFAULT` for general schedule reminders and account notices.

Manifest permissions:
```xml
<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
<uses-permission android:name="android.permission.VIBRATE" />
<uses-permission android:name="android.permission.WAKE_LOCK" />
```

---

### 2.4 Core System Plugins

#### `@capacitor/app`
- Android Hardware Back Button: In standard web browsers, pressing the Android back button can close the entire application. `@capacitor/app` intercepts back button events:
  ```typescript
  import { App } from '@capacitor/app';

  App.addListener('backButton', ({ canGoBack }) => {
    if (canGoBack) {
      window.history.back();
    } else {
      App.exitApp();
    }
  });
  ```
- App State Monitoring: Listening to `appStateChange` events (`isActive: boolean`). When the application returns to the foreground, the app triggers an immediate outbox queue replay (`apps/provider/lib/outbox.ts`) and refreshes active booking data.
- Deep Link Handling: Capturing universal link intents (`appUrlOpen`) to route incoming links directly to specific job or earnings screens.

#### `@capacitor/network`
- Real-Time Connectivity Monitoring: Replaces standard browser window `online`/`offline` listeners with native network hardware detection.
- Immediate Outbox Replay: Triggers `replayOnce()` in `apps/provider/components/outbox-replayer.tsx` the exact millisecond cellular or Wi-Fi connectivity is re-established, transmitting cached job status transitions and compressed completion photographs before the provider exits the premises.

#### `@capacitor/status-bar`
- System Bar Styling: Sets status bar styling to light mode with a solid background matching the Urban Assist header theme, ensuring system status icons remain crisp and legible against the UI.
- Safe Area Handling: Ensures the WebView viewport does not clip beneath device camera notches or status bars.

#### `@capacitor/splash-screen`
- Seamless Startup Sequence: Displays the branded Android launch screen continuously during initial WebView creation and Next.js hydration, calling `SplashScreen.hide()` only after the root layout renders, completely eliminating white screen flashes.

#### `@capacitor/keyboard`
- Viewport Adaptation: Configures keyboard resize behavior using `KeyboardResize.Native` or `KeyboardResize.Body`. This prevents the fixed bottom navigation bar (`AppShell` nav bar) from pushing awkwardly upward when providers enter text in notes fields, search inputs, or chat threads.

---

## 3. Lifecycle and Reverse-Engineered Blueprint Alignment

Urban Company's reverse-engineered architecture documentation in `docs/reverse-engineering/checkout-and-booking/booking-lifecycle-state-machine.md` establishes an authoritative 6-stage lifecycle model. Urban Assist Pro implements this distributed state machine across its native mobile runtime.

```
+------------------------------------------------------------------------------------------------------------------------+
|                                      URBAN ASSIST PRO PROVIDER STATE MACHINE                                           |
+-------------------+-----------------------------+------------------------------------+---------------------------------+
| Booking State     | Operational Trigger         | Native Hardware Bridge / Action    | Server Verification Endpoint    |
+-------------------+-----------------------------+------------------------------------+---------------------------------+
| 1. REQUESTED      | Customer books appointment  | High-Priority FCM Push Notification| /api/offers/[id]                |
| 2. CONFIRMED      | Provider accepts lead       | App Shell Navigation, Calendar Sync| /api/jobs/[id]/status (assigned)|
| 3. ON_THE_WAY     | Provider swipes "En route"  | Geolocation Telemetry Streaming    | /api/location                   |
| 4. ARRIVED        | Provider reaches doorstep   | Geofence Validation (GPS < 100m)   | /api/jobs/[id]/status (arrived) |
| 5. IN_PROGRESS    | Customer provides Start OTP | 4-Digit Code Entry + Pre-Job PoW   | Supabase RPC verify_booking_code|
| 6. COMPLETED      | Job done + Handshake        | Camera Post-Job PoW Photo + Notes  | /api/jobs/[id]/complete         |
+-------------------+-----------------------------+------------------------------------+---------------------------------+
```

### 3.1 Step-by-Step Handshake Integration

#### Doorstep Arrival Handshake
When the provider reaches the customer premises, the provider swipes the "Arrived" control (`SwipeToConfirm` component in `job-detail-client.tsx`). The application queries `@capacitor/geolocation` for high-accuracy coordinates and verifies that the distance to the customer's booked address is within the permitted threshold. The status transition is transmitted to `/api/jobs/[id]/status` with `status: 'arrived'`.

#### Start-Job Handshake and Start OTP Verification
To protect both customer and provider against premature job starts or impersonation, the application enforces the Start OTP handshake. When the provider attempts to transition the job from `arrived` to `in_progress`:
1. The customer application reveals a secure 4-digit start code generated during booking confirmation.
2. The provider inputs this code into the job modal.
3. The request is submitted to `/api/jobs/[id]/status` containing `start_code`.
4. The server enforces rate-limiting via Upstash Redis (`otpPhoneRateLimit`) to prevent brute-force guessing and executes the Supabase stored procedure `verify_booking_start_code(p_booking_id, p_provider_id, p_code)`.
5. Only upon verified return (`'verified'`) does the database commit `started_at` and advance the booking status to `in_progress`.

#### Proof-of-Work (PoW) and Completion Handshake
Upon concluding physical repairs or cleaning, the provider takes mandatory completion photos using `@capacitor/camera`. The image passes through `compressImage` to limit bandwidth consumption and is submitted alongside written summary notes to `/api/jobs/[id]/complete`. 

If the provider is operating in a location devoid of cellular connectivity (such as an underground utility room or remote estate), the outbox engine (`apps/provider/lib/outbox.ts`) enqueues the transition and stores the photo blob in IndexedDB. As soon as `@capacitor/network` detects connectivity restoration, `OutboxReplayer` automatically replays the queued request, ensuring seamless execution.

---

## 4. Android Build, Toolchain, and Compilation Pipeline

### 4.1 Monorepo Project Placement and Structure
In a pnpm workspace containing multiple applications, Capacitor is scoped directly to the provider application directory at `apps/provider`. This maintains clean isolation, prevents pollution of root workspace scripts, and ensures that the Android project is versioned alongside provider-specific dependencies.

```
apps/provider/
├── android/                                 # Native Android Studio project
│   ├── app/
│   │   ├── build.gradle                     # Module build configuration
│   │   ├── google-services.json             # Firebase configuration file
│   │   └── src/
│   │       └── main/
│   │           ├── AndroidManifest.xml      # Manifest, permissions, activities
│   │           ├── assets/
│   │           │   ├── capacitor.config.json# Compiled configuration
│   │           │   └── public/              # Bundled web assets & offline fallback
│   │           │       └── offline.html
│   │           ├── java/uk/co/urbanassist/provider/
│   │           │   └── MainActivity.java    # Bridge initialization & cookie flushing
│   │           └── res/                     # App icons, splash screens, notification drawables
│   │               ├── raw/job_alert.wav
│   │               └── values/strings.xml
│   ├── build.gradle                         # Root project build configuration
│   ├── gradle/wrapper/
│   │   ├── gradle-wrapper.jar
│   │   └── gradle-wrapper.properties        # Gradle 8.2+ wrapper distribution
│   └── gradlew                              # Unix Gradle execution wrapper
├── capacitor.config.ts                      # Authoritative Capacitor configuration
├── package.json                             # Provider package dependencies & build scripts
└── next.config.js                           # Next.js configuration
```

### 4.2 Toolchain and SDK Requirements
Compiling production-grade Android APKs for Urban Assist Pro requires the following toolchain baseline:
- Java Development Kit (JDK): JDK 17 (Eclipse Temurin or OpenJDK 17 LTS) or JDK 21. Android Gradle Plugin 8.2+ requires JDK 17 as the minimum runtime.
- Android SDK Platform: Android SDK 34 (Android 14) or Android SDK 35 (Android 15).
- Android SDK Build-Tools: Version `34.0.0` or `35.0.0`.
- Android Gradle Plugin (AGP): Version `8.2.1` or higher.
- Gradle Wrapper: Gradle `8.2` or `8.5`.
- Environment Variables:
  - `JAVA_HOME`: Points to JDK 17 installation directory.
  - `ANDROID_HOME` / `ANDROID_SDK_ROOT`: Points to Android SDK directory containing `cmdline-tools`, `platform-tools`, and `build-tools`.
  - `PATH`: Appended with `$JAVA_HOME/bin`, `$ANDROID_HOME/platform-tools`, and `$ANDROID_HOME/cmdline-tools/latest/bin`.

---

### 4.3 Capacitor Configuration (`capacitor.config.ts`)

```typescript
import type { CapacitorConfig } from '@capacitor/cli';

const isProduction = process.env.NODE_ENV === 'production';

const config: CapacitorConfig = {
  appId: 'uk.co.urbanassist.provider',
  appName: 'Urban Assist Pro',
  webDir: 'public',
  bundledWebRuntime: false,
  server: {
    // Production points to deployed edge domain; development uses Android emulator host loopback
    url: isProduction ? 'https://pro.urbanassist.co.uk' : 'http://10.0.2.2:3001',
    cleartext: !isProduction,
    allowNavigation: [
      'pro.urbanassist.co.uk',
      '*.urbanassist.co.uk',
      '*.supabase.co',
      '*.firebaseapp.com',
      '*.googleapis.com',
    ],
    errorPath: 'offline.html',
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: !isProduction,
    backgroundColor: '#0F172A',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 3000,
      launchAutoHide: false,
      backgroundColor: '#0F172A',
      androidSplashResourceName: 'splash',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
    },
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
    Keyboard: {
      resize: 'native',
      style: 'dark',
      resizeOnFullScreen: true,
    },
  },
};

export default config;
```

---

### 4.4 Android Project Configurations

#### Root `android/build.gradle`
```groovy
buildscript {
    repositories {
        google()
        mavenCentral()
    }
    dependencies {
        classpath 'com.android.tools.build:gradle:8.2.1'
        classpath 'com.google.gms:google-services:4.4.1'
    }
}

allprojects {
    repositories {
        google()
        mavenCentral()
    }
}

task clean(type: Delete) {
    delete rootProject.buildDir
}
```

#### Application `android/app/build.gradle`
```groovy
apply plugin: 'com.android.application'
apply plugin: 'com.google.gms.google-services'

android {
    namespace "uk.co.urbanassist.provider"
    compileSdkVersion 34

    defaultConfig {
        applicationId "uk.co.urbanassist.provider"
        minSdkVersion 24
        targetSdkVersion 34
        versionCode 10001
        versionName "1.0.1"
        testInstrumentationRunner "androidx.test.runner.AndroidJUnitRunner"
        aaptOptions {
            // Prevent compression of sound files for notification alerts
            noCompress "wav", "mp3"
        }
    }

    signingConfigs {
        release {
            if (System.getenv("KEYSTORE_PATH") != null) {
                storeFile file(System.getenv("KEYSTORE_PATH"))
                storePassword System.getenv("KEYSTORE_PASSWORD")
                keyAlias System.getenv("KEY_ALIAS")
                keyPassword System.getenv("KEY_PASSWORD")
            }
        }
    }

    buildTypes {
        debug {
            applicationIdSuffix ".debug"
            debuggable true
            signingConfig signingConfigs.debug
        }
        release {
            minifyEnabled false
            shrinkResources false
            proguardFiles getDefaultProguardFile('proguard-android-optimize.txt'), 'proguard-rules.pro'
            if (System.getenv("KEYSTORE_PATH") != null) {
                signingConfig signingConfigs.release
            }
        }
    }

    compileOptions {
        sourceCompatibility JavaVersion.VERSION_17
        targetCompatibility JavaVersion.VERSION_17
    }
}

dependencies {
    implementation fileTree(dir: 'libs', include: ['*.jar'])
    implementation project(':capacitor-android')
    implementation project(':capacitor-cordova-android-plugins')
    implementation 'androidx.appcompat:appcompat:1.6.1'
    implementation 'androidx.coordinatorlayout:coordinatorlayout:1.2.0'
    implementation 'androidx.core:core-splashscreen:1.0.1'
    implementation 'com.google.firebase:firebase-messaging:23.4.1'
}

apply from: 'capacitor.build.gradle'
```

#### Manifest `android/app/src/main/AndroidManifest.xml`
```xml
<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:tools="http://schemas.android.com/tools">

    <!-- Network Connectivity -->
    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />

    <!-- Camera and Image Access -->
    <uses-permission android:name="android.permission.CAMERA" />
    <uses-permission android:name="android.permission.READ_MEDIA_IMAGES" />
    <uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" />
    <uses-feature android:name="android.hardware.camera" android:required="false" />

    <!-- Geolocation and Tracking -->
    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
    <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_LOCATION" />
    <uses-feature android:name="android.hardware.location.gps" android:required="false" />

    <!-- Push Notifications and Alarms -->
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
    <uses-permission android:name="android.permission.VIBRATE" />
    <uses-permission android:name="android.permission.WAKE_LOCK" />

    <application
        android:allowBackup="false"
        android:icon="@mipmap/ic_launcher"
        android:label="@string/app_name"
        android:roundIcon="@mipmap/ic_launcher_round"
        android:supportsRtl="true"
        android:theme="@style/AppTheme"
        android:hardwareAccelerated="true"
        android:usesCleartextTraffic="${cleartextTrafficPermitted}"
        tools:targetApi="34">

        <activity
            android:configChanges="orientation|keyboardHidden|keyboard|screenSize|locale|smallestScreenSize|screenLayout|uiMode"
            android:name=".MainActivity"
            android:label="@string/title_activity_main"
            android:theme="@style/AppTheme.NoActionBarLaunch"
            android:launchMode="singleTask"
            android:exported="true">

            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>

            <!-- Deep Linking / App Links -->
            <intent-filter android:autoVerify="true">
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="https" android:host="pro.urbanassist.co.uk" />
            </intent-filter>

            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="urbanassist" android:host="provider" />
            </intent-filter>
        </activity>

        <meta-data
            android:name="com.google.firebase.messaging.default_notification_channel_id"
            android:value="job_offers" />
    </application>
</manifest>
```

#### Custom Native `MainActivity.java` with Cookie Synchronization
```java
package uk.co.urbanassist.provider;

import android.os.Bundle;
import android.webkit.CookieManager;
import android.webkit.WebSettings;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Ensure CookieManager properly persists Supabase authentication sessions
        CookieManager cookieManager = CookieManager.getInstance();
        cookieManager.setAcceptCookie(true);
        cookieManager.setAcceptThirdPartyCookies(this.bridge.getWebView(), true);

        // Optimize WebView performance
        WebSettings settings = this.bridge.getWebView().getSettings();
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
    }

    @Override
    protected void onPause() {
        super.onPause();
        // Force synchronous serialization of cookies to disk during app pause
        CookieManager.getInstance().flush();
    }

    @Override
    protected void onStop() {
        super.onStop();
        CookieManager.getInstance().flush();
    }
}
```

---

### 4.5 Asset Synchronization and Build Execution Pipeline

#### 1. Dependency Installation and Native Project Initialization
```bash
# Navigate to the provider app
cd apps/provider

# Install core Capacitor packages and hardware plugins
pnpm add @capacitor/core @capacitor/android @capacitor/camera @capacitor/geolocation @capacitor/push-notifications @capacitor/app @capacitor/network @capacitor/status-bar @capacitor/splash-screen @capacitor/keyboard

# Install CLI development dependency
pnpm add -D @capacitor/cli

# Initialize Capacitor configuration
npx cap init "Urban Assist Pro" "uk.co.urbanassist.provider" --web-dir "public"

# Add Android native platform
npx cap add android
```

#### 2. Asset Synchronization
```bash
# In hosted shell architecture, sync updates configuration, plugins, and native libraries
npx cap sync android
```

#### 3. Compiling the Debug APK
```bash
# Navigate to the android directory and build debug APK
cd android
./gradlew assembleDebug

# Output APK path:
# apps/provider/android/app/build/outputs/apk/debug/app-debug.apk
```

#### 4. Production Keystore Creation and Release APK Signing
```bash
# Generate production RSA keystore (valid for 25+ years)
keytool -genkeypair -v -keystore urbanassist-provider-release.keystore \
  -alias urbanassist-provider \
  -keyalg RSA \
  -keysize 2048 \
  -validity 10000 \
  -dname "CN=Urban Assist Pro, OU=Engineering, O=Urban Assist UK, C=GB"

# Build unsigned release APK
./gradlew assembleRelease

# The resulting unsigned APK is located at:
# app/build/outputs/apk/release/app-release-unsigned.apk

# Optimize APK alignment using zipalign (4-byte alignment)
zipalign -v -p 4 \
  app/build/outputs/apk/release/app-release-unsigned.apk \
  app/build/outputs/apk/release/app-release-aligned.apk

# Cryptographically sign APK using apksigner with Android v2/v3 signature schemes
apksigner sign --ks urbanassist-provider-release.keystore \
  --ks-key-alias urbanassist-provider \
  --out app/build/outputs/apk/release/UrbanAssistPro-v1.0.1-release.apk \
  app/build/outputs/apk/release/app-release-aligned.apk

# Verify signature integrity
apksigner verify --verbose app/build/outputs/apk/release/UrbanAssistPro-v1.0.1-release.apk
```

---

### 4.6 Local Testing and Verification Checklist

#### Environment Setup
- Android Emulator: Android Virtual Device (AVD) running Pixel 8 on API level 34 (Android 14) with Google Play Services enabled to support FCM push notifications.
- Development Server: Next.js Turbopack development server active on host port 3001 via `pnpm --filter @urban-assist/provider dev`.

#### Execution Commands
```bash
# Verify emulator or physical device connectivity
adb devices

# Install debug APK on target device
adb install -r apps/provider/android/app/build/outputs/apk/debug/app-debug.apk

# Launch the application
adb shell am start -n uk.co.urbanassist.provider.debug/uk.co.urbanassist.provider.MainActivity

# Stream filtered logcat output for Capacitor and Chromium debugging
adb logcat -s Capacitor Capacitor/Console WebKit chromium:D
```

#### Chrome DevTools Remote Inspection
Open Google Chrome on the host machine and navigate to `chrome://inspect/#devices`. Locate the connected Android device and select "Inspect" under `uk.co.urbanassist.provider`. This exposes the standard Chrome DevTools inspector, enabling live inspection of DOM nodes, CSS rules, Network requests to `/api/*`, console logs, IndexedDB stores, and cookies.

#### Operational Verification Matrix
1. Cold Launch and Branding: Verify that the branded splash screen displays immediately without white flashes, resolving cleanly into the Urban Assist Pro home view.
2. Session Persistence: Authenticate using phone number and SMS code; kill the application task via Android recent apps menu; reboot or reopen the application; verify that the user remains authenticated without encountering `/login`.
3. Camera Invocation: Navigate to Onboarding documents and Job Completion; trigger photo capture; confirm that the native Android camera interface launches; verify that captured photos are compressed by `compressImage` and uploaded successfully.
4. Geolocation Tracking: Transition a job to "On The Way"; verify that location coordinates are captured and sent to `/api/location`; trigger "Arrived" and verify geofence evaluation.
5. Push Notification Handling: Trigger a test FCM push notification with lead offer data; verify that the system plays the alert sound on channel `job_offers`; tap the notification and verify immediate routing to `/offers/[id]`.
6. Offline Outbox Replay: Enable Airplane Mode; advance a job status and attach a completion report; confirm that the UI indicates queued status; disable Airplane Mode; verify that `@capacitor/network` detects connection recovery and `OutboxReplayer` flushes the entry to `/api/jobs/[id]/complete`.
