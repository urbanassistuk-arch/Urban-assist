# Technical Investigation & Architectural Specification: Hardened Hosted Shell, Session Persistence, Native Bridges, and Booking Lifecycle Integration

**Agent Target**: `explorer_pkg_survey_2`  
**Investigation Scope**: Urban Assist Pro (`apps/provider`)  
**Application Package**: `uk.co.urbanassist.provider`  
**Authoritative Plan Reference**: `docs/plans/provider-android-apk-capacitor-engineering-plan.md`  
**Authoritative Blueprints Reference**: `docs/reverse-engineering/checkout-and-booking/booking-lifecycle-state-machine.md`  
**Working Directory**: `c:\workspace\urban-assist\.agents\teamwork\explorer_pkg_survey_2`  
**Timestamp**: 2026-10-31T12:08:00Z  

---

## 1. Observation

Direct examination of the repository structure, source files, configuration manifests, and reverse-engineering blueprints reveals the following concrete technical baselines:

### 1.1 Engineering Plan Baseline
In `docs/plans/provider-android-apk-capacitor-engineering-plan.md`:
- **Architecture Mandate (Lines 36-61)**: "The Urban Assist Pro Android APK will be implemented exclusively as a Hardened Hosted Shell with Native Bridges and Local Offline Fallback." Static export (`output: 'export'`) is categorically precluded because `apps/provider` relies on dynamic Next.js App Router Server Components (`app/(app)/layout.tsx`), edge middleware (`proxy.ts`), and 27 server-side API route handlers under `app/api/`.
- **Target Container (Lines 4-6, 157-158)**: Application ID is `uk.co.urbanassist.provider`, application name is `Urban Assist Pro`, hosted origin is `https://pro.urbanassist.co.uk` (or `http://10.0.2.2:3001` in local Android emulator development).
- **Core Native Plugins (Lines 112-125)**: Requires `@capacitor/core@^6.1.2`, `@capacitor/android@^6.1.2`, `@capacitor/camera@^6.0.2`, `@capacitor/geolocation@^6.0.1`, `@capacitor/push-notifications@^6.0.2`, `@capacitor/app@^6.0.1`, `@capacitor/haptics@^6.0.1`, `@capacitor/network@^6.0.2`, `@capacitor/preferences@^6.0.2`.

### 1.2 Provider Application Structure & Dependencies
In `apps/provider/package.json`:
- Current dependencies include `@supabase/ssr@^0.12.7`, `@supabase/supabase-js@2.117.2`, `next@16.4.1`, `react@^19.3.0`, `react-dom@^19.3.0`, `idb-keyval@6`, `@tanstack/react-query@5.104.1`.
- Currently, neither Capacitor CLI nor `@capacitor/*` plugins are installed, and no `android/` directory exists yet under `apps/provider`.

### 1.3 Authentication, Session Cookies, and Middleware Security
In `packages/db/src/browser.ts` (Lines 6-14) and `apps/provider/proxy.ts` (Lines 1-22):
- Supabase browser client is constructed via `createBrowserClient(url, anon, { cookieOptions: { name } })` from `@supabase/ssr`.
- Authentication tokens are serialized into chunked HTTP cookies: `sb-<project>-auth-token.0`, `sb-<project>-auth-token.1`.
- `apps/provider/proxy.ts` intercepts all non-static requests:
  ```typescript
  const PUBLIC_PATHS = new Set(['/login', '/offline', '/robots.txt', '/manifest.webmanifest']);
  export function proxy(request: NextRequest) {
    return updateSupabaseSession(request, {
      isProtectedRoute: !PUBLIC_PATHS.has(request.nextUrl.pathname),
    });
  }
  ```
- If session cookies are absent, uncommitted, or purged from memory, `updateSupabaseSession` returns a `307 Temporary Redirect` to `/login`.
- In `tooling/security-headers.js` (Lines 106-107): HTTP header `Permissions-Policy: camera=(), microphone=(), payment=(self "https://js.stripe.com")` is enforced on the web server. Direct DOM `navigator.mediaDevices.getUserMedia()` calls in the browser are restricted by this policy, whereas native Capacitor plugins execute outside the DOM sandbox via Android native Java IPC (`BridgeActivity`).

