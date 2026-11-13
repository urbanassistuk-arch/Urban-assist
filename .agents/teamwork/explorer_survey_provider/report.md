# Comprehensive Codebase Survey & Architecture Report: `apps/provider` (Urban Assist Pro)

**Date**: 2026-10-31  
**Investigator**: `explorer_survey_provider`  
**Target Application**: `apps/provider` (`@urban-assist/provider`)  
**Mission**: Deeply inspect and map the provider codebase in the monorepo to inform the Capacitor Android APK (Urban Assist Pro) engineering plan, preserving 100% of UI, styling, authentication, and business logic.

---

## 1. Executive Summary

`apps/provider` is a production-grade **Next.js 16 (App Router)** web application engineered for service professionals (technicians/providers) on the Urban Assist platform. It is part of a pnpm monorepo containing shared packages (`@urban-assist/db`, `@urban-assist/domain`, `@urban-assist/integrations`, `@urban-assist/lib`, `@urban-assist/types`, `@urban-assist/ui`, `@urban-assist/utils`).

Key architectural attributes:
- **Framework & Runtime**: Next.js `16.4.1`, React `19.3.0`, React DOM `19.3.0`, TypeScript `5.4.5`. Turbopack is the default build tool.
- **Styling & Design System**: Tailwind CSS v4 (`^4.3.3`) using `@tailwindcss/postcss` and a shared design token preset (`packages/ui/tailwind-preset.cjs`). Color system based on CSS variables (Ember `#FF6E42`, Ink `#092634`, Sage `#6B8F6B`, Hairline `#E4E9EC`). Mobile-first touch targets (`min-h-[48px]`, `min-w-[48px]`), viewport cover, and safe-area insets (`env(safe-area-inset-bottom)`).
- **Authentication & Persistence**: Hybrid `@supabase/ssr` (`^0.12.7`) with `@supabase/supabase-js` (`2.117.2`). Sessions are stored in HTTP cookies (`sameSite: 'lax'`) readable by both Server Components (`next/headers` via `getSupabaseServer`) and Client Components (`getSupabaseBrowser`). Authentication flow is passwordless SMS OTP supporting UK (`+44`) and India (`+91`).
- **Data & Realtime**: Parallel SSR data loaders (`Promise.all`), Supabase Postgres Changes realtime channels (`bookings`, `notifications`, `messages`, `payments`), and Firebase Realtime Database custom token streams for high-frequency tracking and chat.
- **Offline Resilience**: Custom FIFO offline outbox (`apps/provider/lib/outbox.ts`) backed by IndexedDB (`idb-keyval`). Queues status updates and photo blobs when network is unavailable, replaying automatically on reconnection with idempotent `client_event_id`.
- **Runtime Strategy for Capacitor**: The app relies heavily on Server Components, dynamic SSR (`force-dynamic`), `next/headers` cookies, and 20+ Route Handlers (`app/api/*`). A **Hosted Shell** (`server.url` in `capacitor.config.ts`) preserves 100% of the codebase, whereas static export (`output: 'export'`) would break server components, cookies, and route handlers.

---

## 2. Directory Structure & Monorepo Topology

