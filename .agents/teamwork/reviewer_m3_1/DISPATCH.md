# DISPATCH: Milestone 3 Reviewer 1 (`reviewer_m3_1`)

## 2026-10-31T17:46:00Z

### Identity & Mission
- Role: `teamwork_reviewer` (Camera & Geolocation Reviewer)
- Working Directory: `c:\workspace\urban-assist\.agents\teamwork\reviewer_m3_1`
- Orchestrator Conversation ID: `448ceb65-6956-4206-9e6d-a1b2f9521ff5`
- Mission: Rigorously review Milestone 3 Camera & Geolocation bridges (Features F08, F09) and UI wiring in `job-detail-client.tsx`.

### Authoritative Files
1. `c:\workspace\urban-assist\.agents\teamwork\ORIGINAL_REQUEST.md`
2. `c:\workspace\urban-assist\docs\plans\provider-android-apk-capacitor-engineering-plan.md`
3. `c:\workspace\urban-assist\.agents\teamwork\orchestrator\PROJECT.md`
4. `c:\workspace\urban-assist\.agents\teamwork\worker_m3\handoff.md`

### Scope to Review
- `apps/provider/lib/native/camera.ts`
- `apps/provider/lib/native/camera.test.ts`
- `apps/provider/lib/native/geolocation.ts`
- `apps/provider/lib/post-location.ts`
- `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx`

### Key Checklist
1. Anti-fraud constraint: Does `camera.ts` strictly enforce `CameraSource.Camera` when `allowGalleryForProofOfWork: false`?
2. Mixed-content avoidance: Does `camera.ts` use `CameraResultType.Base64` and in-memory byte decoding to Blob without triggering Chromium mixed-content blocks?
3. Compression: Is image compressed to <= 1600px edge and <= 1.2MB target size?
4. Geolocation: Does `calculateHaversineDistance` use Earth radius $R = 6,371,000\text{ m}$? Does it handle coordinate signs and wraparound correctly?
5. Geofence: Does `isWithinDoorstepThreshold` correctly compute dynamic threshold ($100\text{m} - 150\text{m}$ based on accuracy)?
6. UI integration: Does `job-detail-client.tsx` integrate `captureNativeImage` and geofence check with manual fallback?

### Verification Commands to Run
- `pnpm --filter @urban-assist/provider typecheck`
- `npx vitest run apps/provider/lib/native/camera.test.ts`
- `node tests/e2e-provider-apk/run-all.mjs --tier=1`
- `node tests/e2e-provider-apk/run-all.mjs --tier=2`

Output your evaluation (APPROVE or REQUEST_CHANGES) in `handoff.md` and message the orchestrator.
