# Engineering Specification & Phased Execution Plan: Urban Assist Pro Android APK (Capacitor)

**Document ID**: `ENG-PLAN-CAP-AND-001`  
**Application Target**: `apps/provider` (`@urban-assist/provider`)  
**Package Identifier**: `uk.co.urbanassist.provider`  
**Application Name**: Urban Assist Pro  
**Author**: Engineering Architecture Team (`worker_plan`)  
**Status**: APPROVED / READY FOR IMPLEMENTATION  
**Target Architecture**: Hardened Hosted Shell with Native Bridges & Offline Outbox Fallback  
**Monorepo Location**: `c:\workspace\urban-assist`  

---

## 1. Executive Summary & Architectural Overview

### 1.1 Mission, Principles, and Scope

Urban Assist Pro is the mission-critical mobile workplace for skilled service professionals (tradespeople, technicians, cleaners, and beauty professionals) operating across the United Kingdom. Built on Next.js 16 (App Router), React 19, Tailwind CSS v4, and Supabase, the web application manages the end-to-end operational lifecycle: identity and document onboarding (KYC), incoming lead dispatch broadcast evaluation, turn-by-turn navigation, doorstep geofence arrival, cryptographic start-job verification, visual proof-of-work compliance, and automated financial settlement.

The objective of this engineering initiative is to package `apps/provider` into a production-grade native Android Application Package (APK) and Android App Bundle (AAB) using Capacitor 6.x. The primary architectural mandate is uncompromising: **preserve 100% of existing UI layouts, Tailwind styling tokens, Supabase authentication flows, server-side data loading, and business logic without architectural divergence between the web and native platforms**.

Key Deliverables:

- Scaffolding of Capacitor 6.x inside `apps/provider` within the pnpm monorepo.
- Native Android Studio project rooted in `apps/provider/android` with Android SDK 34 compatibility.
- Hardened Hosted Shell architecture with secure local offline fallback (`offline.html`).
- Native session persistence engine preserving Supabase cookies across Android process destruction and reboots.
- Production-grade native hardware bridges for Camera, Geolocation, Push Notifications (FCM), Haptics, and System Navigation.
- Seamless alignment with the reverse-engineered 6-stage Urban Company booking lifecycle state machine (`docs/reverse-engineering/`).
- Automated, reproducible Gradle build and cryptographic signing pipeline generating release APKs.
- Exhaustive verification protocol spanning Android Virtual Devices (AVD), physical hardware, and remote Chrome DevTools debugging.

---

### 1.2 Core Architectural Decision: Hardened Hosted Shell vs. Static Export

Packaging modern Next.js applications into native mobile containers presents two fundamental paths: Static HTML Export (`output: 'export'`) or a Hardened Hosted Shell (`server.url` in `capacitor.config.ts`). A rigorous technical evaluation reveals that a Static Export is fundamentally incompatible with the existing architecture of `apps/provider`, while the Hardened Hosted Shell guarantees total operational fidelity.

#### Comparative Architectural Matrix

| Dimension | Static HTML Export (`output: 'export'`) | Hardened Hosted Shell (`server.url`) | Architectural Impact on Urban Assist Pro |
| :--- | :--- | :--- | :--- |
| **Next.js App Router SSR** | Broken (Build fails on dynamic routes) | 100% Preserved | Root layouts, dashboards, and job detail loaders run dynamically on edge Node.js. |
| **React Server Components (RSC)** | Pre-rendered static shells only | Fully Operational | Parallel database queries (`loadJobs`, `loadEarnings`) execute with zero client bundle overhead. |
| **Server Actions (`bodySizeLimit: 10mb`)** | Unsupported / Prohibited | 100% Preserved | Document KYC and multi-megabyte photo uploads function without restructuring. |
| **API Route Handlers (27 in Provider, 91 in Monorepo)** | Build Failure (POST/PATCH routes banned) | 100% Preserved | Status updates, OTP verification, cash confirmations remain hosted on the server origin. |
| **Supabase Auth Middleware (`proxy.ts`)** | Bypassed / Non-functional | 100% Preserved | Session validation, token refresh, and role gates execute on every incoming HTTP request. |
| **Cookie Authentication (`@supabase/ssr`)** | Requires complete client-side rewrite | Fully Functional | Cookie-based HTTP transport works out of the box with Android `CookieManager`. |
| **Styling & UI Parity** | High | 100% Identical | Tailwind CSS v4 design tokens, safe-area insets, and animations render identically. |
| **Over-The-Air (OTA) Updates** | Requires APK recompilation or complex bundles | Instant Deployment | Feature releases, pricing updates, and bug fixes deploy instantly without Play Store review. |
| **Hardware Bridge Access** | Supported via JavaScript bridge | Supported via Injected Bridge | Capacitor injects `@capacitor/core` bridge into the remote origin WebView context. |
| **Engineering Refactoring Effort** | Catastrophic (>300 engineering hours) | Zero (<8 configuration hours) | Preserves entire existing investment; zero refactoring of UI or business domain logic. |

#### Why Static Export Fails the Integrity Standard

The codebase in `apps/provider` is explicitly architected around dynamic Server Components and Edge Route Handlers:

1. `apps/provider/app/(app)/layout.tsx` is an asynchronous Server Component that executes `await getSupabaseServer()` and `await db.auth.getUser()`. It evaluates provider KYC status, vetting levels, and active service counts on the server before streaming HTML to the client. Under static export, this layout fails compilation because cookies and headers cannot be evaluated statically.
2. `apps/provider/proxy.ts` implements Next.js middleware intercepting protected routes, checking session freshness via `@supabase/ssr`, and enforcing role verification (`profiles.role === 'provider'`). Static export eliminates server-side middleware entirely, creating severe security vulnerabilities.
3. `apps/provider/app/api/` contains 27 dedicated server-side route handlers (out of 91 total route handlers across the monorepo) handling database mutations, Stripe Connect payouts, Twilio SMS dispatch, and PostgreSQL RPC execution with service-role privileges. Enabling `output: 'export'` causes `next build` to terminate immediately with fatal compilation errors upon encountering these routes.