### 2.1 File Tree Overview
```
apps/provider/
├── app/
│   ├── (app)/                          # Protected provider shell route group
│   │   ├── account/                    # Account menu, profile edit, GDPR export/delete, support
│   │   ├── components-showcase/        # Development UI showcase
│   │   ├── documents/                  # Provider credentials & document management
│   │   ├── earnings/                   # Earnings dashboard, payout requests, Stripe Connect
│   │   ├── help/                       # Help, support FAQ & contact
│   │   ├── jobs/                       # Job management
│   │   │   ├── [id]/                   # Job detail screen (FSM, OTP, PoW, map routing, chat)
│   │   │   │   └── invoice/            # Post-service job statement / invoice view
│   │   │   ├── jobs-list.tsx           # Job history & tabbed filters
│   │   │   └── page.tsx                # Jobs server loader
│   │   ├── notifications/              # Realtime notifications center
│   │   ├── offers/                     # Lead offers archive & live offers
│   │   │   └── [id]/                   # Individual offer detail
│   │   ├── performance/                # Acceptance rate, rating metrics, training gating
│   │   ├── profile/                    # Public profile preview (customer-facing reflection)
│   │   ├── schedule/                   # Weekly working hours, time-off planner
│   │   ├── services/                   # Service catalog & pricing management
│   │   ├── settings/                   # Permissions (location/push), radius, legal
│   │   │   └── service-areas/          # Postcode coverage & dispatch territory
│   │   ├── training/                   # Mandatory & optional compliance training modules
│   │   │   └── [itemId]/               # Training content & interactive quiz
│   │   ├── dashboard.tsx               # Provider home screen client component
│   │   ├── layout.tsx                  # Protected AppShell layout with auth & onboarding gates
│   │   ├── notification-bell.tsx       # Live unread counter in header
│   │   ├── offer-card.tsx              # Modal/sheet takeover for incoming job offers
│   │   ├── page.tsx                    # Home dashboard server loader (force-dynamic)
│   │   └── push-registrar.tsx          # Web push FCM re-registration component
│   ├── api/                            # 20+ Server Route Handlers
│   │   ├── account/ (delete, export)
│   │   ├── auth/ (start, wrong-app)
│   │   ├── cash-confirm/
│   │   ├── csp-report/
│   │   ├── earnings/ (balance)
│   │   ├── fcm-token/
│   │   ├── firebase/ (token)
│   │   ├── jobs/ ([id]/complete, [id]/status)
│   │   ├── kyc/ (verify)
│   │   ├── location/
│   │   ├── messages/
│   │   ├── monitoring/
│   │   ├── offers/ ([id], [id]/expire)
│   │   ├── online/
│   │   ├── platform-status/
│   │   ├── register/
│   │   ├── reviews/
│   │   ├── stripe/ (connect/dashboard, connect/onboard, payout)
│   │   ├── support/
│   │   └── training/ ([itemId]/complete)
│   ├── fonts/                          # Local WOFF2 fonts (Outfit, JetBrains Mono)
│   ├── login/                          # SMS OTP login screen
│   ├── offline/                        # PWA / SW offline fallback screen
│   ├── onboarding/                     # KYC document verification & services setup flow
│   ├── register/                       # 3-step provider onboarding wizard
│   ├── globals.css                     # Tailwind v4 import & preset binding
│   ├── layout.tsx                      # Root HTML layout, font variables, Viewport config
│   ├── providers.tsx                   # TanStack Query, Toaster, AppStatus, ServiceWorker
│   └── robots.ts                       # Crawler disallow rules
├── components/
│   ├── crisis-card.tsx                 # Safety escalation emergency card
│   ├── directions-link.tsx             # Turn-by-turn navigation deep-link (Google/Apple)
│   ├── empty-illustrations.tsx         # SVG empty states for schedule, offers, jobs
│   ├── offline-banner.tsx              # Connectivity & queued outbox badge
│   ├── onboarding-client.tsx           # KYC file uploader, selfie webcam capture
│   ├── outbox-replayer.tsx             # Background sync listener for offline outbox
│   ├── services-editor.tsx             # Cascading category -> subcategory -> SKU selector
│   └── weekly-earnings-chart.tsx       # Lightweight DOM-based bar chart
├── lib/
│   ├── auth-login.ts                   # Auth validation helpers
│   ├── compress-image.ts               # In-browser HTML5 canvas image downsampler
│   ├── haptics.ts                      # Progressive vibration bridge (navigator.vibrate)
│   ├── maps-link.ts                    # Driving directions URL generator
│   ├── next-job.ts                     # Chronological job ordering algorithm
│   ├── outbox.ts                       # IndexedDB outbox queue & FIFO replay engine
│   ├── post-location.ts                # Geolocation client pusher to /api/location
│   ├── provider-data.ts                # Server-side data query loaders & aggregators
│   └── weekly-earnings.ts              # Rolling 7-day earnings calculator
├── public/
│   ├── firebase-messaging-sw.js        # Background FCM push service worker
│   ├── sw.js                           # App shell offline caching service worker
│   ├── manifest.webmanifest            # PWA manifest
│   └── icon-192.png, icon-512.png      # Application icons
├── instrumentation.ts                  # Node/Edge runtime telemetry registration
├── instrumentation-client.ts           # Browser Sentry init (Next 16 Turbopack compatible)
├── next.config.js                      # Next.js configuration
├── package.json                        # NPM package manifest
├── postcss.config.js                   # PostCSS with @tailwindcss/postcss
├── proxy.ts                            # Next.js edge request proxy & auth guard
└── tsconfig.json                       # TypeScript compiler options
```

### 2.2 Monorepo Package Dependencies
From `apps/provider/package.json`:
- `@urban-assist/db`: Supabase client builders (`getSupabaseServer`, `getSupabaseBrowser`, `createServiceRole`), middleware session handler (`updateSupabaseSession`), table schemas, RLS tests.
- `@urban-assist/domain`: Pure business logic (`bookingStatusLabel`, `bookingStatusTone`, `isContactOpen`, `canProviderCancel`, `bookingItemLabel`, `summarizeTraining`, `mergeMessages`).
- `@urban-assist/integrations`: Firebase Realtime Database status/chat clients and FCM token management.
- `@urban-assist/lib`: Currency formatting (`pence`), datetime formatting (`ukDate`, `ukDateTime`), geodetic distance calculations (`haversineKm`, `plausibleMiles`).
- `@urban-assist/types`: Shared TypeScript entity definitions across all apps.
- `@urban-assist/ui`: Design system UI component library (Button, Card, Field, Input, Badge, BottomSheet, Switch, RatingStars, AppShell, AnimatedIcon).
- `@urban-assist/utils`: Cross-cutting utilities (image downscaling, MIME detection, mobile normalization `normaliseMobile`, UK postcode validator `UK_POSTCODE_RE`, completion report parser `parseCompletionReport`).

---

## 3. Build & Configuration Analysis

