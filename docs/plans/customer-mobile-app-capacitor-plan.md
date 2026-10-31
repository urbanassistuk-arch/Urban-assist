# Plan: Urban Assist Customer Mobile App (Capacitor hosted shell)

**Status:** DRAFT. Needs owner decisions (see §9) before work starts.
**Date:** 2026-11-01
**Target:** `apps/customer` (`@urban-assist/customer`)
**Sibling plan:** `docs/plans/provider-android-apk-capacitor-engineering-plan.md`. The provider APK is built and verified. This doc covers only what is different for customers, plus the lessons the provider build already taught us.

---

## 1. Decision

Use the same **hosted shell** as the provider app. Capacitor 6 loads the live Next.js origin, and native bridges are added only where the WebView falls short.

- A static export is impossible here, for the same reasons as the provider app: server components, `proxy.ts`, 40+ API routes, and server-side Stripe.
- **Phase 1 is Android only.**
- **iOS is a separate, gated phase.** Three reasons:
  - It can't be built on this Windows machine. It needs a Mac or macOS CI, and Actions billing is currently blocked.
  - Apple guideline 4.2 rejects thin website wrappers.
  - Apple Pay is disabled inside Capacitor's WKWebView (see §4).

## 2. Facts verified on 2026-11-01

| Item | Finding | Consequence |
|---|---|---|
| Origin | `https://www.urbanassist.co.uk/` returns 200. The apex returns a 307 to `www`, which drops `Authorization`. | The shell loads **`https://www.urbanassist.co.uk`**, never the apex. |
| Deploys | Prod deploys from the **fork** (separate GitHub/Vercel). | Over-the-air updates follow fork deploys. Staging Vercel is not what the APK shows. |
| Mobile homepage | `lib/device.ts` uses `/Mobi\|Android\|iPhone\|iPad\|iPod/i`. Android WebView user agents contain `Android` and `Mobile`. | The mobile tree is served automatically. Appending `UrbanAssistApp/x` (via `appendUserAgent`) is safe. |
| Push | Web push uses `public/firebase-messaging-sw.js` and `packages/integrations/src/firebase/push-client.ts`. | Android WebView has **no Push API**, so it needs a native branch (§5). |
| Service worker | `public/sw.js` is network-first for navigations, caches only `/offline` and hashed assets. | Safe in a shell; it won't pin stale pages. Keep it. |
| `tel:` links | Masked calling in `booking-detail.tsx:727,845`, `messages-client.tsx:278,414`, and chef pages. | Must open the dialer. Capacitor is believed to hand non-http schemes to an Android intent; **verify on device**. |
| `mailto:` links | Help, referrals, legal pages. | Same check as `tel:`. |
| File input | `account-client.tsx:363` (avatar). | The WebView file chooser is handled by Capacitor's `BridgeWebChromeClient`. No camera plugin needed. |
| Geolocation | **None.** Location comes from the postcode and a cookie. | No location plugin and no location permissions. |

## 3. Lessons carried over from the provider build (apply from day 1)

1. **`webDir`** must be a tiny folder (`native-shell/`) holding only `offline.html`. Using `public/` bundled 45 MB into a remote-loading APK.
2. **All native code goes behind `Capacitor.isNativePlatform()`.** Plain web behaviour must stay byte-identical. The provider build accidentally mirrored refresh tokens into localStorage on web, and ran the geofence on web.
3. **Session vault:**
   - Mirror only on native.
   - Rehydrate once per page load. Use `[router]` as the effect deps, not `pathname`.
   - `clearSessionVault()` runs explicitly on logout and on account delete.
   - Skip rehydration on `?error=` redirects.
4. **Push:**
   - Register once per page load (module-level flag).
   - Read deep-link keys inside `payload` (the shape `notification-dispatch` sends).
   - A foreground push vibrates or shows a toast. It never navigates, because it could interrupt checkout.
   - Unregister the native token on logout.
5. **Secrets:**
   - No fake `google-services.json`; the build fails loudly without the real one.
   - No password fallbacks in build scripts.
   - The keystore lives outside the repo.
   - `.gitignore` covers `*.apk`, `*.aab`, `*.idsig`, `*.keystore`, `*.jks`, `local.properties`, `google-services.json`, and `.idea/` before the first build.
