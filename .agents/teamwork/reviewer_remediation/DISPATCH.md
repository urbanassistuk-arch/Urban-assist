## 2026-10-31T11:16:19Z

You are reviewer_remediation.
Your working directory is: c:\workspace\urban-assist\.agents\teamwork\reviewer_remediation
You must read ORIGINAL_REQUEST.md first: c:\workspace\urban-assist\.agents\teamwork\ORIGINAL_REQUEST.md
Read the master project scope: c:\workspace\urban-assist\.agents\teamwork\orchestrator\PROJECT.md
Read the remediated deliverable:
- c:\workspace\urban-assist\docs\plans\provider-android-apk-capacitor-engineering-plan.md
And review the prior findings and remediation handoff:
- Previous Reviewer 1 handoff: c:\workspace\urban-assist\.agents\teamwork\reviewer_plan_1\handoff.md
- Previous Challenger 1 handoff: c:\workspace\urban-assist\.agents\teamwork\challenger_plan_1\handoff.md
- Remediation Worker handoff: c:\workspace\urban-assist\.agents\teamwork\worker_remediation\handoff.md

Your Mission:
Perform the final quality and correctness verification on the remediated Engineering Plan (`docs/plans/provider-android-apk-capacitor-engineering-plan.md`):
1. Verify that `manifestPlaceholders = [cleartextTrafficPermitted: "true"]` (debug) and `[cleartextTrafficPermitted: "false"]` (release) are properly declared in `apps/provider/android/app/build.gradle` (Section 6.3).
2. Verify that `apps/provider/lib/native/camera.ts` (Section 4.2) uses `CameraResultType.Base64` and an in-memory `base64ToBlob` decoder, eliminating WebView Active Mixed Content and CORS blocks under HTTPS.
3. Verify that `apps/provider/public/offline.html` (Section 2.4) navigates to remote origin (`https://pro.urbanassist.co.uk` or dev) on retry rather than looping locally with `window.location.reload()`.
4. Verify that `apps/provider/package.json` (Section 2.1) includes `CAPACITOR_ENV=production` in the release build script.
5. Verify that Section 6.1 includes `$ANDROID_HOME/build-tools/34.0.0` in the PATH export list.
6. Verify that `apps/provider/android/app/build.gradle` applies `google-services` conditionally (`if (file("google-services.json").exists())`) and documents placement.
7. Verify that `apps/provider/app/providers.tsx` (Section 3.3) re-routes to `/` if session rehydration occurs while on `/login`.
8. Verify that `apps/provider/lib/native/push.ts` (Section 4.4) attaches all push listeners before calling `await PushNotifications.register()`.
9. Verify that `apps/provider/lib/native/geolocation.ts` (Section 4.3) exports `calculateHaversineDistance` for doorstep arrival validation.
10. Verify that all 5 requirements (R1–R5) and all acceptance criteria from ORIGINAL_REQUEST.md are completely satisfied.

Produce a detailed verification report and deliver an explicit verdict: **APPROVE** or **REQUEST_CHANGES** in your handoff report at `c:\workspace\urban-assist\.agents\teamwork\reviewer_remediation\handoff.md`.
Communicate your completion and verdict back to parent using send_message.