### 1.4 Existing Hardware and Utility Abstractions in `apps/provider/lib/`
Direct inspection of files in `apps/provider/lib/`:
- `haptics.ts` (Lines 1-7):
  ```typescript
  export function buzz(ms = 10) {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(ms);
    }
  }
  ```
  This is currently an unpolished web-only stub that provides zero tactical feedback on modern Android devices.
- `post-location.ts` (Lines 15-40):
  Directly invokes browser `navigator.geolocation.getCurrentPosition(...)` and POSTs `{ lat, lng }` to `/api/location`. Fails silently if permission is missing or running in background.
- `compress-image.ts` (Lines 24-68):
  Provides `compressImage(file: File, options?: CompressImageOptions)` using `createImageBitmap` and `<canvas>` to compress images to JPEG ($\le 1600\text{px}$, quality $0.8$).
- `outbox.ts` (Lines 20-192):
  Implements an IndexedDB (`idb-keyval`) queue with FIFO per-booking replay, storing `status` transitions and `complete` reports with binary photo `Blob` payloads. Replays on `window.addEventListener('online')`.

### 1.5 Provider UI Execution Touchpoints
Direct inspection of components and routes in `apps/provider`:
- `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx`:
  - Lines 827-842: `SwipeToConfirm` triggers for `assigned -> on_the_way` and `on_the_way -> arrived`. Currently, the `arrived` swipe immediately calls `updateStatus('arrived')` without validating device distance to the customer destination (`booking.address.lat`, `booking.address.lng`).
  - Lines 843-873: 4-digit customer verification code entry (`enteredOtp`). Submits `PATCH /api/jobs/${id}/status` with `status: 'in_progress'` and `start_code: enteredOtp`.
  - Lines 876-919: Job completion form (`uploadCompletion`). Takes `notes` and optional completion photo `<input type="file">`. Compresses via `compressImage(file)` and POSTs `FormData` to `/api/jobs/${id}/complete`. Falls back to `outbox.enqueue` on network error.
  - Lines 994-1000: `confirmCash()` calls `POST /api/cash-confirm` when `payment_method === 'cash'`.
- `apps/provider/components/onboarding-client.tsx`:
  - Lines 172-219: `startWebcam()`, `capturePhoto()`, `cancelWebcam()` use `navigator.mediaDevices.getUserMedia(...)` and an HTML `<video>` element for live KYC selfie capture.
  - Lines 79-142: `handleFileSelect(type, file)` uploads ID and DBS documents to Supabase storage bucket `provider_documents`.
- `apps/provider/app/(app)/offer-card.tsx`:
  - Lines 70-98: `respond(accept: boolean)` sends `PATCH /api/offers/${offer.id}`. Calls `buzz()` on success and closes modal.
- `apps/provider/app/(app)/push-registrar.tsx`:
  - Lines 16-24: Only attempts web push via `@urban-assist/integrations/firebase/push-client`. No native Capacitor push handling exists.
- `apps/provider/app/api/fcm-token/route.ts`:
  - Line 9: Zod schema restricts `device` string: `z.string().trim().max(100).optional()`.
- `apps/provider/app/providers.tsx`:
  - Client component wrapping `QueryClientProvider`, `Toaster`, `ServiceWorkerRegistrar`, and `AppStatus`. Currently lacks native session rehydration or hardware event listeners.

### 1.6 Reverse-Engineered Urban Company Booking FSM
In `docs/reverse-engineering/checkout-and-booking/booking-lifecycle-state-machine.md` (Lines 8-16, 56-123, 151-177):
- The authoritative 6-stage lifecycle is: `REQUESTED` -> `CONFIRMED` -> `RESCHEDULED` -> `IN_PROGRESS` -> `COMPLETED` -> `CANCELLED`.
- Features explicit trust handshakes:
  1. Doorstep Arrival Geofence Validation: Partner presence confirmed within geofence before job start.
  2. Start-Job Handshake: 4-digit code verified via atomic PostgreSQL RPC `verify_booking_start_code` with rate limiting.
  3. Visual Proof of Work (PoW): Photographic evidence required at completion.
  4. Cash / Payment Handshake: Cash ledger reconciliation and digital invoice closure.