**Architectural Recommendation**: The Urban Assist Pro Android APK will be implemented exclusively as a **Hardened Hosted Shell with Native Bridges and Local Offline Fallback**.

```
+----------------------------------------------------------------------------------------------------+
|                             HARDENED HOSTED SHELL RUNTIME ARCHITECTURE                             |
+----------------------------------------------------------------------------------------------------+
|                                                                                                    |
|  Android Operating System (API Level 24 - 34)                                                      |
|  +----------------------------------------------------------------------------------------------+  |
|  |  Urban Assist Pro Native Container (uk.co.urbanassist.provider)                              |  |
|  |                                                                                              |  |
|  |  +-----------------------------------+          +-----------------------------------------+  |  |
|  |  |  MainActivity.java (BridgeActivity)|          |  Android System Services                |  |  |
|  |  |  - CookieManager.flush() onPause   |          |  - FusedLocationProviderClient (GPS)   |  |  |
|  |  |  - WebChromeClient permissions    |          |  - Camera2 API (Hardware Shutter)      |  |  |
|  |  |  - Hardware Back Button Intercept  |          |  - Firebase Cloud Messaging (FCM)       |  |  |
|  |  +-----------------+-----------------+          |  - Android VibratorService (Haptics)    |  |  |
|  |                    | Injected Bridge            +--------------------+--------------------+  |  |
|  |                    v                                                 ^                        |  |
|  |  +-------------------------------------------------------------------+--------------------+  |  |
|  |  |  Android System WebView (Chromium Engine)                                              |  |  |
|  |  |                                                                                        |  |  |
|  |  |  window.Capacitor JavaScript Bridge <--------------------------------------------------+  |  |
|  |  |  +----------------------------------------------------------------------------------+  |  |
|  |  |  | Remote Origin: https://pro.urbanassist.co.uk (or http://10.0.2.2:3001 in debug)   |  |  |
|  |  |  |                                                                                  |  |  |
|  |  |  |  - Next.js 16.4.1 App Router Client Components ('use client')                     |  |  |
|  |  |  |  - Tailwind CSS v4 Engine + UI Design Tokens (Ember #FF6E42, Ink #092634)       |  |  |
|  |  |  |  - Native Bridge Abstractions (apps/provider/lib/native/*)                       |  |  |
|  |  |  |  - Dual-Stream Realtime (Supabase Realtime + Firebase RTDB)                       |  |  |
|  |  |  |  - IndexedDB Offline Outbox (apps/provider/lib/outbox.ts)                       |  |  |
|  |  |  +----------------------------------------------------------------------------------+  |  |
|  |  |                                                                                        |  |  |
|  |  |  Bundled Asset Fallback (android/app/src/main/assets/public/offline.html)              |  |  |
|  |  +----------------------------------------------------------------------------------------+  |  |
|  +----------------------------------------------------------------------------------------------+  |
+----------------------------------------------------------------------------------------------------+
```

---

## 2. Phase 1: Capacitor Core Initialization & Monorepo Configuration

### 2.1 Dependencies and pnpm Monorepo Scoping

Capacitor dependencies must be installed directly inside `apps/provider` to preserve strict package isolation in the pnpm workspace:

```bash
# Navigate to the provider application directory
cd apps/provider

# Install runtime Capacitor core and official native plugins
pnpm add @capacitor/core@^6.1.2 \
  @capacitor/android@^6.1.2 \
  @capacitor/camera@^6.0.2 \
  @capacitor/geolocation@^6.0.1 \
  @capacitor/push-notifications@^6.0.2 \
  @capacitor/app@^6.0.1 \
  @capacitor/haptics@^6.0.1 \
  @capacitor/network@^6.0.2 \
  @capacitor/status-bar@^6.0.1 \
  @capacitor/splash-screen@^6.0.2 \
  @capacitor/keyboard@^6.0.2 \
  @capacitor/preferences@^6.0.2 \
  @capacitor/browser@^6.0.2

# Install Capacitor CLI as developer dependency
pnpm add -D @capacitor/cli@^6.1.2
```

Add native mobile maintenance scripts to `apps/provider/package.json` (using explicit `CAPACITOR_ENV` to ensure `capacitor.config.ts` bakes the production origin into the release APK assets):

```json
{
  "scripts": {
    "cap:sync": "cap sync android",
    "cap:open": "cap open android",
    "cap:build:debug": "CAPACITOR_ENV=development cap sync android && cd android && ./gradlew assembleDebug",
    "cap:build:release": "CAPACITOR_ENV=production cap sync android && cd android && ./gradlew assembleRelease"
  }
}
```

---

### 2.2 Authoritative Capacitor Configuration (`apps/provider/capacitor.config.ts`)

Create `apps/provider/capacitor.config.ts` with strict environment toggles:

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

---

### 2.3 Android Studio Project Initialization

Execute the initial scaffolding within `apps/provider`:

```bash
# Initialize Capacitor metadata
npx cap init "Urban Assist Pro" "uk.co.urbanassist.provider" --web-dir "public"

# Generate the native Android project directory structure
npx cap add android
```

This creates `apps/provider/android/` containing the standard Gradle multi-project hierarchy:

- `apps/provider/android/build.gradle` (root Gradle build script)
- `apps/provider/android/app/build.gradle` (app module build script)
- `apps/provider/android/app/src/main/AndroidManifest.xml` (system permissions and component registry)
- `apps/provider/android/app/src/main/java/uk/co/urbanassist/provider/MainActivity.java` (native bridge activity entrypoint)

---

### 2.4 Cold Offline Fallback Strategy (`offline.html`)

In a Hosted Shell architecture, if the technician launches the application in an underground basement, remote rural valley, or airplane mode before the Service Worker cache is seeded, the WebView will fail to load the remote origin. To prevent an unsightly Android system error (`net::ERR_INTERNET_DISCONNECTED`), a branded offline fallback must be bundled into native assets.