6. **Sync per variant.** `cap sync` writes one shared `capacitor.config.json`, so the build script re-syncs with `CAPACITOR_ENV` before each Gradle variant. Never use `NODE_ENV` to pick the origin.
7. **Permissions:** request only what a grep proves is needed. No foreground-service permissions (Play flags them without a service).

## 4. Riskiest unknown: payments (spike first, before scaffolding)

Checkout uses the Stripe Payment Element (`book-flow.tsx:465`) plus express wallets.

| Wallet / method | In a WebView | Source |
|---|---|---|
| Link, PayPal, Klarna, Amazon Pay | **Not supported** in in-app WebViews | Stripe Express Checkout Element docs |
| Google Pay (Android WebView) | **Unknown.** Stripe docs are silent; it needs the Payment Request API in WebView. | Spike on device |
| Apple Pay (WKWebView) | **Blocked.** WebKit disables Apple Pay when script injection (`WKUserScript`) is used, and Capacitor injects its bridge that way. | WebKit Safari 13 notes |
| Card + 3DS | Expected to work. 3DS uses an iframe or redirect. The redirect `return_url` must stay inside `allowNavigation`. | Spike on device |

**Spike (½ day):** install a debug shell against staging, then try card, 3DS test card `4000 0027 6000 3184`, Google Pay, and Link.

**Fallback ladder (pick after the spike):**
- **A.** In-app: card only. Hide the wallets on native with `isNativePlatform()`, and pass `wallets: { googlePay: 'never', applePay: 'never' }` and Link off to the Payment Element. Cheapest option.
- **B.** Open only the pay step in a Custom Tab (`@capacitor/browser`), then return via an App Link to `/bookings/[id]`. The tracking page already reads the payments row and realtime rather than trusting the redirect (`book-flow.tsx:545`). Wallets work; it costs an App Link plus `assetlinks.json` on `www`.
- **C.** Native Stripe SDK via a Capacitor plugin. Full wallets, the most code. Only worth it if conversion data demands it.

Recommendation: **A for v1, B if wallet usage matters.**

## 5. Phases

### Phase 0: Prerequisites (owner)
- **Commit the provider Capacitor work first.** The shared package below moves those files.
- Decide the items in §9.

### Phase 1: Shared native package (~½ day)
- Extract `apps/provider/lib/native/{session-vault,push,app-lifecycle,haptics}.ts` and their tests into `packages/native` (`@urban-assist/native`). These are two consumers with identical bug fixes.
- Provider-only bridges (`camera`, `geolocation`) stay in the provider app.
- Gate: provider typecheck, lint and `vitest` stay green; the provider APK still builds.

### Phase 2: Customer scaffold (~½ day)
- Run `pnpm add` in `apps/customer` for these packages:
  - `@capacitor/{core,android,app,push-notifications,preferences,network,splash-screen,status-bar,keyboard,browser}@^6`
  - `@capacitor/cli` (dev)
  - Not needed: camera, geolocation, haptics, unless §4 or the design asks for them.
- Write `apps/customer/capacitor.config.ts`:
  - `appId`: §9
  - `server.url`: `https://www.urbanassist.co.uk` (prod), `http://10.0.2.2:3000` (dev)
  - `webDir: 'native-shell'`, `errorPath: 'offline.html'`
  - `allowNavigation`: `www.urbanassist.co.uk`, `*.supabase.co`, `*.stripe.com`, `hooks.stripe.com`
  - `appendUserAgent: 'UrbanAssistApp/1'`
- `native-shell/offline.html`: copy from the provider app, retarget to `www`, no `alert()`.
- `npx cap add android`. In `MainActivity.java`, add the provider's cookie flush (`onPause`/`onStop`/`onDestroy`). The manifest needs only:
  - `INTERNET`, `ACCESS_NETWORK_STATE`, `POST_NOTIFICATIONS`, `VIBRATE`
  - Deep links: an App Link for `https://www.urbanassist.co.uk` and the scheme `urbanassist://customer`.
- `scripts/build-apk.mjs`: copy from the provider with per-variant sync. No secret fallbacks.