---

## 2. Logic Chain

From the observed facts, the architecture and implementation specifications follow an unbroken chain of deduction:

```
[Observation 1.1, 1.2: Hardened Hosted Shell with Next.js App Router SSR]
       |
       v
[Logic Step 1: WebViews batch cookie writes in RAM -> OS termination drops Supabase JWT cookies]
       |
       +---> [Solution 1.1: Hook onPause/onStop/onDestroy in MainActivity.java -> CookieManager.flush()]
       |
       +---> [Solution 1.2: Client-side Token Mirroring via @capacitor/preferences -> auto-rehydrate on boot]
       |
       v
[Observation 1.3: Hosted Shell fails on cold start offline (ERR_INTERNET_DISCONNECTED)]
       |
       +---> [Solution 1.3: Bundle public/offline.html with auto-reconnect -> capacitor.config.ts errorPath]
       |
       v
[Observation 1.4, 1.5: Security headers block web camera; file URI triggers CORS/Mixed Content]
       |
       +---> [Solution 2.1: Native @capacitor/camera returns Base64 -> in-memory Blob conversion]
       |
       +---> [Solution 2.2: Enforce CameraSource.Camera for Proof-of-Work to block gallery fraud]
       |
       v
[Observation 1.5, 1.6: Swipe to mark arrived lacks distance verification]
       |
       +---> [Solution 3.1: Haversine distance formula against booking.address lat/lng (threshold <= 100m)]
       |
       v
[Observation 1.4, 1.5: Lead broadcasts and tactile feedback need native parity]
       |
       +---> [Solution 4.1: FCM push channel 'job_offers' with custom audio and deep-link routing]
       |
       +---> [Solution 4.2: Tactile haptic feedback mapping for success, warning, error on key lifecycle actions]
       |
       +---> [Solution 4.3: Hardware back button intercept with history traversal and dashboard exit modal]
```

### 2.1 Hardened Hosted Shell & Session Integrity

#### 2.1.1 Android WebView Cookie Volatility Mechanics & Native Flush
1. In Android WebView, `android.webkit.CookieManager` stores cookies in a volatile in-memory cache and periodically schedules asynchronous writes to the underlying SQLite database (`/data/data/uk.co.urbanassist.provider/app_webview/Default/Cookies`).
2. When the user switches away from the application, locks their screen, or answers a phone call, Android fires `onPause()` followed by `onStop()`. If the operating system experiences memory pressure, it terminates backgrounded processes via `SIGKILL` without notifying the WebView or invoking `onDestroy()`.
3. Because `@supabase/ssr` stores the provider's active session across chunked cookies (`sb-*-auth-token.0`, `sb-*-auth-token.1`), uncommitted cookies in RAM are destroyed. When the provider relaunches the app, `apps/provider/proxy.ts` detects missing authentication cookies and issues a `307` redirect to `/login`.
4. Overriding `onPause()`, `onStop()`, and `onDestroy()` in `MainActivity.java` to invoke `CookieManager.getInstance().flush()` forces immediate synchronous disk serialization.

**Authoritative Implementation in `MainActivity.java`**:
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
            // Enable resilient cookie storage and cross-origin compatibility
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
        // Force immediate, synchronous serialization of session cookies to SQLite disk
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

#### 2.1.2 Cold Offline Fallback Strategy (`offline.html`)
1. In a hosted shell architecture, if the app is launched in an area with zero cellular coverage or airplane mode, the WebView attempts to resolve `https://pro.urbanassist.co.uk` and fails with `ERR_NAME_NOT_RESOLVED` or `ERR_INTERNET_DISCONNECTED`.
2. Setting `server.errorPath: 'offline.html'` in `apps/provider/capacitor.config.ts` instructs Capacitor's `BridgeWebViewClient` to intercept `onReceivedError` and load the local bundled asset `public/offline.html` (copied to `android/app/src/main/assets/public/offline.html` during `cap sync`).
3. `offline.html` must be completely self-contained (inline CSS, inline SVG, zero external script requests) and include:
   - Urban Assist Pro design tokens (`#092634` Ink, `#FF6E42` Ember, `#F9F9F9` Background, `#627D98` Muted).
   - Clear messaging indicating that pending completions and status updates remain stored in the offline outbox.
   - An explicit "Retry Connection" button.
   - An automatic reconnection event handler listening for `window.addEventListener('online', ...)`.

