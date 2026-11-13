# DISPATCH: Milestone 3 Reviewer 2 (`reviewer_m3_2`)

## 2026-10-31T17:46:00Z

### Identity & Mission
- Role: `teamwork_reviewer` (Push, Haptics, Lifecycle & Manifest Reviewer)
- Working Directory: `c:\workspace\urban-assist\.agents\teamwork\reviewer_m3_2`
- Orchestrator Conversation ID: `448ceb65-6956-4206-9e6d-a1b2f9521ff5`
- Mission: Rigorously review Milestone 3 Push Notifications, Haptics, Hardware Back Button, AndroidManifest, and UI integrations (Features F10, F11, F12, F13).

### Authoritative Files
1. `c:\workspace\urban-assist\.agents\teamwork\ORIGINAL_REQUEST.md`
2. `c:\workspace\urban-assist\docs\plans\provider-android-apk-capacitor-engineering-plan.md`
3. `c:\workspace\urban-assist\.agents\teamwork\orchestrator\PROJECT.md`
4. `c:\workspace\urban-assist\.agents\teamwork\worker_m3\handoff.md`

### Scope to Review
- `apps/provider/lib/native/push.ts`
- `apps/provider/lib/native/haptics.ts`
- `apps/provider/lib/haptics.ts`
- `apps/provider/lib/native/app-lifecycle.ts`
- `apps/provider/lib/native/index.ts`
- `apps/provider/android/app/src/main/AndroidManifest.xml`
- `apps/provider/app/(app)/push-registrar.tsx`
- `apps/provider/app/providers.tsx`
- `apps/provider/app/(app)/offer-card.tsx`

### Key Checklist
1. Push channel & listeners: Does `push.ts` create notification channel `job_offers` with High importance? Are listeners registered BEFORE `PushNotifications.register()`?
2. Device string constraint: Is the device string passed to `/api/fcm-token` capped at <= 90 characters?
3. Haptics: Are lifecycle haptic patterns properly mapped (impact and notification styles)? Does `apps/provider/lib/haptics.ts` re-export native haptics?
4. App lifecycle: Does `setupHardwareBackButton` correctly route back on sub-routes and exit on `/` and `/dashboard`?
5. Manifest: Are all 11 required permissions declared? Are camera and GPS features marked `android:required="false"`? Is `launchMode="singleTask"`? Are deep link filters present? Is the default notification channel set to `job_offers`?
6. UI wiring: Are push, haptics, and back button properly wired in `push-registrar.tsx`, `providers.tsx`, and `offer-card.tsx`?

### Verification Commands to Run
- `pnpm --filter @urban-assist/provider typecheck`
- `node tests/e2e-provider-apk/run-all.mjs --tier=1`
- `node tests/e2e-provider-apk/run-all.mjs --tier=3`
- `node tests/e2e-provider-apk/run-all.mjs --tier=4`

Output your evaluation (APPROVE or REQUEST_CHANGES) in `handoff.md` and message the orchestrator.
