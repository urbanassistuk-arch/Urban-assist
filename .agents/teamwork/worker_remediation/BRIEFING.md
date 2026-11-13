# BRIEFING — 2026-10-31T11:15:00Z

## Mission
Remediate and refine `docs/plans/provider-android-apk-capacitor-engineering-plan.md` by applying exact, surgical fixes identified during adversarial review.

## 🔒 My Identity
- Archetype: worker
- Roles: implementer, qa, specialist
- Working directory: c:\workspace\urban-assist\.agents\teamwork\worker_remediation
- Original parent: fddf4948-f5d2-459b-9c37-671ead2a5988
- Milestone: Remediation and Final Plan Hardening

## 🔒 Key Constraints
- Own exclusively `docs/plans/provider-android-apk-capacitor-engineering-plan.md` and metadata in `.agents/teamwork/worker_remediation/`.
- No dummy or facade implementations; adhere strictly to the integrity mandate.
- Preserve 100% of existing thoroughness, tables, ASCII diagrams, and formatting.
- Address all 7 specific surgical items:
  1. Section 6.3 build.gradle manifestPlaceholders + google-services defensive check + file placement docs.
  2. Section 4.1 camera.ts Base64/DataUrl conversion to in-memory Blob avoiding Mixed Content/CORS.
  3. Section 2.4 offline.html retry action re-navigating to remote origin.
  4. Section 2.1 cap:build:release script setting CAPACITOR_ENV=production.
  5. Section 6.1 build-tools PATH export.
  6. Section 3.3 providers.tsx redirecting from /login to / on native session rehydration.
  7. Section 1.2 route handler count clarification (27 in apps/provider, 91 across monorepo).
- Plus 3 additional fine-tuning items from Challenger 1:
  8. Section 4.4 push.ts: Attach all listeners before invoking PushNotifications.register() + add registrationError.
  9. Section 4.2 camera.ts: Pass options.quality dynamically to compressImage.
  10. Section 4.3 geolocation.ts: Export calculateHaversineDistance helper.

## Current Parent
- Conversation ID: fddf4948-f5d2-459b-9c37-671ead2a5988
- Updated: 2026-10-31T11:15:00Z

## Task Summary
- **What to build**: Surgical fixes to `docs/plans/provider-android-apk-capacitor-engineering-plan.md` based on Reviewer 1 and Challenger 1 & 2 findings.
- **Success criteria**: All items fixed cleanly, accurately, with zero regression or loss of depth.
- **Interface contracts**: Master project scope in `orchestrator/PROJECT.md`, original request in `ORIGINAL_REQUEST.md`.
- **Code layout**: Markdown engineering plan in `docs/plans/`.

## Key Decisions Made
- Replaced WebView local fetch of `photo.webPath` with `CameraResultType.Base64` and an in-memory `base64ToBlob` decoder. This completely avoids the Chromium Mixed Content block on HTTPS Hosted Shell.
- Replaced `window.location.reload()` in `offline.html` with explicit navigation to `targetUrl` (`https://pro.urbanassist.co.uk`) and an `online` window event listener, resolving the infinite local reload loop.
- Added `manifestPlaceholders = [cleartextTrafficPermitted: "true"]` in debug and `"false"` in release inside `app/build.gradle` to satisfy Android Manifest Merger.
- Added defensive check `if (file("google-services.json").exists())` in Gradle and documented offline/local stub configuration.
- Injected `CAPACITOR_ENV=production` in `cap:build:release` to prevent baking emulator URLs into release builds.

## Artifact Index
- `docs/plans/provider-android-apk-capacitor-engineering-plan.md` — Remediated and hardened engineering plan
- `.agents/teamwork/worker_remediation/progress.md` — Liveness and progress tracker
- `.agents/teamwork/worker_remediation/handoff.md` — 5-component handoff report

## Change Tracker
- **Files modified**: `docs/plans/provider-android-apk-capacitor-engineering-plan.md` (60,322 bytes, 1,355 lines)
- **Build status**: Complete & verified
- **Pending issues**: None

## Quality Status
- **Build/test result**: All 10 remediation items applied and verified
- **Lint status**: Markdown syntax and structure preserved
- **Tests added/modified**: Acceptance test criteria TC-01 to TC-13 intact

## Loaded Skills
- None