Create `apps/provider/public/offline.html` (which is copied during `cap sync` into `android/app/src/main/assets/public/offline.html`):

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover">
  <title>Offline — Urban Assist Pro</title>
  <style>
    :root {
      --bg: #F9F9F9;
      --ink: #092634;
      --accent: #FF6E42;
      --muted: #627D98;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      background-color: var(--bg);
      color: var(--ink);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      padding: 24px;
      text-align: center;
    }
    .card {
      background: #FFFFFF;
      border: 1px solid #E4E9EC;
      border-radius: 16px;
      padding: 32px 24px;
      max-width: 360px;
      width: 100%;
      box-shadow: 0 4px 12px rgba(9, 38, 52, 0.05);
    }
    .icon {
      width: 56px;
      height: 56px;
      margin: 0 auto 20px;
      background: #FFF0EB;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      color: var(--accent);
    }
    h1 { font-size: 20px; font-weight: 700; margin-bottom: 8px; color: var(--ink); }
    p { font-size: 14px; color: var(--muted); line-height: 1.5; margin-bottom: 24px; }
    button {
      background: var(--ink);
      color: #FFFFFF;
      border: none;
      border-radius: 12px;
      padding: 14px 24px;
      font-size: 15px;
      font-weight: 600;
      width: 100%;
      cursor: pointer;
      min-height: 48px;
    }
    button:active { opacity: 0.9; }
  </style>
</head>
<body>
  <div class="card">
    <div class="icon">
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <line x1="1" y1="1" x2="23" y2="23"></line>
        <path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55"></path>
        <path d="M5 12.55a10.94 10.94 0 0 1 5.17-2.39"></path>
        <path d="M10.71 5.05A16 16 0 0 1 22.58 9"></path>
        <path d="M1.42 9a15.91 15.91 0 0 1 4.7-2.88"></path>
        <path d="M8.53 16.11a6 6 0 0 1 6.95 0"></path>
        <line x1="12" y1="20" x2="12.01" y2="20"></line>
      </svg>
    </div>
    <h1>No Connection</h1>
    <p>Urban Assist Pro cannot reach the platform servers. Any pending status updates or completion photos remain stored in your offline queue.</p>
    <button id="retry-btn" onclick="retryConnection()">Retry Connection</button>
  </div>
  <script>
    function retryConnection() {
      var btn = document.getElementById('retry-btn');
      if (btn) {
        btn.innerText = 'Connecting...';
        btn.disabled = true;
      }

      // Re-navigate out of local assets back to remote origin (or local emulator dev server)
      var targetUrl = (window.location.hostname === 'localhost' && window.location.port !== '')
        ? 'http://10.0.2.2:3001'
        : 'https://pro.urbanassist.co.uk';

      if (navigator.onLine !== false) {
        window.location.href = targetUrl;
      } else {
        setTimeout(function() {
          if (btn) {
            btn.innerText = 'Retry Connection';
            btn.disabled = false;
          }
          alert('Network is still offline. Please check your data or Wi-Fi connection.');
        }, 1200);
      }
    }

    // Auto-reconnect as soon as device regains network connectivity
    window.addEventListener('online', function() {
      var targetUrl = (window.location.hostname === 'localhost' && window.location.port !== '')
        ? 'http://10.0.2.2:3001'
        : 'https://pro.urbanassist.co.uk';
      window.location.href = targetUrl;
    });
  </script>
</body>
</html>
```

---

## 3. Phase 2: Runtime Architecture, Supabase Session Engine & Security

### 3.1 Android WebView Cookie Volatility Mechanics

In native Android WebViews, `android.webkit.CookieManager` maintains an in-memory cookie jar. While standard desktop browsers continuously stream cookies to disk, Android WebView batches disk writes asynchronously to conserve flash storage write cycles and battery life.

When an Android application is backgrounded or when the OS terminates the activity under memory pressure, uncommitted cookies held in RAM are permanently discarded. Because `@supabase/ssr` stores the user's JSON Web Token (JWT) and refresh token in chunked HTTP cookies (`sb-<project>-auth-token.0`, `sb-<project>-auth-token.1`), losing these cookies forces the Next.js server proxy (`apps/provider/proxy.ts`) to treat the provider as unauthenticated on the next launch, triggering an unwanted redirect to `/login`.

---

### 3.2 Native Cookie Synchronization in `MainActivity.java`

To ensure absolute persistence across backgrounding, task killing, and system reboots, `MainActivity.java` must hook into Android activity lifecycle events (`onPause`, `onStop`, `onDestroy`) to force synchronous serialization to disk:

```java
package uk.co.urbanassist.provider;

import android.os.Bundle;
import android.webkit.CookieManager;
import android.webkit.WebSettings;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        WebView webView = this.bridge.getWebView();
        if (webView != null) {
            // Enable resilient cookie storage
            CookieManager cookieManager = CookieManager.getInstance();
            cookieManager.setAcceptCookie(true);
            cookieManager.setAcceptThirdPartyCookies(webView, true);

            // Configure modern DOM storage and caching
            WebSettings settings = webView.getSettings();
            settings.setDomStorageEnabled(true);
            settings.setDatabaseEnabled(true);
            settings.setAllowFileAccess(false);
            settings.setAllowContentAccess(true);
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        // Force immediate, synchronous persistence of cookies to SQLite storage on disk
        CookieManager.getInstance().flush();
    }

    @Override
    protected void onStop() {
        super.onStop();
        CookieManager.getInstance().flush();
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        CookieManager.getInstance().flush();
    }
}
```

---

### 3.3 Dual-Layer Token Mirroring Engine (`@capacitor/preferences`)

In addition to native `CookieManager.flush()`, Urban Assist Pro implements a client-side **Token Mirroring Engine**. Whenever a provider logs in or tokens are refreshed, the raw session is serialized to Android `SharedPreferences` via `@capacitor/preferences`. On application cold launch, if cookies were purged by the OS, the bootstrapper re-hydrates the Supabase session before the first navigation occurs.

Create `apps/provider/lib/native/session-vault.ts`:

```typescript
import { Preferences } from '@capacitor/preferences';
import { Capacitor } from '@capacitor/core';
import type { Session } from '@supabase/supabase-js';