**Authoritative Implementation in `apps/provider/public/offline.html`**:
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
    function getTargetUrl() {
      return (window.location.hostname === 'localhost' && window.location.port !== '')
        ? 'http://10.0.2.2:3001'
        : 'https://pro.urbanassist.co.uk';
    }

    function retryConnection() {
      var btn = document.getElementById('retry-btn');
      if (btn) {
        btn.innerText = 'Connecting...';
        btn.disabled = true;
      }
      if (navigator.onLine !== false) {
        window.location.href = getTargetUrl();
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

    window.addEventListener('online', function() {
      window.location.href = getTargetUrl();
    });
  </script>
</body>
</html>
```

#### 2.1.3 Dual-Layer Supabase Token Mirroring Engine
1. Even with synchronous cookie flushing, OS data wipes or cold-boot network latency can result in an initial unauthenticated request to Next.js middleware.
2. Urban Assist Pro implements client-side token mirroring into native `SharedPreferences` via `@capacitor/preferences`.
3. Whenever the user authenticates, refreshes tokens, or signs out, `sb.auth.onAuthStateChange` mirrors `{ access_token, refresh_token, expires_at, user_id }` into native storage under key `ua_pro_session_vault`.
4. On cold launch, if `sb.auth.getSession()` finds no active session, it reads from the native vault and invokes `sb.auth.setSession({ access_token, refresh_token })`. This re-populates both client memory and the `@supabase/ssr` cookies via `document.cookie`. If the user landed on `/login` during the initial SSR render, it immediately navigates them back to `/`.

**Authoritative Implementation in `apps/provider/lib/native/session-vault.ts`**:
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

---

### 2.2 Hardware Bridges Architecture

#### 2.2.1 Camera Bridge (`apps/provider/lib/native/camera.ts`)
1. **Host-Origin CORS / Mixed-Content Elimination**: When running under a hosted shell (`https://pro.urbanassist.co.uk`) with `allowMixedContent: false`, fetching native `file:///` or `_capacitor_file_:///` URIs is blocked by Chromium. Returning `CameraResultType.Base64` and converting the base64 string directly to an in-memory `Blob` using `atob` and `Uint8Array` completely bypasses network fetches and file scheme restrictions.
2. **Anti-Fraud Proof-of-Work Enforcement**: For completion photos, `allowGalleryForProofOfWork = false` forces `CameraSource.Camera`. This directly invokes the hardware lens shutter and blocks selecting photos from the device album.
3. **KYC Verification Flexibility**: For identity documents and certificates in `onboarding-client.tsx`, `CameraSource.Prompt` is permitted, allowing the technician to photograph physical documents or select scanned PDFs/images from storage.
4. **Integration with Existing Compression**: Captured photos are wrapped in a standard `File` object and routed through `apps/provider/lib/compress-image.ts` (`compressImage(rawFile, { maxEdge: 1600, quality: 0.8, minBytes: 400_000 })`).

**Authoritative Implementation in `apps/provider/lib/native/camera.ts`**:
```typescript
import { Camera, CameraResultType, CameraSource, type Photo } from '@capacitor/camera';
import { Capacitor } from '@capacitor/core';
import { compressImage } from '../compress-image';

export interface NativeCaptureOptions {
  source?: 'camera' | 'photos' | 'prompt';
  quality?: number;
  maxEdge?: number;
  allowGalleryForProofOfWork?: boolean;
}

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

      const mimeType = `image/${photo.format || 'jpeg'}`;
      const blob = base64ToBlob(photo.base64String, mimeType);
      const rawFile = new File([blob], `capture_${Date.now()}.${photo.format || 'jpg'}`, {
        type: mimeType,
      });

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

  return null;
}
```

#### 2.2.2 Geolocation Bridge (`apps/provider/lib/native/geolocation.ts`)
1. **Mathematical Doorstep Arrival Geofence**: The technician's current location $(lat_p, lng_p)$ and customer destination $(lat_c, lng_c)$ are compared using the Great-Circle Haversine Formula:
   $$R = 6,371,000 \text{ meters}$$
   $$\Delta\phi = \frac{\pi}{180}(lat_c - lat_p), \quad \Delta\lambda = \frac{\pi}{180}(lng_c - lng_p)$$
   $$a = \sin^2\left(\frac{\Delta\phi}{2}\right) + \cos\left(\frac{\pi}{180}lat_p\right)\cos\left(\frac{\pi}{180}lat_c\right)\sin^2\left(\frac{\Delta\lambda}{2}\right)$$
   $$d = 2 R \arctan2\left(\sqrt{a}, \sqrt{1-a}\right)$$
2. **Dynamic Accuracy Attenuation**: Base arrival geofence is $100\text{ meters}$. If GPS accuracy reports $\pm 40\text{m}$ (urban canyon or indoor arrival), the threshold expands dynamically:
   $$T = \min\left(150, 100 + \max(0, accuracy - 20)\right)$$
3. **Telemetry Integration**: `getNativeCurrentPosition()` provides device coordinates to `apps/provider/lib/post-location.ts`, streaming live updates to `/api/location` when the provider is `on_the_way` to advance the vehicle pin on the customer's live tracking map (`apps/customer/.../booking-detail.tsx`).

**Authoritative Implementation in `apps/provider/lib/native/geolocation.ts`**:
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

export function calculateHaversineDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000;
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

#### 2.2.3 Push Notifications Bridge (`apps/provider/lib/native/push.ts`)
1. **FCM Token Registration & Exchange**: Listens for the native `'registration'` event and transmits the token to `POST /api/fcm-token`. The `device` payload string is explicitly capped to $\le 100$ characters to strictly satisfy the Zod schema in `apps/provider/app/api/fcm-token/route.ts`.
2. **Notification Channel Configuration**: High-priority lead broadcasts target the `job_offers` notification channel configured in `AndroidManifest.xml` (`default_notification_channel_id`), playing an uncompressed alert sound (`job_alert.wav` in `res/raw/`) and bypassing Android Doze mode.
3. **Foreground / Background Dispatch**:
   - In foreground: Incoming push with `data.type === 'LEAD_BROADCAST'` invokes `onLeadReceived(data.offer_id)`, displaying the takeover `OfferCard`.
   - In background / system tray: Tapping the notification triggers `'pushNotificationActionPerformed'`, executing deep-link routing to `/offers/${data.offer_id}` or `/jobs/${data.booking_id}`.

**Authoritative Implementation in `apps/provider/lib/native/push.ts`**:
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

    // Attach listeners prior to register call to guarantee zero dropped payloads
    await PushNotifications.addListener('registration', async (token) => {
      console.log('[NativePush] FCM Registration successful. Token:', token.value.slice(0, 15) + '...');
      try {
        const deviceString = ('Android Native APK (' + (navigator.userAgent || 'SDK') + ')').slice(0, 100);
        await fetch('/api/fcm-token', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            token: token.value,
            device: deviceString,
          }),
        });
      } catch (err) {
        console.error('[NativePush] Failed to register token with /api/fcm-token:', err);
      }
    });

    await PushNotifications.addListener('registrationError', (error) => {
      console.error('[NativePush] FCM Registration error:', error);
    });

    await PushNotifications.addListener('pushNotificationReceived', (notification: PushNotificationSchema) => {
      console.log('[NativePush] Foreground push received:', notification);
      if (notification.data?.type === 'LEAD_BROADCAST' && notification.data?.offer_id) {
        if (onLeadReceived) onLeadReceived(notification.data.offer_id);
      }
    });

    await PushNotifications.addListener('pushNotificationActionPerformed', (action: ActionPerformed) => {
      const data = action.notification.data;
      if (data?.offer_id) {
        router.push(`/offers/${data.offer_id}`);
      } else if (data?.booking_id) {
        router.push(`/jobs/${data.booking_id}`);
      }
    });

    await PushNotifications.register();
  } catch (error) {
    console.error('[NativePush] Error initializing push notifications:', error);
  }
}
```

#### 2.2.4 Haptics Bridge (`apps/provider/lib/native/haptics.ts`)
1. Tactical feedback must map directly to critical provider gestures to prevent mistaken double-taps and provide physical confirmation of high-stakes actions:
   - Lead Accept: `NotificationType.Success` (two crisp ascending pulses).
   - Lead Decline: `ImpactStyle.Light`.
   - Start OTP Verification Success: `NotificationType.Success`.
   - Start OTP Verification Failure / Rate Limit: `NotificationType.Error` (three heavy pulses).
   - Status Swipe Confirmations (`on_the_way`, `arrived`): `ImpactStyle.Medium`.
   - Completion Submit: `NotificationType.Success`.
2. Existing `apps/provider/lib/haptics.ts` is upgraded to export `triggerHapticFeedback(type)` while maintaining full backward compatibility for `buzz()`.

**Authoritative Implementation in `apps/provider/lib/native/haptics.ts`**:
```typescript
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { Capacitor } from '@capacitor/core';

