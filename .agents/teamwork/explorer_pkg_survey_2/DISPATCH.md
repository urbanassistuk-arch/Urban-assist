## 2026-10-31T11:54:21Z
Sender: 448ceb65-6956-4206-9e6d-a1b2f9521ff5 (parent)
Priority: MESSAGE_PRIORITY_HIGH

You are explorer_pkg_survey_2, an exploration agent.
Your working directory is: c:\workspace\urban-assist\.agents\teamwork\explorer_pkg_survey_2

MANDATORY INSTRUCTION:
Read c:\workspace\urban-assist\.agents\teamwork\ORIGINAL_REQUEST.md before doing anything else.

Your objective:
Investigate the Hardened Hosted Shell Architecture, Session Persistence, Native Hardware Bridges, and Booking Lifecycle Integration for Urban Assist Pro (apps/provider).
Authoritative engineering plan: docs/plans/provider-android-apk-capacitor-engineering-plan.md

Investigate:
1. Hardened Hosted Shell & Session Integrity:
   - Synchronous cookie persistence in MainActivity.java using CookieManager.getInstance().flush() on activity lifecycle events (onPause, onStop, onDestroy).
   - Local offline fallback asset handling and WebView error interception (ReceivedError / offline.html).
   - Supabase session token mirroring: how client-side auth tokens in apps/provider sync to native secure preferences / Capacitor Preferences.
2. Hardware Bridges:
   - Camera bridge (@capacitor/camera): KYC verification and job proof-of-work capture, quality/compression, base64/URI handling.
   - Geolocation bridge (@capacitor/geolocation): Doorstep arrival geofence threshold check (comparing current lat/lng to booking coordinates with threshold e.g. 100m).
   - Push Notifications (@capacitor/push-notifications): FCM registration, token exchange, high-priority lead dispatch channels, notification action handling.
   - Haptics (@capacitor/haptics): Tactical feedback on key actions (lead accept, OTP verify).
   - Android Hardware Back Button (@capacitor/app): In-app history traversal and exit prompt dialog on root provider dashboard.
3. Provider UI and Booking Lifecycle Integration:
   - Inspect existing apps/provider pages, routes, hooks, and booking state machine to identify exact integration touchpoints.

Write your detailed findings, code architecture patterns, and implementation recommendations to:
c:\workspace\urban-assist\.agents\teamwork\explorer_pkg_survey_2\handoff.md
Update your progress.md regularly with timestamp.
When finished, send a message to your parent with a summary and the path to handoff.md.
