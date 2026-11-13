# BRIEFING — 2026-11-02T15:18:40Z

## Mission
Harden the Urban Assist Provider APK (hosted Capacitor 6 shell) so service providers can reliably open jobs, navigate, update booking statuses (arrived/start/complete), attach photos, and collect cash under zero or flapping network conditions, ensuring every action reaches the server exactly once when signal returns and GPS never blocks work.

## 🔒 My Identity
- Archetype: sentinel
- Working directory: c:\workspace\urban-assist\.agents\teamwork
- Orchestrator: dcb6c22c-0a16-4de2-bebf-94eebe6e2110
- Victory Auditor: [to be spawned on victory claim]

## 🔒 Key Constraints
- No technical decisions — relay only
- Victory Audit is MANDATORY before reporting completion
- Preserve 100% of existing UI, styling, authentication, and business logic
- Runtime architecture analysis: hosted shell vs static export for Next.js App Router
- Native bridges: Camera (KYC & proof-of-work), Geolocation (doorstep arrival), Push Notifications (FCM)
- Alignment with reverse-engineered Urban Company blueprints in `docs/reverse-engineering/`
- Toolchain: Android Studio, Gradle build pipeline, APK verification
- Harden existing hosted Capacitor shell without building a bundled standalone field app
- No Background Sync API
- No Google Distance Matrix API (use Haversine calculations with "straight line" labels)
- Light theme only
- Never modify applied migrations
- Mirror all role grants in seed.sql
- Explicitly name roles in revocation statements
- Avoid SELECT * on column-granted tables
- Commit strictly using git commit --only <paths>
- Deliver implementation across the defined 8 PRs in sequence (P0, P1a, P1b, P4, P2, P3, P3b, P5)

## User Context
- **Last user request**: Approved task prompt received from caller
- **Pending clarifications**: none
- **Delivered results**: Progress Reports 1–22 delivered; M1 & M2 passed verification gates; M3 exploration concluding

## Project Status
- **Phase**: in progress (Milestone 3: P1b Idempotent Actions & Realtime Resync)
- **Route**: General (`teamwork_orchestrator`)
- **Active Subagents**: teamwork_orchestrator (dcb6c22c-0a16-4de2-bebf-94eebe6e2110)

## Victory Audit Status
- **Triggered**: no
- **Verdict**: pending
- **Retry count**: 0

## Artifact Index
- `.agents/teamwork/ORIGINAL_REQUEST.md` — Authoritative record of approved task prompt
- `.agents/teamwork/BRIEFING.md` — Sentinel persistent memory
- `.agents/teamwork/orchestrator_2/` — Working directory for active orchestrator
- `TEST_READY.md` — Master E2E test suite readiness report
- `apps/provider/lib/net.ts` — Centralized network utility (verified)
- `apps/provider/lib/connectivity.ts` — Tri-state connectivity engine (verified)
- `apps/provider/components/offline-banner.tsx` — Tri-state UI banner (verified)