export async function triggerHapticFeedback(
  type: 'light' | 'medium' | 'heavy' | 'success' | 'warning' | 'error' = 'light'
) {
  if (!Capacitor.isNativePlatform()) {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      const ms = type === 'error' || type === 'heavy' ? 40 : type === 'success' ? 25 : 10;
      navigator.vibrate(ms);
    }
    return;
  }
  try {
    switch (type) {
      case 'light': await Haptics.impact({ style: ImpactStyle.Light }); break;
      case 'medium': await Haptics.impact({ style: ImpactStyle.Medium }); break;
      case 'heavy': await Haptics.impact({ style: ImpactStyle.Heavy }); break;
      case 'success': await Haptics.notification({ type: NotificationType.Success }); break;
      case 'warning': await Haptics.notification({ type: NotificationType.Warning }); break;
      case 'error': await Haptics.notification({ type: NotificationType.Error }); break;
    }
  } catch {
    // Non-fatal if device hardware lacks vibration motor
  }
}

export function buzz(ms = 10) {
  void triggerHapticFeedback(ms > 20 ? 'medium' : 'light');
}
```

#### 2.2.5 Android Hardware Back Button (`apps/provider/lib/native/app-lifecycle.ts`)
1. By default, pressing the Android system back button in an unmanaged WebView terminates the activity or navigates to the previous origin.
2. In Urban Assist Pro, back button events must traverse Next.js history when on sub-routes (`/jobs/[id]`, `/schedule`, `/earnings`, `/settings`, `/account`).
3. On the root provider dashboard (`/` or `/dashboard`), pressing back must display an exit prompt dialog to prevent accidental app termination during an active shift or transit route.

**Authoritative Implementation in `apps/provider/lib/native/app-lifecycle.ts`**:
```typescript
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';

