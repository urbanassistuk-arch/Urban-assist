# BRIEFING — 2026-10-31T10:48:00Z

## Mission
Deeply analyze and define the Capacitor architecture, native plugin strategy, and Android build pipeline for packaging `apps/provider` (Next.js App Router) into an Android APK (Urban Assist Pro).

## 🔒 My Identity
- Archetype: explorer
- Roles: Read-only investigation: analyze problems, synthesize findings, produce structured reports
- Working directory: c:\workspace\urban-assist\.agents\teamwork\explorer_survey_capacitor
- Original parent: fddf4948-f5d2-459b-9c37-671ead2a5988
- Milestone: Provider Android APK Capacitor Architecture & Pipeline Survey

## 🔒 Key Constraints
- Read-only investigation — do NOT implement
- Analyze Capacitor runtime architecture, native plugins, and Android build pipeline for apps/provider
- Deliver report.md and handoff.md in working directory
- Communicate completion back to parent via send_message

## Current Parent
- Conversation ID: fddf4948-f5d2-459b-9c37-671ead2a5988
- Updated: not yet

## Investigation State
- **Explored paths**: `apps/provider/package.json`, `apps/provider/next.config.js`, `apps/provider/proxy.ts`, `apps/provider/app/(app)/layout.tsx`, `apps/provider/app/api/`, `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx`, `apps/provider/lib/post-location.ts`, `apps/provider/lib/outbox.ts`, `apps/provider/lib/compress-image.ts`, `packages/db/src/middleware.ts`, `packages/db/src/browser.ts`, `docs/reverse-engineering/checkout-and-booking/booking-lifecycle-state-machine.md`
- **Key findings**: Static export (`output: 'export'`) is incompatible with Next.js App Router in `apps/provider` due to dynamic Server Components in `layout.tsx`, Server Actions, and 79 API route handlers. Hosted Shell (`server.url = 'https://pro.urbanassist.co.uk'`) provides 100% fidelity, zero UI/styling rewrites, and instant over-the-air updates. Session persistence requires explicit `CookieManager.getInstance().flush()` on Android pause/stop plus native preferences token backup. Native plugins bridge Camera (KYC & proof-of-work), Geolocation (doorstep arrival & tracking), Push Notifications (FCM high-priority lead offers), and core system plugins.
- **Unexplored areas**: None; all survey areas comprehensively investigated and documented.

## Key Decisions Made
- Recommended Hardened Hosted Shell with Native Bridge and Local Offline Fallback over Static Export.
- Established dual-layer Supabase authentication persistence strategy combining WebView CookieManager flushing with native `@capacitor/preferences` re-hydration.
- Specified complete native plugin bindings for Camera, Geolocation, Push Notifications, and Core System plugins with full AndroidManifest.xml permissions and features.
- Formulated the complete Android Studio and Gradle build pipeline for debug and signed release APK compilation.

## Artifact Index
- DISPATCH.md — Received dispatch message from parent
- report.md — Comprehensive technical investigation report covering runtime architecture, native plugins, blueprint alignment, and Android build pipeline
- handoff.md — 5-component self-contained handoff report (Observation, Logic Chain, Caveats, Conclusion, Verification Method)
- progress.md — Liveness heartbeat and milestone tracking
