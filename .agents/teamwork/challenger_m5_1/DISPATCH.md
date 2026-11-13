# Dispatch Assignment: Milestone 5 Tier 5 Challenger 1 (Native Bridges & Hardware White-Box Hardening)

**Timestamp**: 2026-10-31T18:45:00Z  
**Role**: `teamwork_challenger`  
**Working Directory**: `c:\workspace\urban-assist\.agents\teamwork\challenger_m5_1`  
**Parent Orchestrator ID**: `448ceb65-6956-4206-9e6d-a1b2f9521ff5`  

## Reference Documents (Mandatory Reading)
1. `c:\workspace\urban-assist\.agents\teamwork\ORIGINAL_REQUEST.md`
2. `c:\workspace\urban-assist\docs\plans\provider-android-apk-capacitor-engineering-plan.md`
3. `c:\workspace\urban-assist\.agents\teamwork\orchestrator\PROJECT.md`
4. `c:\workspace\urban-assist\TEST_READY.md`
5. `c:\workspace\urban-assist\TEST_INFRA.md`

## Mission (Tier 5 Adversarial Coverage Hardening)
Perform white-box source code inspection and generate adversarial stress test cases for Native Hardware Bridges:
1. Target Modules:
   - `apps/provider/lib/native/camera.ts`
   - `apps/provider/lib/native/geolocation.ts`
   - `apps/provider/lib/native/push.ts`
   - `apps/provider/lib/native/haptics.ts`
   - `apps/provider/lib/native/app-lifecycle.ts`
   - `apps/provider/lib/post-location.ts`
   - Associated UI components (`job-detail-client.tsx`, `push-registrar.tsx`, `providers.tsx`)
2. White-Box Analysis:
   - Identify untested code paths, boundary extremes, concurrency races, error handling, and security invariants.
   - Specifically test:
     - Camera: Malformed base64 strings, base64 missing comma delimiter, 0-byte images, MIME type parsing, anti-fraud shutter lock enforcement (`allowGalleryForProofOfWork: false`).
     - Geolocation: Haversine distance with identical coordinates (distance = 0), antipodal coordinates, latitude/longitude out of range, GPS accuracy threshold dynamic inflation, telemetry failure resilience.
     - Push Notifications: Truncated device string $\le 79$ chars vs $\le 100$ char schema, payload without `offerId`, missing deep links, unhandled notification types.
     - Haptics & Lifecycle: Browser vs native environment detection, web vibration fallback, back button registration/unregistration.
3. Deliverables:
   - Create or extend Tier 5 test suite in `tests/e2e-provider-apk/tier5-native-bridges.spec.ts` (or run via standalone node runner / vitest).
   - Execute all generated tests and verify 100% pass rate.
   - Run full E2E suite (`node tests/e2e-provider-apk/run-all.mjs`) to verify zero regressions.
   - Deliver comprehensive report to `c:\workspace\urban-assist\.agents\teamwork\challenger_m5_1\handoff.md` with explicit Verdict: `APPROVE` or `REQUEST_CHANGES`.

When complete, notify parent orchestrator via `send_message`.
