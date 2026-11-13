# Dispatch: explorer_m3_3 (Offline Exclusion Policy & FCM Foreground Explorer)

## Context
Milestone 3 (P1b): Offline Exclusion Policy and FCM Foreground Notification Integration.
Project specifications: `c:\workspace\urban-assist\.agents\teamwork\PROJECT.md`
Original user request: `c:\workspace\urban-assist\.agents\teamwork\ORIGINAL_REQUEST.md`

## Objective
Investigate offline queuing exclusions (OTP login, KYC/avatar uploads) and FCM foreground push notifications satisfying Requirement R2.

## Scope & Analysis Questions
1. Offline Queuing Exclusion Policy:
   - Inspect `apps/provider/app/login/login-form.tsx` (OTP login) and KYC/avatar upload components (`app/register/register-form.tsx`, `components/onboarding-client.tsx`, `app/(app)/account/account-client.tsx`).
   - Confirm that these endpoints MUST NEVER be queued into the offline outbox!
   - Ensure they use `netFetch` with explicit timeout and immediate UI feedback, never persisting credentials or pending KYC docs to IndexedDB outbox.
2. FCM Foreground Notification Handling:
   - Inspect Capacitor Push Notifications / FCM listener configuration in `apps/provider`.
   - How are push notifications received when the app is in the foreground?
   - When a high-priority FCM notification arrives:
     a) How to trigger an immediate offer fetch?
     b) How to extract and parse offer summaries directly from the notification data payload (`title`, `price_pence`, `service_name`, `booking_id`, `expires_at`) to display instantaneous UI alerts even before the background network query completes?
3. Synthesize implementation blueprints and test strategies.

## Output
Write your findings to `c:\workspace\urban-assist\.agents\teamwork\explorer_m3_3\handoff.md` and notify the orchestrator via `send_message`.

## 2026-11-02T09:40:46Z
Sender: ff928ccc-9e91-43ee-bcee-67f1ca13416e
Priority: MESSAGE_PRIORITY_HIGH
Content: You are explorer_m3_3, a teamwork_explorer subagent investigating Milestone 3 (P1b Offline Exclusion Policy and FCM Foreground Notification Integration).
Your working directory is: c:\workspace\urban-assist\.agents\teamwork\explorer_m3_3\
Read your dispatch instructions in: c:\workspace\urban-assist\.agents\teamwork\explorer_m3_3\DISPATCH.md
Read the immutable original user request in: c:\workspace\urban-assist\.agents\teamwork\ORIGINAL_REQUEST.md
Read the project specifications in: c:\workspace\urban-assist\.agents\teamwork\PROJECT.md

Investigate offline queuing exclusions (OTP login, KYC/avatar uploads) and FCM foreground push notification handling with immediate offer fetches and payload summary extraction.
Write your complete architectural handoff report to c:\workspace\urban-assist\.agents\teamwork\explorer_m3_3\handoff.md and notify me via send_message when finished.