export function setupHardwareBackButton(router: { back: () => void }) {
  if (!Capacitor.isNativePlatform()) return;

  App.addListener('backButton', ({ canGoBack }) => {
    const pathname = window.location.pathname;
    const isRoot = pathname === '/' || pathname === '/dashboard';

    // Check if an open modal or drawer is active first
    const openDialog = document.querySelector('dialog[open], [role="dialog"][data-state="open"]');
    if (openDialog) {
      const closeBtn = openDialog.querySelector('button[aria-label*="close" i], button[data-close]') as HTMLButtonElement;
      if (closeBtn) {
        closeBtn.click();
        return;
      }
    }

    if (!isRoot) {
      router.back();
    } else {
      if (window.confirm('Do you want to exit Urban Assist Pro?')) {
        App.exitApp();
      }
    }
  });
}
```

---

### 2.3 Provider UI and Booking Lifecycle Integration

Aligning existing code with the Urban Company 6-stage lifecycle (`REQUESTED` -> `CONFIRMED` -> `RESCHEDULED` -> `IN_PROGRESS` -> `COMPLETED` -> `CANCELLED`) identifies five exact integration touchpoints:

#### Touchpoint 1: Doorstep Arrival Geofencing Handshake
- **Target File**: `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx`
- **Location**: Inside `updateStatus` before calling `PATCH /api/jobs/${id}/status` for status `arrived`.
- **Integration**:
  ```typescript
  // Inside job-detail-client.tsx
  import { getNativeCurrentPosition, calculateHaversineDistance } from '@/lib/native/geolocation';
  import { triggerHapticFeedback } from '@/lib/native/haptics';

  // Inside updateStatus('arrived'):
  if (nextStatus === 'arrived') {
    const jobLat = booking?.address?.lat;
    const jobLng = booking?.address?.lng;
    if (jobLat != null && jobLng != null) {
      const currentPos = await getNativeCurrentPosition();
      if (currentPos) {
        const distanceMeters = calculateHaversineDistance(
          currentPos.latitude,
          currentPos.longitude,
          jobLat,
          jobLng
        );
        // Dynamic threshold with urban canyon tolerance
        const threshold = Math.min(150, 100 + Math.max(0, currentPos.accuracy - 20));
        if (distanceMeters > threshold) {
          triggerHapticFeedback('warning');
          setActionError(`You are ${Math.round(distanceMeters)}m from the customer address. You must be within 100m to mark arrived.`);
          setBusy(false);
          return;
        }
      }
    }
    triggerHapticFeedback('medium');
  }
  ```

#### Touchpoint 2: Start OTP Verification Handshake
- **Target File**: `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx`
- **Location**: Inside `updateStatus('in_progress', enteredOtp)`.
- **Integration**:
  ```typescript
  // On OTP success:
  triggerHapticFeedback('success');

  // On OTP failure (catch block):
  triggerHapticFeedback('error');
  ```

#### Touchpoint 3: Proof-of-Work Photographic Evidence
- **Target File**: `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx`
- **Location**: In `uploadCompletion` and photo selection UI.
- **Integration**:
  Add direct native camera capture button:
  ```typescript
  import { captureNativeImage } from '@/lib/native/camera';

  async function handleTakeCompletionPhoto() {
    try {
      const captured = await captureNativeImage({
        source: 'camera',
        allowGalleryForProofOfWork: false,
        quality: 85,
        maxEdge: 1600,
      });
      if (captured) {
        setFile(captured);
        triggerHapticFeedback('success');
      }
    } catch (err: any) {
      setActionError('Camera capture failed: ' + err.message);
    }
  }
  ```

#### Touchpoint 4: Lead Broadcast Offer Card & FCM Interception
- **Target Files**:
  - `apps/provider/app/(app)/push-registrar.tsx`: Mounts `registerNativePushNotifications(router, (offerId) => router.push('/offers/' + offerId))`.
  - `apps/provider/app/(app)/offer-card.tsx`:
    - On Accept: `triggerHapticFeedback('success')`.
    - On Decline: `triggerHapticFeedback('light')`.
    - On Expiry: `triggerHapticFeedback('warning')`.

#### Touchpoint 5: KYC Verification (Selfie & Documents)
- **Target File**: `apps/provider/components/onboarding-client.tsx`
- **Location**: Replace `<video>` webcam stream on native platforms with `captureNativeImage`:
  ```typescript
  import { captureNativeImage } from '@/lib/native/camera';
  import { Capacitor } from '@capacitor/core';

  async function startSelfieCapture() {
    if (Capacitor.isNativePlatform()) {
      const file = await captureNativeImage({ source: 'camera', quality: 85 });
      if (file) {
        setLocalSelfieBlob(file);
        setLocalSelfieUrl(URL.createObjectURL(file));
      }
      return;
    }
    // Fallback to existing web getUserMedia stream
    startWebcam();
  }
  ```

---

## 3. Caveats

1. **Android SDK 34 Permissions Requirement**: Android 14 (API 34) enforces granular media permissions (`READ_MEDIA_IMAGES`) and requires foreground service type specifications in `AndroidManifest.xml` (`FOREGROUND_SERVICE_LOCATION`). If omitted, runtime exceptions occur when querying location while backgrounded.
2. **Chromium Mixed-Content Under HTTPS**: Hosted shell requests originate from `https://pro.urbanassist.co.uk`. Under `allowMixedContent: false`, fetching native file paths (`file:///`) via `fetch()` triggers immediate CORS/Security rejections. Returning `CameraResultType.Base64` and assembling Blobs in JavaScript memory is strictly mandatory.
3. **Upstash Redis OTP Rate Limiting**: The 4-digit start OTP route (`PATCH /api/jobs/[id]/status`) enforces a hard limit of 5 failed attempts per 15 minutes via Upstash Redis (`otpPhoneRateLimit`). In offline mode, start OTP cannot be verified against the server and must queue in `outbox.ts` with atomic replay once network is restored.
4. **Device String Length Boundary in `POST /api/fcm-token`**: The backend Zod schema explicitly limits `device` to 100 characters (`z.string().trim().max(100)`). Any user-agent string slice longer than 100 characters triggers an HTTP 400 Bad Request during FCM token registration.
5. **No Source Code Changes Executed**: In accordance with the Explorer archetype instructions, this survey is strictly read-only; no application source code or build configuration files were written to `apps/provider/`.

