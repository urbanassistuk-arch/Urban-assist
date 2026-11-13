# BRIEFING — 2026-10-31T11:15:00Z

## Mission
Author the definitive, exhaustive, production-grade phased engineering plan document at `docs/plans/provider-android-apk-capacitor-engineering-plan.md` for building and packaging the Provider Android APK (Urban Assist Pro) from `apps/provider` using Capacitor.

## 🔒 My Identity
- Archetype: worker_plan
- Roles: implementer, qa, specialist
- Working directory: c:\workspace\urban-assist\.agents\teamwork\worker_plan
- Original parent: fddf4948-f5d2-459b-9c37-671ead2a5988
- Milestone: Provider Android APK Capacitor Engineering Plan

## 🔒 Key Constraints
- File Write Ownership: Strictly `docs/plans/provider-android-apk-capacitor-engineering-plan.md` and metadata files in `c:\workspace\urban-assist\.agents\teamwork\worker_plan\`.
- Integrity Mandate: Genuine, detailed, complete production engineering blueprint; no shortcuts, no placeholders.
- 100% preservation of existing UI, styling (Tailwind/CSS), authentication (`@supabase/ssr`), and business logic in `apps/provider`.
- Aligns directly with Urban Company reverse-engineered lifecycle blueprints (`docs/reverse-engineering/checkout-and-booking/`).

## Current Parent
- Conversation ID: fddf4948-f5d2-459b-9c37-671ead2a5988
- Updated: 2026-10-31T11:15:00Z

## Task Summary
- **What to build**: Comprehensive 7-phase production engineering specification and execution guide for Capacitorizing `apps/provider` into `Urban Assist Pro` Android APK (`uk.co.urbanassist.provider`).
- **Success criteria**: Complete coverage of Architectural Decision (Hosted Shell vs Static Export), Capacitor core config, native session & cookie persistence engine, native hardware bridges (Camera, Geolocation, Push Notifications/FCM, Haptics/App/Keyboard/Status Bar), Urban Company 6-stage FSM alignment (Arrival geofence, Start OTP verification RPC, Proof-of-work, Cash collection), Gradle build pipeline & signing, and Local QA & DevTools protocol.
- **Interface contracts**: `docs/reverse-engineering/checkout-and-booking/booking-lifecycle-state-machine.md`, `apps/provider/lib/`, `apps/provider/app/`.

## Key Decisions Made
- Architecture: Hardened Hosted Shell with Native Bridges and Local Offline Fallback over Static Export because Next.js 16.4.1 utilizes App Router server components, Server Actions, `@supabase/ssr` cookies, and 79 API route handlers that cannot be statically exported without a catastrophic architectural rewrite.
- Persistence: Multi-layer native persistence combining `CookieManager.getInstance().flush()` on activity pause/stop with `@capacitor/preferences` token mirroring for cold-start re-hydration.
- Hardware: Enforce direct hardware camera lens (`CameraSource.Camera`) for proof-of-work compliance while allowing gallery for standard KYC document upload.
- Security: Start OTP verified via atomic PostgreSQL RPC `verify_booking_start_code` with `SELECT ... FOR UPDATE` row locks, 5-attempt limit, and Upstash Redis rate limiting.

## Artifact Index
- `docs/plans/provider-android-apk-capacitor-engineering-plan.md` — The target definitive engineering specification (1,204 lines, 53,938 bytes).
- `c:\workspace\urban-assist\.agents\teamwork\worker_plan\handoff.md` — 5-component handoff report.
- `c:\workspace\urban-assist\.agents\teamwork\worker_plan\progress.md` — Liveness & step-by-step progress tracking.

## Change Tracker
- **Files modified**: `docs/plans/provider-android-apk-capacitor-engineering-plan.md` (authored complete plan).
- **Build status**: Complete.
- **Pending issues**: None.

## Quality Status
- **Build/test result**: All sections, configurations, Gradle scripts, TypeScript bridge wrappers, and verification checklists fully articulated without placeholders.
- **Lint status**: Clean Markdown formatting.
- **Tests added/modified**: Comprehensive 13-test acceptance matrix documented.

## Loaded Skills
- None loaded externally.