const SESSION_KEY = 'ua_pro_session_vault';

export async function mirrorSessionToNative(session: Session | null): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;

  try {
    if (session) {
      await Preferences.set({
        key: SESSION_KEY,
        value: JSON.stringify({
          access_token: session.access_token,
          refresh_token: session.refresh_token,
          expires_at: session.expires_at,
          user_id: session.user.id,
        }),
      });
    } else {
      await Preferences.remove({ key: SESSION_KEY });
    }
  } catch (error) {
    console.warn('[SessionVault] Failed to mirror session to native preferences:', error);
  }
}

export async function rehydrateSessionFromNative(): Promise<{ access_token: string; refresh_token: string } | null> {
  if (!Capacitor.isNativePlatform()) return null;

  try {
    const { value } = await Preferences.get({ key: SESSION_KEY });
    if (!value) return null;
    const parsed = JSON.parse(value);
    if (parsed.access_token && parsed.refresh_token) {
      return { access_token: parsed.access_token, refresh_token: parsed.refresh_token };
    }
  } catch (error) {
    console.warn('[SessionVault] Failed to rehydrate session from native preferences:', error);
  }
  return null;
}
```

Integration into `apps/provider/app/providers.tsx`:

```typescript
'use client';

import { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { Capacitor } from '@capacitor/core';
import { getSupabaseBrowser } from '@/lib/supabase/client';
import { mirrorSessionToNative, rehydrateSessionFromNative } from '@/lib/native/session-vault';

// Inside Client Providers bootstrapper
export function NativeAuthSyncProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const sb = getSupabaseBrowser();
    
    // 1. Listen for auth changes to mirror tokens into native Preferences vault
    const { data: { subscription } } = sb.auth.onAuthStateChange((event, session) => {
      mirrorSessionToNative(session);
    });

    // 2. Perform cold start re-hydration check if active session is missing
    sb.auth.getSession().then(async ({ data: { session } }) => {
      if (!session && Capacitor.isNativePlatform()) {
        const tokens = await rehydrateSessionFromNative();
        if (tokens) {
          const { error } = await sb.auth.setSession(tokens);
          // If native session is restored and user landed on /login during cold boot SSR redirect,
          // immediately navigate to the authenticated dashboard
          if (!error && (pathname === '/login' || pathname?.startsWith('/login'))) {
            router.replace('/');
          }
        }
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [router, pathname]);

  return <>{children}</>;
}
```

---

### 3.4 Network State Detection and Auto-Reconnection

Using `@capacitor/network`, the application listens for OS network interface transitions (cellular tower handoffs, Wi-Fi reconnection) and triggers immediate re-synchronization of the IndexedDB offline outbox (`apps/provider/lib/outbox.ts`).

Create `apps/provider/lib/native/network-monitor.ts`:

```typescript
import { Network } from '@capacitor/network';
import { Capacitor } from '@capacitor/core';
import { outbox } from '../outbox';

export function initializeNetworkMonitor(onReconnected?: () => void) {
  if (!Capacitor.isNativePlatform()) return;

  Network.addListener('networkStatusChange', (status) => {
    if (status.connected) {
      console.log('[NetworkMonitor] Network reconnected via:', status.connectionType);
      // Dispatch custom window event matching outbox-replayer listener
      window.dispatchEvent(new Event('online'));
      if (onReconnected) onReconnected();
    } else {
      console.log('[NetworkMonitor] Device transitioned to OFFLINE mode');
      window.dispatchEvent(new Event('offline'));
    }
  });
}
```

---

## 4. Phase 3: Native Hardware Bridges and Plugin Specifications

### 4.1 Native Bridge File Architecture

All hardware bridges are organized inside `apps/provider/lib/native/`:

```
apps/provider/lib/native/
├── camera.ts            # @capacitor/camera KYC & Proof-of-Work capture
├── geolocation.ts       # @capacitor/geolocation doorstep arrival & tracking
├── push.ts              # @capacitor/push-notifications FCM lead alerts
├── haptics.ts           # @capacitor/haptics tactile feedback
├── app-lifecycle.ts     # @capacitor/app hardware back button & state change
└── index.ts             # Unified barrel export
```

---

### 4.2 Camera Bridge Specification (`apps/provider/lib/native/camera.ts`)

#### Operational Use Cases

1. **KYC Document & Live Selfie Verification**: High-resolution, undistorted capture of UK/India driver's licences, passports, and live provider portraits in `apps/provider/components/onboarding-client.tsx`.
2. **Proof-of-Work (PoW) Photographic Evidence**: Mandatory pre-service ("before") inspection photos and post-service ("after") completion evidence in `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx`. Direct hardware sensor access is strictly enforced to prevent gallery spoofing.

#### Implementation

```typescript
import { Camera, CameraResultType, CameraSource, Photo } from '@capacitor/camera';
import { Capacitor } from '@capacitor/core';
import { compressImage } from '../compress-image';

export interface NativeCaptureOptions {
  source?: 'camera' | 'photos' | 'prompt';
  quality?: number;
  maxEdge?: number;
  allowGalleryForProofOfWork?: boolean;
}

/**
 * Convert base64 string directly to Blob in JavaScript memory.
 * Eliminates Chromium Active Mixed Content and CORS blocks under HTTPS Hosted Shell
 * (https://pro.urbanassist.co.uk) when allowMixedContent is false.
 */
function base64ToBlob(base64Data: string, mimeType: string): Blob {
  const byteCharacters = atob(base64Data);
  const byteNumbers = new Uint8Array(byteCharacters.length);
  for (let i = 0; i < byteCharacters.length; i++) {
    byteNumbers[i] = byteCharacters.charCodeAt(i);
  }
  return new Blob([byteNumbers], { type: mimeType });
}

export async function captureNativeImage(options: NativeCaptureOptions = {}): Promise<File | null> {
  const {
    source = 'camera',
    quality = 85,
    maxEdge = 1600,
    allowGalleryForProofOfWork = false,
  } = options;

  if (Capacitor.isNativePlatform()) {
    try {
      // For proof of work, strictly enforce hardware camera lens to prevent fraud
      const selectedSource = (!allowGalleryForProofOfWork && source === 'camera')
        ? CameraSource.Camera
        : source === 'photos'
          ? CameraSource.Photos
          : CameraSource.Prompt;

      const photo: Photo = await Camera.getPhoto({
        quality,
        allowEditing: false,
        resultType: CameraResultType.Base64,
        source: selectedSource,
        correctOrientation: true,
        saveToGallery: false,
      });

      if (!photo.base64String) return null;

      // Convert base64 directly to Blob in memory without network fetch
      const mimeType = `image/${photo.format || 'jpeg'}`;
      const blob = base64ToBlob(photo.base64String, mimeType);
      const rawFile = new File([blob], `capture_${Date.now()}.${photo.format || 'jpg'}`, {
        type: mimeType,
      });

      // Pass directly through existing client-side compression pipeline.
      // Use dynamic options.quality if provided, normalized to [0.1, 1.0]
      const compressionQuality = options.quality !== undefined
        ? (options.quality <= 1 ? options.quality : options.quality / 100)
        : 0.8;

      return await compressImage(rawFile, { maxEdge, quality: compressionQuality, minBytes: 400_000 });
    } catch (error: any) {
      if (error?.message?.includes('cancelled') || error?.message?.includes('canceled')) {
        return null;
      }
      throw error;
    }
  }

  // Web fallback: returns null, prompting component to use standard <input type="file">
  return null;
}
```

---

### 4.3 Geolocation Bridge Specification (`apps/provider/lib/native/geolocation.ts`)

#### Operational Use Cases

1. **Doorstep Arrival Validation**: Mathematical calculation of spherical distance between provider GPS pin and customer geocoded premises, verifying that distance is within the 100-meter geofence.
2. **Transit Route Telemetry**: High-frequency streaming to `POST /api/location`, moving the provider's vehicle pin in real time on the customer tracking map (`apps/customer/app/(app)/bookings/[id]/booking-detail.tsx`).

#### Implementation

```typescript
import { Geolocation, type Position } from '@capacitor/geolocation';
import { Capacitor } from '@capacitor/core';

export interface Coordinates {
  latitude: number;
  longitude: number;
  accuracy: number;
  timestamp: number;
}

export async function getNativeCurrentPosition(): Promise<Coordinates | null> {
  if (Capacitor.isNativePlatform()) {
    try {
      const check = await Geolocation.checkPermissions();
      if (check.location !== 'granted') {
        const requested = await Geolocation.requestPermissions();
        if (requested.location !== 'granted') return null;
      }

      const position: Position = await Geolocation.getCurrentPosition({
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 10000,
      });

      return {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy: position.coords.accuracy,
        timestamp: position.timestamp,
      };
    } catch (err) {
      console.warn('[NativeGeolocation] GPS fix failed:', err);
      return null;
    }
  }

  // Web Browser fallback
  if (typeof navigator !== 'undefined' && navigator.geolocation) {
    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 30000,
        });
      });
      return {
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        accuracy: pos.coords.accuracy,
        timestamp: pos.timestamp,
      };
    } catch {
      return null;
    }
  }

  return null;
}

