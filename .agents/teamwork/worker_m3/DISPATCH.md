# DISPATCH: Milestone 3 Implementation Worker (`worker_m3`)

## 2026-10-31T17:25:00Z

### Identity & Mission
- Role: `teamwork_worker` (Implementation Worker)
- Working Directory: `c:\workspace\urban-assist\.agents\teamwork\worker_m3`
- Orchestrator Conversation ID: `448ceb65-6956-4206-9e6d-a1b2f9521ff5`
- Mission: Implement Milestone 3: Native Hardware Bridges & Booking Lifecycle Integration (Features F08, F09, F10, F11, F12, F13).

### MANDATORY INTEGRITY WARNING
DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A teamwork_auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.

### Authoritative Reference Files (READ FIRST)
1. `c:\workspace\urban-assist\.agents\teamwork\ORIGINAL_REQUEST.md`
2. `c:\workspace\urban-assist\docs\plans\provider-android-apk-capacitor-engineering-plan.md`
3. `c:\workspace\urban-assist\.agents\teamwork\orchestrator\PROJECT.md`
4. `c:\workspace\urban-assist\.agents\teamwork\explorer_m3_1\handoff.md` (Feature F08: Camera & KYC Proofs)
5. `c:\workspace\urban-assist\.agents\teamwork\explorer_m3_2\handoff.md` (Feature F09: Geolocation & Doorstep Geofence)
6. `c:\workspace\urban-assist\.agents\teamwork\explorer_m3_3\handoff.md` (Features F10-F13: Push, Haptics, Back Button, AndroidManifest)

### Scope of Owned Files
1. `apps/provider/lib/native/camera.ts` (new)
2. `apps/provider/lib/native/camera.test.ts` (new)
3. `apps/provider/lib/native/geolocation.ts` (new)
4. `apps/provider/lib/post-location.ts` (refactor)
5. `apps/provider/lib/native/push.ts` (new)
6. `apps/provider/lib/native/haptics.ts` (new)
7. `apps/provider/lib/native/app-lifecycle.ts` (new)
8. `apps/provider/lib/native/index.ts` (new)
9. `apps/provider/android/app/src/main/AndroidManifest.xml` (modify)
10. UI wiring:
    - `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx`
    - `apps/provider/app/(app)/push-registrar.tsx`
    - `apps/provider/app/providers.tsx`
    - `apps/provider/app/(app)/offer-card.tsx`

### Verification Requirements
1. `pnpm --filter @urban-assist/provider cap copy android`
2. `pnpm --filter @urban-assist/provider typecheck`
3. `npx vitest run apps/provider/lib/native/camera.test.ts`
4. `node tests/e2e-provider-apk/run-all.mjs` (All 48 tests pass)
5. `cd apps\provider\android; .\gradlew.bat compileDebugJavaWithJavac` (BUILD SUCCESSFUL, remember BypassSandbox: true if Gradle daemon fails)