### Phase 3: Native integrations (~1 day)
- `app/providers.tsx`: add `NativeAuthSyncProvider` from `@urban-assist/native`, native only. Guest checkout must work with an empty vault.
- Push: add a native branch next to `push-client.ts`. If native, register via `@urban-assist/native` and POST to the existing `/api/fcm-token` (check its zod schema accepts the native body). Web push is unchanged.
  - Deep links on tap: `booking_id` → `/bookings/[id]`, chef → `/bookings/chef/[id]`, message → `/messages`.
  - Server: set `android.notification.channel_id` in `notification-dispatch` so a `booking_updates` channel is used.
- Hardware back button: same logic as the provider. Exit on `/`, otherwise `router.back()`. Close open sheets/modals first if the design system exposes a hook; otherwise skip.
- Payments: apply the option chosen in §4.
- Logout (`account-client.tsx`): call `clearSessionVault()` and unregister the native push token.

### Phase 4: Build, sign, verify (~1 day)
- Run `pnpm --filter @urban-assist/customer build:apk:debug`, then install on an emulator against staging.
- Release: an upload keystore created and held by the owner, and `KEYSTORE_PASSWORD` from env. Ship an AAB for Play.
- Serve `/.well-known/assetlinks.json` from the customer app **on the fork's prod deploy**. `proxy.ts` already excludes `.well-known`.
- Acceptance (device):

| ID | Check |
|---|---|
| C-01 | Cold boot shows the branded splash, then the **mobile** homepage tree. |
| C-02 | Guest browses → books → reaches the login wall → OTP (demo number 447700900003, code 123456) → returns to the booking. |
| C-03 | Kill app + reboot → still logged in. Logout → cold boot → still logged out (vault cleared). |
| C-04 | Card payment + 3DS test card completes and lands on the tracking page. |
| C-05 | Wallet behaviour matches the §4 decision (hidden, or the Custom Tab round-trip works). |
| C-06 | `tel:` masked call opens the dialer; `mailto:` opens the mail app. |
| C-07 | Native push on a booking status change: tray tap → `/bookings/[id]`; a foreground push does not navigate. |
| C-08 | Airplane mode on cold boot → `offline.html` → reconnect auto-reloads `www`. |
| C-09 | Hardware back works on sub-pages and exits on home. |
| C-10 | Avatar upload via the file chooser works. |
| C-11 | Plain web on www (desktop + mobile browser) shows no behaviour change. |
| C-12 | `apksigner verify` passes on the release; the APK is under 10 MB. |

### Phase 5 (gated): iOS
Only if §9 says yes. Requirements:
- A Mac or macOS CI, and an Apple developer account.
- Native value beyond the website for guideline 4.2: push, Sign in with Apple if any social login is ever added, and wallet via option C.
- APNs key uploaded to Firebase.

## 6. Out of scope
- Offline booking. Customers need the network to quote and pay; `offline.html` is enough.
- Rewriting any UI. Web parity is the point.
- Play Store listing copy and screenshots.

## 7. Effort
About 3–4 days for Android (Phases 1–4), plus ½ day for the payment spike. iOS is unestimated until the gate decision.

## 8. Risks
- **Wallet conversion loss** if option A ships. Measure with PostHog once it's live.
- **Firebase project mismatch:** native FCM tokens are bound to the `google-services.json` project. If it differs from the service account used by `notification-dispatch`, sends fail with `SENDER_ID_MISMATCH`. This is still unresolved for the provider app too.
- **Prod-fork drift:** the APK shows whatever the fork has deployed. `assetlinks.json` and any native-aware code must reach the fork.

## 9. Open decisions for the owner
1. **App ID**: proposed `uk.co.urbanassist.customer`. Permanent once on Play.
2. **Upload keystore**: separate from the provider's, created and stored by you outside the repo.
3. **iOS**: yes/no, and whether a Mac or macOS CI is available.
4. **Wallets in v1**: A (card only), B (Custom Tab), or C (native SDK).
5. **Firebase project** for native push (`urban---assist`?) for both apps; supply the real `google-services.json`.
6. **Commit the provider Capacitor work** so Phase 1 can extract the shared package.