/**
 * Computes great-circle distance between two GPS coordinates using the Haversine formula.
 * Returns distance in meters. Used by the provider arrival handshake to validate the 100-meter doorstep geofence.
 */
export function calculateHaversineDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000; // Earth radius in meters
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}
```

Integration into `apps/provider/lib/post-location.ts`:
Replace existing browser-only calls with `getNativeCurrentPosition()`, ensuring telemetry functions flawlessly whether running in the Android APK or standard web browser.

---

### 4.4 Push Notifications Bridge Specification (`apps/provider/lib/native/push.ts`)

#### Operational Use Cases

1. **High-Priority Incoming Lead Broadcast (`LEAD_BROADCAST`)**: Wakes the Android device from Doze mode, plays an unmistakable alert sound, and presents the incoming job offer takeover sheet (`OfferCard`).
2. **Operational Status Changes**: Customer cancellations, schedule reschedules, and dispute notifications.

#### Implementation

```typescript
import { PushNotifications, type ActionPerformed, type PushNotificationSchema } from '@capacitor/push-notifications';
import { Capacitor } from '@capacitor/core';

export async function registerNativePushNotifications(
  router: { push: (url: string) => void },
  onLeadReceived?: (offerId: string) => void
): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;

  try {
    let perm = await PushNotifications.checkPermissions();
    if (perm.receive !== 'granted') {
      perm = await PushNotifications.requestPermissions();
      if (perm.receive !== 'granted') {
        console.warn('[NativePush] Notification permission denied by provider');
        return;
      }
    }

    // 1. Attach all push listeners BEFORE invoking native FCM registration
    // This guarantees no tokens or incoming notification payloads are dropped on cold/warm starts

    // Listen for FCM Device Token registration
    await PushNotifications.addListener('registration', async (token) => {
      console.log('[NativePush] FCM Registration successful. Token:', token.value.slice(0, 15) + '...');
      try {
        await fetch('/api/fcm-token', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            token: token.value,
            device: `Android Native APK (SDK ${navigator.userAgent.slice(0, 60)})`,
          }),
        });
      } catch (err) {
        console.error('[NativePush] Failed to register token with /api/fcm-token:', err);
      }
    });

    // Listen for registration failures
    await PushNotifications.addListener('registrationError', (error) => {
      console.error('[NativePush] FCM Registration error:', error);
    });

    // Handle incoming foreground notifications
    await PushNotifications.addListener('pushNotificationReceived', (notification: PushNotificationSchema) => {
      console.log('[NativePush] Foreground push received:', notification);
      if (notification.data?.type === 'LEAD_BROADCAST' && notification.data?.offer_id) {
        if (onLeadReceived) onLeadReceived(notification.data.offer_id);
      }
    });

    // Handle notification tap action (opening app from system tray)
    await PushNotifications.addListener('pushNotificationActionPerformed', (action: ActionPerformed) => {
      const data = action.notification.data;
      if (data?.offer_id) {
        router.push(`/offers/${data.offer_id}`);
      } else if (data?.booking_id) {
        router.push(`/jobs/${data.booking_id}`);
      }
    });

    // 2. Register with Firebase Cloud Messaging
    await PushNotifications.register();
  } catch (error) {
    console.error('[NativePush] Error initializing push notifications:', error);
  }
}
```

---

### 4.5 Core System Polish Bridges

#### 1. Hardware Haptics (`apps/provider/lib/native/haptics.ts`)

```typescript
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { Capacitor } from '@capacitor/core';