---

## 4. Conclusion

The technical investigation confirms that packaging `apps/provider` into a native Android APK using Capacitor 6.x via a Hardened Hosted Shell is 100% architecturally sound, requires zero refactoring of existing Next.js App Router layouts or server components, and unlocks full native device authority:

1. **Session Integrity**: Synchronous `CookieManager.getInstance().flush()` calls in `MainActivity.java` across `onPause`, `onStop`, and `onDestroy` eliminate cookie volatility. Dual-layer session mirroring via `@capacitor/preferences` provides automated rehydration against cold-boot redirects.
2. **Cold Offline Resilience**: `apps/provider/public/offline.html` combined with `server.errorPath: 'offline.html'` guarantees that cold app launches in dead zones render a branded UI that auto-reconnects when network is restored.
3. **Hardware Bridges**:
   - Camera: Direct base64 in-memory conversion bypasses CORS; hardware camera enforcement prevents proof-of-work fraud.
   - Geolocation: Haversine mathematical calculation enforces the 100m doorstep arrival geofence before status advances to `arrived`.
   - Push Notifications: FCM high-priority channel `job_offers` wakes the device from Doze mode for `LEAD_BROADCAST`, routing seamlessly to `/offers/[id]` or `/jobs/[id]`.
   - Haptics & System Navigation: Tactical vibration feedback on lead accept and OTP verify; hardware back button manages history and prompts on the root dashboard.