### 3.1 Next.js Configuration (`next.config.js`)
- **Version**: Next.js `16.4.1` with Turbopack enabled by default.
- **Output Target**: Standard Node.js dynamic server (`distDir: '.next'` or `'.next-dev'`). `output: 'export'` is **NOT** enabled.
- **Transpiled Packages**: `transpilePackages: ['@urban-assist/ui', '@urban-assist/db', '@urban-assist/lib']`.
- **Security & Cache Headers**:
  - `/(.*)`: Injects security headers via `tooling/security-headers`.
  - `/api/(.*)`: Forces `noStoreHeaders()` to prevent edge caching of mutation responses.
- **Server Actions Body Limit**: `experimental.serverActions.bodySizeLimit: '10mb'` (configured for document and photo uploads).
- **Environment Inlining**: `NEXT_PUBLIC_BUILD_TIME: String(Date.now())` for client runtime freshness checks.
- **Sentry Integration**: Wrapped with `withSentryConfig`, using `/api/monitoring` tunnel route rather than generic unmetered rewrites.

### 3.2 TypeScript Configuration (`tsconfig.json`)
- Extends `../../tsconfig.base.json`.
- Path aliases: `"@/*": ["./*"]`.
- Next.js TypeScript plugin enabled: `{ "name": "next" }`.
- Includes `.next/types/**/*.ts` and `.next-dev/types/**/*.ts`.

---

## 4. App Router Structure & Rendering Topology

### 4.1 Server vs Client Components Breakdown

| File Path | Type | Key Role / Mechanism |
|---|---|---|
| `app/layout.tsx` | **Server** | Root HTML layout, preloads local WOFF2 fonts (`outfit`, `jetbrainsMono`), sets `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`. |
| `app/providers.tsx` | **Client** (`'use client'`) | Instantiates `QueryClientProvider`, `<Toaster />`, `<ServiceWorkerRegistrar />`, `<AppStatus />`. |
| `app/(app)/layout.tsx` | **Server** | Master authentication & onboarding guard. Runs Supabase session check, KYC document check (`id`, `selfie`), and service configuration check. Wraps children in `<AppShell>`. |
| `app/(app)/page.tsx` | **Server** (`force-dynamic`) | Runs 6 parallel Supabase queries (`profiles`, `bookings`, `booking_offers`, `commissionTable`, `completedBookings`, `terminalBookings`). Hands resolved data to `Dashboard`. |
| `app/(app)/dashboard.tsx` | **Client** (`'use client'`) | Online/Offline toggle, Supabase Realtime subscription for incoming leads, today's schedule, next job card, KPI metric ribbon. |
| `app/(app)/offer-card.tsx` | **Client** (`'use client'`) | Full-screen modal / bottom-sheet for incoming lead offers with countdown timer, haptics (`buzz()`), and accept/decline action. |
| `app/(app)/jobs/page.tsx` | **Server** (`force-dynamic`) | Loads all historical and active jobs via `loadJobs(db, user.id)`. |
| `app/(app)/jobs/jobs-list.tsx` | **Client** (`'use client'`) | Tabbed filtering (`active`, `completed`, `cancelled`, `all`) and date range filters. |
| `app/(app)/jobs/[id]/page.tsx` | **Server** (`force-dynamic`) | Parameterized route loader (`params: Promise<{ id: string }>`). Calls `loadJobDetail(db, id, user.id)` with strict provider isolation (returns 404 for unauthorized jobs). |
| `app/(app)/jobs/[id]/job-detail-client.tsx` | **Client** (`'use client'`) | Complete job execution screen: route iframe/map, customer card, `SwipeToConfirm` status slider, 4-digit start OTP modal, photo completion form, cash confirmation, Firebase realtime chat. |
| `app/(app)/jobs/[id]/invoice/page.tsx` | **Server** (`force-dynamic`) | Server loader for itemized price breakdown, platform commission calculation, net take-home pay. |
| `app/(app)/jobs/[id]/invoice/invoice-view.tsx` | **Client** (`'use client'`) | Printable invoice layout with `window.print()` trigger. |
| `app/(app)/earnings/page.tsx` | **Server** (`force-dynamic`) | Loads provider profile and transaction ledger (`loadEarnings`). |
| `app/(app)/earnings/earnings-client.tsx` | **Client** (`'use client'`) | Weekly earnings chart, balance card, Stripe Connect onboarding/dashboard redirect, instant payout button. |
| `app/(app)/account/page.tsx` | **Server** (`force-dynamic`) | Loads provider account details, ratings reviews, and support tickets (`loadAccount`). |
| `app/(app)/account/account-client.tsx` | **Client** (`'use client'`) | Menu navigation, profile editor, avatar photo uploader, dispute ticket creator, GDPR JSON export, account deletion, logout. |
| `app/(app)/settings/page.tsx` | **Server** (`force-dynamic`) | Reads travel radius miles and registered FCM push device count. |
| `app/(app)/settings/settings-view.tsx` | **Client** (`'use client'`) | Hardware permissions management (Push notifications, Location), work area link, Stripe link. |
| `app/(app)/services/page.tsx` | **Server** (`force-dynamic`) | Loads available categories, subcategories, SKUs, and active provider offerings (`loadServices`). |
| `app/components/services-editor.tsx` | **Client** (`'use client'`) | Cascading form to add/edit/delete services and set custom pricing/duration within category bounds. |
| `app/(app)/schedule/page.tsx` | **Server** (`force-dynamic`) | Loads weekly day windows, time-off intervals, and upcoming bookings. |
| `app/(app)/schedule/schedule-client.tsx` | **Client** (`'use client'`) | Day-by-day availability window toggles, time-off booking, and calendar view. |
| `app/(app)/training/page.tsx` | **Server** (`force-dynamic`) | Evaluates category eligibility RPC (`refresh_provider_training_eligibility`) and loads mandatory/optional modules. |
| `app/login/page.tsx` & `login-form.tsx` | **Client** (`'use client'`) | Passwordless phone input and 6-digit SMS OTP verification via Supabase GoTrue. |
| `app/register/page.tsx` & `register-form.tsx` | **Client** (`'use client'`) | 3-step registration wizard (Personal info, Business/Coverage, Bank details). |
| `app/onboarding/page.tsx` & `onboarding-client.tsx` | **Client** (`'use client'`) | KYC document upload (Passport/Driving Licence, Selfie via webcam/camera, DBS certificate). |

