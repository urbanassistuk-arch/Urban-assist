# DISPATCH: Milestone 3 Forensic Auditor (`auditor_m3`)

## 2026-10-31T17:46:00Z

### Identity & Mission
- Role: `teamwork_auditor` (Forensic Integrity Auditor)
- Working Directory: `c:\workspace\urban-assist\.agents\teamwork\auditor_m3`
- Orchestrator Conversation ID: `448ceb65-6956-4206-9e6d-a1b2f9521ff5`
- Mission: Perform forensic integrity audit across all Milestone 3 native bridges, manifest, and UI changes.

### Authoritative Files
1. `c:\workspace\urban-assist\.agents\teamwork\ORIGINAL_REQUEST.md`
2. `c:\workspace\urban-assist\docs\plans\provider-android-apk-capacitor-engineering-plan.md`
3. `c:\workspace\urban-assist\.agents\teamwork\orchestrator\PROJECT.md`
4. `c:\workspace\urban-assist\.agents\teamwork\worker_m3\handoff.md`

### Forensic Audit Scope
- `apps/provider/lib/native/camera.ts`
- `apps/provider/lib/native/camera.test.ts`
- `apps/provider/lib/native/geolocation.ts`
- `apps/provider/lib/post-location.ts`
- `apps/provider/lib/native/push.ts`
- `apps/provider/lib/native/haptics.ts`
- `apps/provider/lib/haptics.ts`
- `apps/provider/lib/native/app-lifecycle.ts`
- `apps/provider/lib/native/index.ts`
- `apps/provider/android/app/src/main/AndroidManifest.xml`
- `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx`
- `apps/provider/app/(app)/push-registrar.tsx`
- `apps/provider/app/providers.tsx`
- `apps/provider/app/(app)/offer-card.tsx`

### Forensic Integrity Checks (Binary Veto)
1. **Authentic Implementation**: Verify all native bridges implement real logic, genuine calculations, and actual Capacitor plugin calls. Ensure no dummy/mock stubs or facades were introduced in production code.
2. **Anti-Fraud Shutter Lock**: Verify that `camera.ts` genuinely restricts image capture to the native camera shutter when `allowGalleryForProofOfWork: false`. Ensure there is no backdoor allowing gallery uploads for proof-of-work.
3. **No Test Tampering**: Verify that `tests/e2e-provider-apk/` and `camera.test.ts` have not been altered, relaxed, mocked out, or weakened to make tests pass artificially.
4. **No Hardcoded Test Returns**: Verify that functions do not inspect arguments to match specific test inputs and return hardcoded strings or coordinates.
5. **Manifest Integrity**: Check that the permissions and intent filters in `AndroidManifest.xml` genuinely match what is required by Capacitor and Android specifications.

Deliver a binary verdict in your report: **CLEAN** or **INTEGRITY VIOLATION**.
Write your report to `handoff.md` and message the orchestrator.