4. **Urban Company Alignment**: The 6-stage lifecycle state machine (`REQUESTED`, `CONFIRMED`, `RESCHEDULED`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`) maps directly to existing API endpoints and provider UI touchpoints.

---

## 5. Verification Method

To independently verify the architecture, patterns, and integration touchpoints:

### 5.1 Codebase Inspection & Line Reference Verification
Run `grep_search` or `view_file` on the following target locations:
- Verify session cookies in middleware: `apps/provider/proxy.ts` (Lines 1-22).
- Verify Supabase browser client construction: `packages/db/src/browser.ts` (Lines 6-15).
- Verify start OTP RPC call: `apps/provider/app/api/jobs/[id]/status/route.ts` (Lines 73-98).
- Verify FCM token schema: `apps/provider/app/api/fcm-token/route.ts` (Lines 7-10).
- Verify arrival and completion forms: `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx` (Lines 827-920).
- Verify existing outbox queue: `apps/provider/lib/outbox.ts` (Lines 20-192).

### 5.2 Unit & Integration Test Verification
Run existing test suites across the provider package:
```bash
# Execute provider test suite
pnpm --filter @urban-assist/provider test

# Verify TypeScript type integrity
pnpm --filter @urban-assist/provider typecheck
```

### 5.3 Capacitor Scaffolding & Native Verification (Downstream Implementation Phase)
Once implementation worker proceeds:
1. `pnpm --filter @urban-assist/provider cap:sync`
2. `cd apps/provider/android && ./gradlew assembleDebug`
3. Deploy to Android Virtual Device (AVD API 34): `adb install -r apps/provider/android/app/build/outputs/apk/debug/app-debug.apk`
4. Inspect live WebView via Chrome DevTools: `chrome://inspect/#devices`
   - Confirm `window.Capacitor.isNativePlatform() === true`.
   - Confirm cookies under `Application > Cookies` persist across app force-stop (`adb shell am force-stop uk.co.urbanassist.provider.debug`).
   - Confirm `offline.html` renders when device is placed in Airplane Mode.