---

## 5. Styling & Design System Setup

### 5.1 Tailwind CSS Configuration
- **Tailwind Version**: Tailwind CSS v4 (`^4.3.3`) with `@tailwindcss/postcss`.
- **Configuration File**: `apps/provider/tailwind.config.js`:
  ```javascript
  const preset = require('@urban-assist/ui/tailwind-preset');
  module.exports = {
    presets: [preset],
    content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', '../../packages/ui/src/**/*.{ts,tsx}'],
  };
  ```
- **CSS Import Model**: `apps/provider/app/globals.css`:
  ```css
  @import 'tailwindcss';
  @config '../tailwind.config.js';
  @import '@urban-assist/ui/globals.css';
  ```

### 5.2 Color Tokens & UI Palette
Defined in `packages/ui/tailwind-preset.cjs` and `packages/ui/src/globals.css`:
- `--bg`: `249 249 249` (`#F9F9F9` warm neutral background)
- `--ink`: `9 38 52` (`#092634` deep slate for typography, primary buttons)
- `--accent`: `255 110 66` (Ember `#FF6E42` primary CTAs)
- `--accent-hover`: `255 135 96` (`#FF8760`)
- `--accent-deep`: `200 69 24` (`#C84518` AA-safe contrast text on white)
- `--success`: `107 143 107` (Sage Green `#6B8F6B` verified badges)
- `--danger`: `178 58 46` (Rust Red `#B23A2E` errors & alerts)
- `--amber`: `217 164 65` (Warm Amber `#D9A441` star ratings & pending KYC)
- `--hairline`: `228 233 236` (`#E4E9EC` borders & dividers)
- `--surface-sunk`: `241 244 245` (`#F1F4F5` recessed background containers)

### 5.3 Mobile & Touch Layout Utilities
- `@utility tap`: Enforces minimum touch target size of `48px × 48px`.
- `@utility above-tabbar`: Computes `bottom: calc(var(--tabbar-clearance) + env(safe-area-inset-bottom))` where `--tabbar-clearance: 3.5rem`.
- `@utility safe-pb`: Applies `padding-bottom: max(0.75rem, env(safe-area-inset-bottom))`.
- `@utility scrollbar-none`: Hides browser scrollbars on touch horizontally scrollable snap containers.
- Viewport Meta: Defined in `app/layout.tsx`:
  ```typescript
  export const viewport: Viewport = {
    themeColor: '#F9F9F9',
    width: 'device-width',
    initialScale: 1,
    viewportFit: 'cover',
  };
  ```

### 5.4 Iconography & Visual Libraries
- `@hugeicons/react` & `@hugeicons/core-free-icons` (`4.3.5`): Primary icon system.
- `AnimatedIcon` from `@urban-assist/ui`: Micro-interaction wrappers supporting `bounce`, `pulse`, `pop`, `slide-right`, `slide-left`, `wiggle`, `spin`, and `tilt`.
- `framer-motion` (`^14.0.0`): Sheet/drawer gestures and page transitions.
- `boneyard-js` (`^1.10.0`): Skeleton loaders for forms and threads.

---

## 6. Authentication, Session & Supabase Integration

