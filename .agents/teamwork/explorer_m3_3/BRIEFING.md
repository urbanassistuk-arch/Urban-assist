# BRIEFING — 2026-11-02T09:41:00Z

## Mission
Investigate Milestone 3 (P1b Feature 15: Offline Exclusion Policy for OTP login & KYC/avatar uploads; Feature 17: FCM Foreground Notification Integration with instant payload summary extraction & immediate offer fetch), and produce a comprehensive 5-component architectural handoff report.

## 🔒 My Identity
- Archetype: explorer
- Roles: read-only investigation, offline exclusion auditing, push notification architecture
- Working directory: c:\workspace\urban-assist\.agents\teamwork\explorer_m3_3\
- Original parent: ff928ccc-9e91-43ee-bcee-67f1ca13416e
- Milestone: M3 (P1b Offline Exclusion Policy and FCM Foreground Notification Integration)

## 🔒 Key Constraints
- Read-only investigation — do NOT implement in source files
- Strict offline non-queueing policy for auth (OTP login) and KYC/avatar uploads per Requirement R2
- Outbox IndexedDB isolation must never hold credentials or KYC document Blobs
- Centralized network utility `netFetch` must be used with explicit timeouts (10s auth read/verify, scaled upload for KYC/avatar) and immediate UI failure feedback
- Capacitor Push Notifications / FCM foreground listener must extract payload summary (`title`, `price_pence`, `service_name`, `booking_id`, `expires_at`) for zero-latency UI alerts
- Deliver complete 5-component handoff report to `c:\workspace\urban-assist\.agents\teamwork\explorer_m3_3\handoff.md`

## Current Parent
- Conversation ID: ff928ccc-9e91-43ee-bcee-67f1ca13416e
- Updated: 2026-11-02T09:41:00Z

## Investigation State
- **Explored paths**: `DISPATCH.md`, `PROJECT.md`, `ORIGINAL_REQUEST.md`
- **Key findings**: Features 15 and 17 form the scope of explorer_m3_3. Feature 15 prohibits offline outbox persistence for OTP login and KYC/avatar documents. Feature 17 requires foreground FCM notification interception, payload extraction, and immediate background offer fetch.
- **Unexplored areas**: `apps/provider/app/login/login-form.tsx`, `apps/provider/app/register/register-form.tsx`, `apps/provider/components/onboarding-client.tsx`, `apps/provider/app/(app)/account/account-client.tsx`, `apps/provider/lib/native/push.ts`, `apps/provider/lib/outbox.ts`, `apps/provider/lib/net.ts`, and FCM payload structure.

## Key Decisions Made
- Inspect all authentication and KYC upload touchpoints to verify non-queueing and `netFetch` compliance.
- Inspect FCM token registration, foreground push event handlers, and offer notification data structures.

## Artifact Index
- `DISPATCH.md` — dispatch instructions
- `BRIEFING.md` — persistent working memory
- `progress.md` — liveness heartbeat
- `handoff.md` — comprehensive 5-component handoff report