export async function triggerHapticFeedback(type: 'light' | 'medium' | 'heavy' | 'success' | 'warning' | 'error') {
  if (!Capacitor.isNativePlatform()) {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate(30);
    return;
  }
  switch (type) {
    case 'light': await Haptics.impact({ style: ImpactStyle.Light }); break;
    case 'medium': await Haptics.impact({ style: ImpactStyle.Medium }); break;
    case 'heavy': await Haptics.impact({ style: ImpactStyle.Heavy }); break;
    case 'success': await Haptics.notification({ type: NotificationType.Success }); break;
    case 'warning': await Haptics.notification({ type: NotificationType.Warning }); break;
    case 'error': await Haptics.notification({ type: NotificationType.Error }); break;
  }
}
```

#### 2. Android Hardware Back Button (`apps/provider/lib/native/app-lifecycle.ts`)

```typescript
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';

export function setupHardwareBackButton(router: { back: () => void }) {
  if (!Capacitor.isNativePlatform()) return;

  App.addListener('backButton', ({ canGoBack }) => {
    // If inside a sub-route or job detail, go back in Next.js router history
    if (window.location.pathname !== '/' && window.location.pathname !== '/dashboard') {
      router.back();
    } else {
      // Exit app if on root dashboard
      App.exitApp();
    }
  });
}
```

---

## 5. Phase 4: Operational Lifecycle & Blueprints Alignment (Urban Company FSM)

Urban Company's authoritative architecture blueprints documented in `docs/reverse-engineering/checkout-and-booking/booking-lifecycle-state-machine.md` mandate a strict 6-stage forward-progressing finite state machine.

```
+----------------------------------------------------------------------------------------------------+
|                             6-STAGE PROVIDER STATE MACHINE LIFECYCLE                               |
+----------------------------------------------------------------------------------------------------+
|                                                                                                    |
|    [ 1. REQUESTED ]   ---( Provider Taps Accept )--->   [ 2. ACCEPTED ]                            |
|           |                                                    |                                   |
|     (Timeout 60s)                                     (Swipe to Start Route)                       |
|           |                                                    |                                   |
|           v                                                    v                                   |
|       [ EXPIRED ]                                       [ 3. ON_THE_WAY ]                          |
|                                                                |                                   |
|                                                    (Swipe Arrived: Geofence < 100m)                |
|                                                                |                                   |
|                                                                v                                   |
|                                                         [ 4. ARRIVED ]                             |
|                                                                |                                   |
|                                                    (Verify 4-Digit Customer OTP)                   |
|                                                                |                                   |
|                                                                v                                   |
|                                                         [ 5. IN_PROGRESS ]                         |
|                                                                |                                   |
|                                                    (Capture PoW Photos + Notes)                    |
|                                                                |                                   |
|                                                                v                                   |
|                                                         [ 6. COMPLETED ]                           |
|                                                                                                    |
+----------------------------------------------------------------------------------------------------+
```

---

### 5.1 Provider Doorstep Arrival Handshake

#### The Mathematical Geofence Check

When the provider swipes "Mark Arrived" in `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx`, the native geolocation bridge reads high-accuracy GPS coordinates (`lat_p`, `lng_p`). Distance to the customer destination (`lat_c`, `lng_c`) is computed using the Great-Circle Haversine Formula:

$$a = \sin^2\left(\frac{\Delta\phi}{2}\right) + \cos(\phi_1)\cos(\phi_2)\sin^2\left(\frac{\Delta\lambda}{2}\right)$$

$$d = 2 \cdot R \cdot \arctan2\left(\sqrt{a}, \sqrt{1-a}\right)$$

where $R = 6,371,000\text{ meters}$.

**Rule**: Arrival transition is permitted only if $d \le 100\text{ meters}$. If GPS accuracy reports $\pm 40\text{m}$ (dense urban indoor attenuation), the threshold expands dynamically up to $150\text{m}$. If the provider is completely without GPS signal inside an elevator, the client flags a manual arrival override request audited in `provider_job_events`.

---

### 5.2 Start OTP Verification Handshake (Zero-Trust Job Commencement)

Service execution cannot commence without mutual physical verification.

1. The customer application reveals a random 4-digit code generated upon booking.
2. The technician inputs this code into `job-detail-client.tsx`.
3. The request is submitted to `PATCH /api/jobs/[id]/status` with `start_code`.
4. The server runs Upstash Redis rate limiting (max 5 attempts per 15 minutes) and invokes the atomic PostgreSQL RPC `verify_booking_start_code`:

```sql
-- Executed inside Supabase PostgreSQL
select public.verify_booking_start_code(
  p_booking_id => '550e8400-e29b-41d4-a716-446655440000',
  p_provider_id => '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d',
  p_code => '4821'
);
```

The function executes `SELECT ... FOR UPDATE` row locking. If valid, it records `consumed_at = now()`, advances booking status to `in_progress`, and starts the live work execution timer.

---

### 5.3 Proof-of-Work (PoW) Protocol & Offline Outbox Queue

In accordance with Urban Company's `VisualProofOfWorkStories` specification:

- **Phase 1 (Pre-Service "Before" Photo)**: Captures pre-existing scratches, broken brackets, or diagnostic fault codes before dismantling equipment.
- **Phase 2 (Post-Service "After" Photo)**: Captures finished repair, clean work area, and functioning appliance running under load.

Photos are captured via `@capacitor/camera`, compressed to $\le 1600\text{px}$ WebP/JPEG via `compressImage()`, watermarked with GPS coordinates and UTC timestamps, and uploaded to the private Supabase Storage bucket `completion-photos`.

**Offline Durability**: If the provider completes work in an area devoid of cellular connectivity, `apps/provider/lib/outbox.ts` stores the job completion report and binary image Blob inside IndexedDB (`idb-keyval`). As soon as `@capacitor/network` detects connectivity restoration, `outbox.replay()` automatically transmits the payload to `POST /api/jobs/[id]/complete` with idempotent `client_event_id`.

---

### 5.4 Cash Collection Handshake

For bookings where payment method is cash-after-service:

1. Provider collects exact cash amount matching itemized total.
2. Provider taps "Confirm Cash Collected" in `job-detail-client.tsx`.
3. Calls `POST /api/cash-confirm` which records the payment ledger entry and generates a signed digital tax invoice accessible at `/jobs/[id]/invoice`.

---

## 6. Phase 5: Android Build, Gradle Pipeline & Release Signing

### 6.1 Toolchain Baseline and Environment Variables

The compilation pipeline requires:

- **Java Development Kit**: Eclipse Temurin or OpenJDK **JDK 17 LTS** (`java -version` returns `17.0.x`).
- **Android SDK Platform**: Android SDK API Level **34** (Android 14) or **35**.
- **Android SDK Build-Tools**: `34.0.0`.
- **Android Gradle Plugin (AGP)**: `8.2.1`.
- **Gradle Wrapper**: `8.2` or `8.5`.

Environment Variables required on build machines (including build-tools for `zipalign` and `apksigner`):

```bash
export JAVA_HOME="/usr/lib/jvm/temurin-17-jdk"
export ANDROID_HOME="/opt/android-sdk"
export ANDROID_SDK_ROOT="/opt/android-sdk"
export PATH="$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/build-tools/34.0.0:$PATH"
```

---

### 6.2 Authoritative Root `apps/provider/android/build.gradle`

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

---

### 6.3 Authoritative App Module `apps/provider/android/app/build.gradle`

```groovy
apply plugin: 'com.android.application'