### 6.1 Authentication Topology (`@supabase/ssr`)
Authentication uses Supabase GoTrue with passwordless SMS OTP:
1. **Initiation**: User inputs phone number (UK `+44` or India `+91`) on `/login`. Calls `/api/auth/start`, which normalizes the phone number and dispatches the OTP via Supabase Auth Admin.
2. **Verification**: User inputs 6-digit OTP. `login-form.tsx` calls `sb.auth.verifyOtp({ phone, token, type: 'sms' })` using the browser client (`@urban-assist/db/browser`).
3. **Cookie Storage**: `@supabase/ssr` stores the session JWT and refresh token in HTTP cookies.
   - Configuration in `packages/db/src/browser.ts` and `packages/db/src/middleware.ts`:
     - `sameSite: 'lax'`
     - `secure: url.startsWith('https://')`
     - `httpOnly: false` (deliberately not set so the client can read the session for realtime channels and direct storage uploads).
     - Session lifetime is anchored to GoTrue's configured refresh token TTL.

### 6.2 Middleware & Proxy Guard (`proxy.ts`)
Next.js request interceptor `apps/provider/proxy.ts`:
```typescript
const PUBLIC_PATHS = new Set(['/login', '/offline', '/robots.txt', '/manifest.webmanifest']);

export function proxy(request: NextRequest) {
  return updateSupabaseSession(request, {
    isProtectedRoute: !PUBLIC_PATHS.has(request.nextUrl.pathname),
  });
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
};
```
Inside `updateSupabaseSession` (`packages/db/src/middleware.ts`):
- Initializes `@supabase/ssr` `createServerClient`.
- Calls `db.auth.getUser()`.
- If no user and route is protected: redirects to `/login?redirect=${requestedPath}` with private/no-store caching headers.
- If user banned: redirects to `/login?error=suspended`.

### 6.3 Onboarding Routing Waterfall (`apps/provider/app/(app)/layout.tsx`)
Even if authenticated, access to `(app)` is gated sequentially:
1. `user = await db.auth.getUser()` -> If missing: `redirect('/login')`.
2. Check `profiles.role` -> If not `'provider'`: `redirect('/api/auth/wrong-app')`.
3. Check `profiles.registration_completed` -> If false: `redirect('/register')`.
4. Check `provider_documents` for `id` and `selfie` -> If missing: `redirect('/onboarding')`.
5. Check `provider_services` count -> If `0`: `redirect('/onboarding/services')`.
6. Only when all 5 conditions pass does `<AppShell>` render.

---

## 7. Catalog of Provider Operational Workflows & Screens

### 7.1 Onboarding & KYC Verification
- **Routes**: `/register`, `/onboarding`, `/onboarding/services`, `/(app)/documents`.
- **Implementation**:
  - `RegisterForm` (`apps/provider/app/register/register-form.tsx`): 3-step wizard collecting National Insurance Number (NINO), Unique Taxpayer Reference (UTR), trading name, bio, base postcode, and travel radius. Submits to `/api/register`.
  - `OnboardingClient` (`apps/provider/components/onboarding-client.tsx`):
    - Government ID upload (Passport / Driving Licence) with file MIME checking (`JPEG`, `PNG`, `WebP`, `PDF`, max 5 MB). Uploads directly to Supabase Storage bucket `provider_documents`.
    - Live selfie capture: Uses `navigator.mediaDevices.getUserMedia` with facing mode `'user'`, renders to `<video />`, paints to `<canvas />`, and generates a JPEG blob.
    - DBS Criminal Background Check: Captures DBS level (`basic`, `standard`, `enhanced`) and issue date (`issued_on`), enforces background check consent checkbox (`bg_consent`).
    - Verification Trigger: Submits to `POST /api/kyc/verify`, setting KYC status to `'pending'` for admin review.
  - `ServicesEditor` (`apps/provider/components/services-editor.tsx`): Provider selects primary categories and configures custom hourly/fixed prices within the platform's price floor and ceiling.

### 7.2 Provider Dashboard & Home Screen
- **Routes**: `/(app)` (`app/(app)/page.tsx` & `app/(app)/dashboard.tsx`).
- **Features**:
  - **Availability Toggle**: Desktop switch and mobile full-width docked switch (`above-tabbar`). Toggling calls `POST /api/online` and triggers `postCurrentLocation()`.
  - **Hero Financial Card**: Today's completed earnings (`pence(earningsToday)`).
  - **Next Job Card**: Displays immediate upcoming booking with customer address and turn-by-turn "Directions" link.
  - **Metric Ribbon**: Completion rate percentage, acceptance rate percentage, and average star rating with review count.
  - **First-Run Activation Card**: On brand-new accounts with no history, zeroes are hidden and a 2-step activation checklist is shown: Step 1: Identity check, Step 2: Availability.
  - **Today's Schedule**: Chronological listing of today's booked appointments with status badges.
  - **Weekly Earnings Chart**: Rolling 7-day mini bar chart visualization.

### 7.3 Lead Alerts & Job Request Acceptance
- **Routes**: `app/(app)/offer-card.tsx`, `app/(app)/offers/page.tsx`, `app/(app)/offers/offers-list.tsx`.
- **Mechanism**:
  - **Realtime Ingress**: Listens to Supabase `notifications` table where `n.type === 'offer.new'`.
  - **Takeover Sheet**: `<OfferCard />` renders as a modal on desktop and bottom sheet on mobile.
  - **Live Countdown**: Calculates remaining seconds against `offer.responds_by`. Progress bar animates down. If countdown hits 0 without action, automatically calls `POST /api/offers/${offer.id}/expire`.
  - **Lead Details**: Displays service category, customer address, calculated travel distance (`haversineKm`), scheduled date/time, customer notes, estimated gross earnings, and platform commission.
  - **Accept/Decline Action**: Calls `PATCH /api/offers/${offer.id}` with `{ accept: true/false }`. On response, triggers physical haptic feedback (`buzz()`). Handles schedule conflict errors gracefully.

