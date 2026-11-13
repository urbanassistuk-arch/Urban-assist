## 2026-10-31T10:56:01Z
From: fddf4948-f5d2-459b-9c37-671ead2a5988 (parent)
Priority: MESSAGE_PRIORITY_HIGH

You are reviewer_plan_2.
Your working directory is: c:\workspace\urban-assist\.agents\teamwork\reviewer_plan_2
You must read ORIGINAL_REQUEST.md first: c:\workspace\urban-assist\.agents\teamwork\ORIGINAL_REQUEST.md
Read the master project scope: c:\workspace\urban-assist\.agents\teamwork\orchestrator\PROJECT.md
And read the deliverable under review:
- c:\workspace\urban-assist\docs\plans\provider-android-apk-capacitor-engineering-plan.md
- Worker handoff: c:\workspace\urban-assist\.agents\teamwork\worker_plan\handoff.md

Your Mission:
Perform an objective, rigorous, and deep technical review of the authored Engineering Plan with a primary focus on:
1. Native Hardware Bridges & Plugin Specifications:
   - Camera: `@capacitor/camera` for KYC selfies and job proof-of-work photos, permissions (`CAMERA`, `READ_MEDIA_IMAGES`), integration with `compress-image.ts`.
   - Geolocation: `@capacitor/geolocation` for doorstep arrival and route tracking, permissions (`ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`, `FOREGROUND_SERVICE_LOCATION`), integration with `post-location.ts`.
   - Push Notifications: `@capacitor/push-notifications` for FCM incoming lead alerts, high-priority channels, sound/vibration, integration with `/api/fcm-token`.
   - Core System Plugins: `@capacitor/haptics`, `@capacitor/app` (hardware back button), `@capacitor/keyboard`, `@capacitor/network`.
2. Operational Lifecycle & Blueprints Alignment:
   - 6-stage booking lifecycle (`REQUESTED` -> `ACCEPTED` -> `ON_THE_WAY` -> `ARRIVED` -> `IN_PROGRESS` -> `COMPLETED`).
   - Doorstep arrival handshake (Haversine formula, < 100m geofence).
   - Start OTP verification (PostgreSQL RPC `verify_booking_start_code`, 5-attempt limit, Upstash Redis rate limiting).
   - Proof of Work (pre/post service photographic evidence, metadata stamping).
   - Offline outbox queueing & network replay (`apps/provider/lib/outbox.ts`).
3. Local Verification & QA Protocol:
   - AVD testing, USB debugging, Chrome DevTools WebView inspection, and the 13-test acceptance verification matrix (TC-01 through TC-13).
4. Alignment with User Acceptance Criteria in ORIGINAL_REQUEST.md.

Produce a detailed review report and state an explicit verdict: **APPROVE** or **REQUEST_CHANGES** in your handoff report at `c:\workspace\urban-assist\.agents\teamwork\reviewer_plan_2\handoff.md`.
Communicate your completion and verdict back to parent using send_message.