// Defensive check: Apply Google Services plugin only when google-services.json is present.
// Prevents immediate Gradle build failure during initial offline scaffolding or local testing.
if (file("google-services.json").exists()) {
    apply plugin: 'com.google.gms.google-services'
}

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
            // Do not compress audio alert tones for high-priority dispatch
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
            // Satisfies Android Manifest Merger placeholder for usesCleartextTraffic
            manifestPlaceholders = [cleartextTrafficPermitted: "true"]
            applicationIdSuffix ".debug"
            debuggable true
            signingConfig signingConfigs.debug
        }
        release {
            // Cleartext traffic prohibited in production release APK
            manifestPlaceholders = [cleartextTrafficPermitted: "false"]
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

#### Placement and Configuration of `google-services.json`

For Firebase Cloud Messaging (FCM) incoming lead alerts, place the official `google-services.json` file at:
`apps/provider/android/app/google-services.json`

**Provisioning Instructions**:

1. Open the [Firebase Console](https://console.firebase.google.com/) under the project `urban-assist-pro`.
2. Navigate to **Project Settings** > **General** > **Your apps** > Add Android app with package name `uk.co.urbanassist.provider`.
3. Download `google-services.json` and save to `apps/provider/android/app/google-services.json`.

**Offline / CI Stub Configuration**:
If compiling in CI environments or local environments prior to Firebase project provisioning, create a stub at `apps/provider/android/app/google-services.json` (or rely on the defensive `if (file("google-services.json").exists())` check above):

```json
{
  "project_info": {
    "project_number": "100000000001",
    "project_id": "urban-assist-pro-dev",
    "storage_bucket": "urban-assist-pro-dev.appspot.com"
  },
  "client": [
    {
      "client_info": {
        "mobilesdk_app_id": "1:100000000001:android:abc0123456789def",
        "android_client_info": {
          "package_name": "uk.co.urbanassist.provider"
        }
      },
      "oauth_client": [],
      "api_key": [{ "current_key": "<real-key-from-firebase-console>" }],
      "services": {
        "analytics_service": { "status": 1 }
      }
    }
  ],
  "configuration_version": "1"
}
```

---

### 6.4 Authoritative `apps/provider/android/app/src/main/AndroidManifest.xml`

```xml
<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:tools="http://schemas.android.com/tools"
    package="uk.co.urbanassist.provider">

    <!-- Network Connectivity -->
    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />

    <!-- Camera & Storage for KYC & Proof of Work -->
    <uses-permission android:name="android.permission.CAMERA" />
    <uses-permission android:name="android.permission.READ_MEDIA_IMAGES" />
    <uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" />
    <uses-feature android:name="android.hardware.camera" android:required="false" />

    <!-- Geolocation for Arrival Geofencing & Telemetry -->
    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
    <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_LOCATION" />
    <uses-feature android:name="android.hardware.location.gps" android:required="false" />

    <!-- Push Notifications & Wake Locks -->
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

---

### 6.5 Asset Synchronization & Compilation Commands

#### 1. Synchronizing Native Assets

```bash
# From workspace root
pnpm --filter @urban-assist/provider cap:sync
```

#### 2. Compiling the Debug APK

```bash
cd apps/provider/android
./gradlew assembleDebug

# Compiled APK Target:
# apps/provider/android/app/build/outputs/apk/debug/app-debug.apk
```

#### 3. Production Keystore Generation and Release Signing Pipeline

```bash
# 1. Generate RSA 2048-bit production keystore (valid for 25+ years)
keytool -genkeypair -v -keystore urbanassist-provider-release.keystore \
  -alias urbanassist-provider \
  -keyalg RSA \
  -keysize 2048 \
  -validity 10000 \
  -dname "CN=Urban Assist Pro, OU=Mobile Engineering, O=Urban Assist UK, C=GB"

# 2. Compile unsigned release APK
./gradlew assembleRelease

# Target location:
# app/build/outputs/apk/release/app-release-unsigned.apk

# 3. 4-byte boundary memory alignment via zipalign
zipalign -v -p 4 \
  app/build/outputs/apk/release/app-release-unsigned.apk \
  app/build/outputs/apk/release/UrbanAssistPro-v1.0.1-aligned.apk

# 4. Cryptographic signing with APK Signature Schemes v2/v3
apksigner sign --ks urbanassist-provider-release.keystore \
  --ks-key-alias urbanassist-provider \
  --out app/build/outputs/apk/release/UrbanAssistPro-v1.0.1-release.apk \
  app/build/outputs/apk/release/UrbanAssistPro-v1.0.1-aligned.apk

# 5. Independent cryptographic verification
apksigner verify --verbose app/build/outputs/apk/release/UrbanAssistPro-v1.0.1-release.apk
```

---

## 7. Phase 6: Local Verification, Device Testing & QA Protocol

### 7.1 Android Virtual Device (AVD) Testing

1. Start an Android Virtual Device running **API 34 with Google Play Services** enabled.
2. Start the local Next.js development server:

   ```bash
   pnpm --filter @urban-assist/provider dev
   ```

3. Deploy the debug APK to the running emulator:

   ```bash
   adb install -r apps/provider/android/app/build/outputs/apk/debug/app-debug.apk
   ```

4. Launch the application:

   ```bash
   adb shell am start -n uk.co.urbanassist.provider.debug/uk.co.urbanassist.provider.MainActivity
   ```

5. Confirm that the application loads `http://10.0.2.2:3001` seamlessly.

---

### 7.2 Physical Hardware Testing via USB Debugging

```bash
# Check connected device
adb devices

# Stream real-time logcat output filtered for Capacitor and Chromium
adb logcat -s Capacitor Capacitor/Console WebKit chromium:D AndroidRuntime:E
```

---

### 7.3 Remote Chrome DevTools WebView Inspection

1. Connect the Android device via USB with USB Debugging enabled.
2. Open Google Chrome on the development workstation and navigate to:
   `chrome://inspect/#devices`
3. Under the connected device, locate `uk.co.urbanassist.provider` and click **Inspect**.
4. Verify:
   - **Elements tab**: Inspect DOM tree, Tailwind CSS styles, safe-area insets.
   - **Console tab**: Verify `window.Capacitor.isNativePlatform() === true`.
   - **Application tab**: Verify cookies under `Cookies` contain `sb-*-auth-token`, and `IndexedDB` contains `idb-keyval` outbox store.
   - **Network tab**: Verify network requests stream to `/api/*` with appropriate authentication cookies.

---

### 7.4 Comprehensive Acceptance Verification Checklist

| Test Case ID | Feature / Operational Flow | Verification Procedure | Expected Outcome | Pass/Fail |
| :--- | :--- | :--- | :--- | :--- |
| **TC-01** | Splash Screen & Cold Boot | Launch app from cold state | Dark branded splash (`#092634`) displays without white flicker; resolves into home dashboard. | `[ ]` |
| **TC-02** | Supabase Session Persistence | Log in via SMS OTP; swipe app away in Recent Apps; reboot device; re-open app | User remains fully authenticated; no redirect to `/login`; `CookieManager.flush()` succeeded. | `[ ]` |
| **TC-03** | Token Mirroring Re-hydration | Clear WebView cache via dev tools; launch app | Token vault rehydrates session via `@capacitor/preferences` before navigation. | `[ ]` |
| **TC-04** | KYC Camera Capture | Onboarding -> Document verification -> Take live selfie | Native camera launches; captured selfie compressed via `compressImage` and uploaded to bucket. | `[ ]` |
| **TC-05** | Doorstep Geofence Check | Move to within 80m of booking address; swipe "Mark Arrived" | Geofence validates successfully ($d \le 100\text{m}$); status advances to `arrived`. | `[ ]` |
| **TC-06** | Geofence Boundary Rejection | Position device 2km away from customer; attempt "Mark Arrived" | Geofence triggers error; transition blocked or flagged for audit review. | `[ ]` |
| **TC-07** | Start OTP Verification | Input customer 4-digit code into modal; submit | Database RPC `verify_booking_start_code` verifies code; active work timer starts. | `[ ]` |
| **TC-08** | Anti-Brute-Force Rate Limit | Enter 5 incorrect 4-digit codes consecutively | Code locks with `too_many_attempts` (HTTP 429); Redis blocks further attempts. | `[ ]` |
| **TC-09** | Proof-of-Work Capture | In `in_progress`, take mandatory completion photo | Camera hardware captures photo; EXIF/telemetry metadata stamped; photo uploaded. | `[ ]` |
| **TC-10** | Offline Outbox Replay | Enable Airplane Mode; complete job; reconnect network | Completion stored in IndexedDB outbox; replays automatically to `/api/jobs/[id]/complete`. | `[ ]` |
| **TC-11** | FCM High-Priority Lead Push | Broadcast lead via backend supply engine | Device wakes; plays custom sound (`job_alert.wav`); opens `OfferCard` takeover modal. | `[ ]` |
| **TC-12** | Hardware Back Button | Press Android hardware back button on sub-screen | Navigates back in Next.js history; pressing on dashboard prompts or exits cleanly. | `[ ]` |
| **TC-13** | Release Signing & Alignment | Run `apksigner verify` on production release APK | Returns `Verifies: true` across v1, v2, and v3 signature schemes; 4-byte zipalign confirmed. | `[ ]` |

---

## 8. Summary & Next Steps

This engineering plan provides an exhaustive, production-grade roadmap for packaging the Urban Assist Pro Provider application into a native Android APK using Capacitor. By adopting the Hardened Hosted Shell architecture, the platform preserves 100% of existing Next.js App Router Server Components, Tailwind CSS design tokens, and `@supabase/ssr` cookie authentication while unlocking native camera, geolocation, and push notification hardware authority.

Execution can proceed immediately into Phase 1 scaffolding, followed by plugin bridge implementation, lifecycle handshake integration, and release signing.