### 7.4 Active Bookings & Job Detail Screen
- **Routes**: `app/(app)/jobs/[id]/page.tsx` & `app/(app)/jobs/[id]/job-detail-client.tsx`.
- **Layout**: Two-panel responsive design:
  - Top/Left: Google Maps routing embed (`https://www.google.com/maps/embed/v1/directions?...`).
  - Bottom/Right: Collapsible drawer with customer details, contact actions, timeline, execution controls, and chat.
- **Customer Masked Communication**:
  - Direct calling link: `<a href="tel:${process.env.NEXT_PUBLIC_CALL_BRIDGE_NUMBER}">` (opens native dialer).
  - Realtime Chat: Bidirectional messaging via Supabase Postgres Changes and Firebase RTDB. Includes automated crisis detection (`<CrisisCard />`).
  - Emergency Cancellation: Providers can cancel before start with mandatory reason input (minimum 3 characters) calling `PATCH /api/jobs/${id}/status` with `status: 'cancelled'`.

### 7.5 Doorstep Arrival Tracking & Status Transitions
- **State Flow**: `assigned` -> `on_the_way` -> `arrived` -> `in_progress` -> `completed`.
- **Swipe-to-Confirm**: Implemented via custom `SwipeToConfirm` component (`job-detail-client.tsx` lines 96–208) supporting both touch gestures (`onTouchStart`, `onTouchMove`, `onTouchEnd`) and desktop mouse drag. Requires dragging the slider handle 80% across the track to prevent accidental triggering.
- **Location Updates**: Moving to `on_the_way` or `arrived` fires `postCurrentLocation()`, pushing device latitude/longitude to `/api/location` so the customer's BPR map tracking pin moves in real time.

### 7.6 Start OTP Verification Screen
- **Trigger**: When job status reaches `arrived`.
- **UI Element**: `job-detail-client.tsx` (lines 843–873) displays a dedicated OTP card:
  - Numeric input field (`maxLength={4}`, `inputMode="numeric"`, `placeholder="e.g. 1234"`).
  - Button: `<Button size="block" disabled={enteredOtp.length !== 4}>Verify and Start Job</Button>`.
- **API Call**: Calls `PATCH /api/jobs/${id}/status` with `{ status: 'in_progress', start_code: enteredOtp }`.
- **Error Handling**: Distinct feedback for `invalid_start_code` ("Incorrect verification code. Please ask the customer"), `too_many_attempts` ("Too many attempts. Try again later"), and `start_code_required`.
- **Timer Start**: Once validated, server sets `started_at`, and the UI displays an active execution timer (`HH:MM:SS`).

### 7.7 Job Completion & Proof-of-Work Photo Uploads
- **Trigger**: When job status is `in_progress`.
- **Form Controls**: `job-detail-client.tsx` (lines 876–920):
  - Textarea for completion notes ("Summarize the work done...").
  - File picker: `<input type="file" accept="image/jpeg,image/png,image/webp" />`.
  - Image Compression: Client invokes `compressImage(file)` (`lib/compress-image.ts`), which resizes images over 600 KB to a maximum edge of 1600px at 0.8 JPEG quality via HTML5 Canvas.
  - Submission: Posts multipart `FormData` (`notes`, `photo`) to `/api/jobs/${booking.id}/complete`.
- **Offline Fallback**: If network fails (`isNetworkError(err)`), the compressed photo Blob and notes are saved to IndexedDB via `outbox.enqueue({ kind: 'complete', ... })`. UI optimistically marks job completed with `queued: true`.
- **Payment & Invoicing**:
  - Cash Confirmation: If cash booking, provider taps "Confirm cash collected", calling `POST /api/cash-confirm`.
  - Job Statement: Displays itemized breakdown link to `/jobs/${id}/invoice`.
  - Customer Rating: Provider rates customer (1–5 stars) and submits feedback via `POST /api/reviews`.

### 7.8 Earnings, Wallet, Profile & Settings
- **Earnings & Payouts** (`app/(app)/earnings`):
  - Fetches net balance from `/api/earnings/balance`.
  - Stripe Connect Onboarding & Dashboard: Calls `/api/stripe/connect/onboard` or `/api/stripe/connect/dashboard` and redirects via `window.location.href = j.url`.
  - Instant Payout: Calls `POST /api/stripe/payout` with `{ amountPence: balancePending }`.
  - Printable statement via `window.print()`.
