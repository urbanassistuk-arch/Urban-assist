# BRIEFING — 2026-10-31T12:06:00Z

## Mission
Investigate Hardened Hosted Shell Architecture, Session Persistence, Native Hardware Bridges, and Booking Lifecycle Integration for Urban Assist Pro (apps/provider).

## 🔒 My Identity
- Archetype: explorer
- Roles: investigation, synthesis
- Working directory: c:\workspace\urban-assist\.agents\teamwork\explorer_pkg_survey_2
- Original parent: 448ceb65-6956-4206-9e6d-a1b2f9521ff5
- Milestone: survey_2_hosted_shell_hardware_booking

## 🔒 Key Constraints
- Read-only investigation — do NOT implement
- Investigate Hardened Hosted Shell Architecture, Session Persistence, Native Hardware Bridges, and Booking Lifecycle Integration for Urban Assist Pro (apps/provider).
- Provide concrete code patterns, file paths, and exact touchpoints for implementation.

## Current Parent
- Conversation ID: 448ceb65-6956-4206-9e6d-a1b2f9521ff5
- Updated: 2026-10-31T11:54:21Z

## Investigation State
- **Explored paths**:
  - `docs/plans/provider-android-apk-capacitor-engineering-plan.md`
  - `docs/reverse-engineering/checkout-and-booking/booking-lifecycle-state-machine.md`
  - `apps/provider/package.json`, `apps/provider/next.config.js`, `apps/provider/proxy.ts`
  - `apps/provider/app/layout.tsx`, `apps/provider/app/providers.tsx`
  - `apps/provider/app/(app)/dashboard.tsx`, `apps/provider/app/(app)/offer-card.tsx`
  - `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx`
  - `apps/provider/app/(app)/push-registrar.tsx`
  - `apps/provider/components/onboarding-client.tsx`
  - `apps/provider/lib/haptics.ts`, `apps/provider/lib/post-location.ts`, `apps/provider/lib/compress-image.ts`, `apps/provider/lib/outbox.ts`
  - `apps/provider/app/api/jobs/[id]/status/route.ts`, `apps/provider/app/api/fcm-token/route.ts`
  - `packages/db/src/browser.ts`, `tooling/security-headers.js`
- **Key findings**:
  1. Cookie Persistence: `CookieManager.getInstance().flush()` in `MainActivity.java` across `onPause`, `onStop`, `onDestroy` commits in-memory session cookies to SQLite disk before process eviction.
  2. Cold Fallback: `public/offline.html` with self-contained styling and auto-reconnect (`window.addEventListener('online')`) intercepts WebView error path.
  3. Token Mirroring: `@capacitor/preferences` vault syncs tokens on auth changes and rehydrates session on cold start, mitigating `/login` 307 redirects.
  4. Camera Bridge: Base64 to Blob in-memory conversion bypasses Chromium Mixed Content / CORS blocks; strict hardware sensor enforcement prevents gallery spoofing for proof-of-work.
  5. Geolocation Bridge: Haversine distance calculation in `job-detail-client.tsx` validates 100m doorstep geofence threshold before advancing to `arrived`.
  6. Push Bridge: High-priority FCM channel `job_offers` wakes device for `LEAD_BROADCAST`, deep links to `/offers/[id]` or `/jobs/[id]`.
  7. Haptics: Unified `triggerHapticFeedback` for lead accept, OTP verify, and swipe confirmations.
  8. Back Button: In-app history traversal and exit confirmation dialog on root dashboard `/`.
  9. Urban Company 6-Stage FSM: Fully mapped to existing provider routes and endpoints (`REQUESTED` -> `CONFIRMED` -> `RESCHEDULED` -> `IN_PROGRESS` -> `COMPLETED` -> `CANCELLED`).
- **Unexplored areas**: None within assigned scope. Ready to author `handoff.md`.

## Key Decisions Made
- Structure `handoff.md` strictly according to the 5-component protocol: Observation, Logic Chain, Caveats, Conclusion, Verification Method.
- Include precise code architectures, exact file paths, line references, and drop-in implementation snippets for downstream engineering workers.

## Artifact Index
- handoff.md — Comprehensive 5-component report on Hosted Shell, Session Persistence, Hardware Bridges, and Booking Lifecycle Integration.
