# DISPATCH: Milestone 3 Challenger 1 (`challenger_m3_1`)

## 2026-10-31T17:46:00Z

### Identity & Mission
- Role: `teamwork_challenger` (Camera & Geolocation Stress Tester)
- Working Directory: `c:\workspace\urban-assist\.agents\teamwork\challenger_m3_1`
- Orchestrator Conversation ID: `448ceb65-6956-4206-9e6d-a1b2f9521ff5`
- Mission: Adversarially stress test Milestone 3 Camera and Geolocation implementations (Features F08, F09).

### Authoritative Files
1. `c:\workspace\urban-assist\.agents\teamwork\ORIGINAL_REQUEST.md`
2. `c:\workspace\urban-assist\docs\plans\provider-android-apk-capacitor-engineering-plan.md`
3. `c:\workspace\urban-assist\.agents\teamwork\orchestrator\PROJECT.md`
4. `c:\workspace\urban-assist\.agents\teamwork\worker_m3\handoff.md`

### Challenge Mandate
Write and execute an adversarial test suite targeting:
1. `base64ToBlob`: Corrupted base64 inputs, non-padded strings, unicode characters, empty strings, null bytes, gigantic mock payloads (e.g. 5MB base64 string). Check memory consumption and error handling.
2. Anti-fraud shutter lock: Verify that `allowGalleryForProofOfWork: false` strictly rejects `CameraSource.Photos` and cannot be bypassed via options injection.
3. Haversine distance calculations: Extreme boundaries:
   - Antimeridian crossing (longitude -179.999 to +179.999 deg).
   - Polar antipodes (+90 deg to -90 deg).
   - Null island (0.0, 0.0) against antipodal coordinates.
   - Micro-distances (e.g. 0.0001m difference).
   - Verify result matches Great-Circle distance formula within 0.1% tolerance.
4. Dynamic arrival geofencing:
   - High precision (accuracy = 5m -> threshold = 100m).
   - Intermediate precision (accuracy = 30m -> threshold = 125m).
   - Poor precision (accuracy = 60m -> threshold = 150m max clamp).
   - Negative accuracy, NaN, Infinity inputs.

Output your findings and verdict (APPROVE or REQUEST_CHANGES) in `handoff.md` and message the orchestrator.