- **Account & Profile** (`app/(app)/account` & `app/(app)/profile`):
  - Avatar upload: Downscaled to 256px JPEG using `downscaleImage` and uploaded to `avatars` bucket.
  - Personal details update: Full name and phone (validated with `normaliseMobile`).
  - Dispute ticketing: Category selection and description sent to `POST /api/support`.
  - GDPR Data Export: Downloads `urban-assist-data.json` from `POST /api/account/export`.
  - Account Deletion: Irreversible delete modal via `POST /api/account/delete`.
- **Settings** (`app/(app)/settings`):
  - Hardware permissions management (Location, Web Push).
  - Service territory link (`/settings/service-areas`).
  - Version indicator: `Version {NEXT_PUBLIC_APP_VERSION ?? '0.1.0'}`.

---

## 8. Alignment with Reverse-Engineered Blueprints

The provider implementation mirrors the reverse-engineered blueprints from Urban Company (`com.urbanclap.urbanclap`) documented in `docs/reverse-engineering/`:

| Urban Company Blueprint (`docs/reverse-engineering/`) | `apps/provider` Implementation | Exact Code Location |
|---|---|---|
| **6-Stage Lifecycle FSM** (`booking-lifecycle-state-machine.md`): `REQUESTED` -> `CONFIRMED` -> `IN_PROGRESS` -> `COMPLETED` | 5 provider-facing steps: `assigned` -> `on_the_way` -> `arrived` -> `in_progress` -> `completed` | `domain/job-status.ts`, `job-detail-client.tsx:57-93` |
| **BPR Live Map Telemetry** (`/v2/delivery/bpr/getMapUpdates`) | Provider pushes GPS to `/api/location` via `postCurrentLocation()` on `on_the_way` and `arrived` | `lib/post-location.ts`, `job-detail-client.tsx:490-492` |
| **Start-Job Handshake** (`START-JOB HANDSHAKE` / 4-digit OTP) | Doorstep OTP verification: Provider enters 4-digit code provided by customer to unlock `in_progress` | `job-detail-client.tsx:843-873`, `/api/jobs/[id]/status` |
| **Visual Proof of Work (PoW)** (`VisualProofOfWorkStories`, timestamped photos) | Mandatory completion photo upload, compressed on-device, stored in `completion-photos`, signed URL view | `job-detail-client.tsx:891-918`, `lib/compress-image.ts` |
| **Taxonomy Hierarchy** (`catalogue-and-taxonomy/taxonomy-hierarchy.md`): Category -> Subcategory -> SKU | Cascading service editor with pricing bounded by category floors/ceilings | `components/services-editor.tsx:10-45` |
| **Offline Action Queue** (`cart-persistence-sqlite-schema.sql` / local sync) | Offline outbox storing status transitions & photo Blobs in IndexedDB with replay on reconnect | `lib/outbox.ts`, `components/outbox-replayer.tsx` |

---

## 9. Browser APIs & Mobile WebView Shell (Capacitor) Audit

### 9.1 Browser-Only APIs Inventory & Native Plugin Mapping

| Browser API | Usage Location in `apps/provider` | Behavior in Standard WebView | Recommended Capacitor Native Bridge |
|---|---|---|---|
| `navigator.mediaDevices.getUserMedia` | `components/onboarding-client.tsx:179` | Requires `WebChromeClient.onPermissionRequest` and `android.permission.CAMERA`. May fail or feel clunky in older WebViews. | **`@capacitor/camera`**: Native camera capture intent with high resolution, hardware flash, and front/back toggle. |
| `<input type="file" accept="image/*">` | `job-detail-client.tsx:894` (Completion PoW), `account-client.tsx:281` (Avatar) | Triggers Android system file chooser (`openFileChooser` / `WebChromeClient.onShowFileChooser`). Functional in WebView, but native camera picker provides better UX. | **`@capacitor/camera`**: Directly launches native camera or photo gallery picker with image cropping. |
| `navigator.geolocation.getCurrentPosition` | `lib/post-location.ts:20`, `job-detail-client.tsx:297` | Requires `WebChromeClient.onGeolocationPermissionsShowPrompt` and Android runtime permissions (`ACCESS_FINE_LOCATION`). | **`@capacitor/geolocation`**: Native Android LocationManager / FusedLocationProviderClient with high accuracy and background support. |
| `navigator.vibrate` | `lib/haptics.ts:4` | Often ignored or restricted in Android WebViews without direct user interaction gestures. | **`@capacitor/haptics`**: Hardware Taptic Engine / vibrator access (`Haptics.impact({ style: ImpactStyle.Light })`). |
| `Notification` / Web FCM / `firebase-messaging-sw.js` | `app/(app)/push-registrar.tsx:18`, `settings-view.tsx:37`, `public/firebase-messaging-sw.js` | Web Push in Android WebView requires complex Service Worker background messaging and often fails when app process is suspended or killed. | **`@capacitor/push-notifications`**: Native Firebase Cloud Messaging (FCM) integration via `google-services.json`. Token posted to existing `/api/fcm-token`. Wakes device on incoming leads! |
| `window.location.href = j.url` (Stripe Connect) | `earnings-client.tsx:101` | Navigating away in the primary WebView loses app shell context and can break navigation stack on return. | **`@capacitor/browser`**: Opens Stripe Connect onboarding in a Chrome Custom Tab, then deep-links back into the app via intent URL. |
| `a[href^="tel:"]` & `a[href^="mailto:"]` | `job-detail-client.tsx:787`, `account-client.tsx`, `settings-view.tsx` | Standard WebViews error on unhandled schemes unless intercepted by `WebViewClient.shouldOverrideUrlLoading`. | Capacitor handles `tel:`, `mailto:`, and `sms:` natively by launching the corresponding Android system intents. |
| `a[href^="https://maps.google.com"]` (Directions) | `components/directions-link.tsx:34` | In a WebView, opens Google Maps in a web browser tab unless intent is delegated to the native Google Maps app. | Android intent filter or `@capacitor/app` / `@capacitor/browser` delegating `maps.google.com` to native Google Maps. |
| `window.print()` | `earnings-client.tsx:151`, `invoice-view.tsx:48` | WebViews do not implement `window.print()` natively without custom `PrintManager` adapter in native code. | Hide print button on mobile native or bridge via `@capacitor-community/printing`. |
| `idb-keyval` / `indexedDB` | `lib/outbox.ts:20` | Supported in Android WebView, but susceptible to OS storage purging under low disk space. | Standard IndexedDB works, but critical offline data can be backed by `@capacitor-community/sqlite` or `@capacitor/preferences` if persistent native storage is needed. |
| `document.visibilityState` / `visibilitychange` | `components/outbox-replayer.tsx:76` | Handled properly when WebView is foregrounded/backgrounded. | Can be supplemented by `@capacitor/app` `appStateChange` listener. |

### 9.2 Server-Side Rendering (SSR) & Dynamic Route Dependencies
A critical question for the Capacitor engineering plan is whether `apps/provider` can be statically exported (`output: 'export'`) or must run as a **Hosted Shell**:

1. **Server Components**: The entire routing tree (`layout.tsx`, `page.tsx`, `jobs/[id]/page.tsx`, `earnings/page.tsx`, `training/page.tsx`) uses `async function` Server Components that directly import and execute:
   - `getSupabaseServer()` (reads `next/headers` cookies)
   - `createServiceRole()` (bypasses RLS for admin/service-role calculations)
   - Database RPCs (`refresh_provider_training_eligibility`)
   - Parallel database queries via `Promise.all`
2. **Next.js Dynamic Flags**:
   - `export const dynamic = 'force-dynamic'` is present on almost every page to guarantee fresh data.
3. **Route Handlers**:
   - 20+ endpoints under `app/api/` execute server-side Node.js code with server secrets (`SUPABASE_SERVICE_ROLE_KEY`, Stripe private keys, Firebase Admin credentials).
4. **Conclusion on Architecture**:
   - **Static export (`output: 'export'`) is mathematically impossible** without completely rewriting the app into a client-only Single Page Application (SPA), losing server components, moving 20+ API routes to external microservices, and refactoring authentication.
   - **The optimal Capacitor architecture is a Hosted Shell**:
     - Capacitor `server.url` points to the hosted Next.js production deployment (`https://provider.urban-assist.co.uk`).
     - Preserves 100% of existing server-side rendering, API route handlers, cookies, and business logic.
     - Native Capacitor plugins (Camera, Geolocation, Push Notifications, Haptics, Browser) are injected via the Capacitor JavaScript bridge (`@capacitor/core`).
     - Android `CookieManager` preserves Supabase authentication session cookies across app restarts and device reboots.

---

## 10. Summary Matrix for Engineering Plan

| Requirement Area | Current Web State (`apps/provider`) | Android Capacitor APK Target State |
|---|---|---|
| **Runtime Target** | Next.js 16.4 App Router (Node.js SSR) | Capacitor Hosted Shell pointing to Next.js production endpoint |
| **Authentication** | SMS OTP via `@supabase/ssr` (Lax Cookies) | Native WebView with Android `CookieManager` persistence |
| **Styling & UI** | Tailwind v4, `@urban-assist/ui`, safe-area insets | 100% preserved; native status bar matches `--bg` `#F9F9F9` |
| **Camera (KYC & PoW)** | HTML5 webcam `getUserMedia` + `<input type="file">` | `@capacitor/camera` native photo capture & gallery picker |
| **Geolocation** | Web `navigator.geolocation.getCurrentPosition` | `@capacitor/geolocation` FusedLocationProviderClient |
| **Push Notifications** | Web FCM SW (`firebase-messaging-sw.js`) | `@capacitor/push-notifications` native FCM with background wakeup |
| **Haptics** | `navigator.vibrate` | `@capacitor/haptics` native Taptic/vibrator impact |
| **External Links** | Target `_blank` / `window.location.href` | `@capacitor/browser` Chrome Custom Tabs & native intent schemes |
| **Offline Support** | Service worker + IndexedDB outbox | Preserved; offline outbox replays on reconnect |

---
*Report completed and verified against all source files in `apps/provider`.*
