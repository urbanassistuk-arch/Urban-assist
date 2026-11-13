# BRIEFING — 2026-11-02T15:20:00Z

## Mission
Investigate Milestone 3 (P1b Features 12 & 15: Offer Acceptance, Locking, Expiration Suppression, Non-Queued Auth/KYC) and produce a detailed blueprint and handoff for the worker.

## 🔒 My Identity
- Archetype: explorer
- Roles: Read-only investigation: analyze problems, synthesize findings, produce structured reports
- Working directory: c:\workspace\urban-assist\.agents\teamwork\explorer_m3_1
- Original parent: 448ceb65-6956-4206-9e6d-a1b2f9521ff5
- Milestone: M3 Feature F08
- Archetype: explorer
- Roles: Read-only investigation: analyze problems, synthesize findings, produce structured reports
- Working directory: c:\workspace\urban-assist\.agents\teamwork\explorer_m3_1
- Original parent: dcb6c22c-0a16-4de2-bebf-94eebe6e2110
- Milestone: M3 (P1b Features 12 & 15)

## 🔒 Key Constraints
- Read-only investigation — do NOT implement directly in source code
- Live camera shutter enforcement: images must be captured directly via CameraSource.Camera, avoiding file picker / gallery fraud for job completion proofs and technician KYC
- Web / desktop fallback to input type file accept="image/*" capture="environment"
- Blob compression: max dimension 1600px, quality 80%, file size <= 1.2MB
- Exact interfaces: NativeCaptureOptions, captureNativeImage, isCameraAvailable
- Read-only investigation — do NOT implement directly in source code
- Feature 12: Offer acceptance idempotency, per-offer locking with 10s grace on stale offers, duplicate success if already won by provider, client suppressing /expire while accept is in-flight.
- Feature 15: Verification that OTP login and KYC/avatar uploads are NOT queued offline (timeout/retry only).

## Current Parent
- Conversation ID: dcb6c22c-0a16-4de2-bebf-94eebe6e2110
- Updated: 2026-11-02T09:37:40Z

## Investigation State
- **Explored paths**:
  - `packages/domain/src/matching/services/matching-engine.ts`
  - `packages/domain/src/matching/matching-engine.test.ts`
  - `apps/provider/app/api/offers/[id]/route.ts` & `route.test.ts`
  - `apps/provider/app/api/offers/[id]/expire/route.ts` & `route.test.ts`
  - `apps/provider/app/(app)/offer-card.tsx` & `apps/provider/lib/offer-card.test.tsx`
  - `apps/provider/app/(app)/offers/[id]/offer-detail.tsx`
  - `apps/provider/app/(app)/offers/offers-list.tsx`
  - `packages/integrations/src/redis/keys.ts` & `cache.ts`
  - `apps/provider/lib/net.ts`
  - `apps/provider/lib/outbox.ts`
  - `apps/provider/app/login/login-form.tsx`
  - `apps/provider/components/onboarding-client.tsx`
  - `apps/provider/app/(app)/account/account-client.tsx`
  - `apps/provider/app/api/kyc/verify/route.ts`
  - `tests/e2e-provider-apk/support/contracts.ts`, `fixtures.ts`
  - `tests/e2e-provider-apk/tier1-features.spec.ts`, `tier2-boundaries.spec.ts`, `tier4-scenarios.spec.ts`
- **Key findings**:
  - `respondToOffer` locks `lock:offer:${offerId}` but throws `offer_no_longer_pending` when an already-won offer is retried with `accept: true`, failing duplicate idempotency.
  - `respondToOffer` assumes any `!assigned` return from `claim_booking_for_provider` means another provider won the race, whereas a retry when the booking is already claimed by the same provider returns 0 rows; the current code incorrectly marks the offer as expired with `taken_by_other`.
  - `respondToOffer` does not enforce the 10s grace period for accepts past `responds_by + 10_000ms`.
  - `expireOfferIfStale` neither acquires `lock:offer:${offerId}` nor enforces the 10s grace period (expires immediately when `now > responds_by`).
  - `OfferCard` countdown timer does not suppress `/expire` if `busy === 'accept'` or accept request is in-flight when `left === 0`.
  - Verified OTP login (`login-form.tsx`), KYC documents (`onboarding-client.tsx`), and avatar/profile (`account-client.tsx`) are completely unqueued and rely purely on direct network calls with timeout/retry.
  - Outbox currently permits only `status` and `complete` actions; explicit type guards should be added to reject `otp_login` and `kyc_upload`.
- **Unexplored areas**: None. All requirements for Features 12 and 15 have been fully investigated and verified.

## Key Decisions Made
- Formulated concrete blueprints for `matching-engine.ts`, `route.ts`, `offer-card.tsx`, and `outbox.ts` with exact line numbers and replacement snippets.

## Artifact Index
- .agents/teamwork/explorer_m3_1/progress.md — Liveness heartbeat and investigation progress
- .agents/teamwork/explorer_m3_1/DISPATCH.md — Incoming message audit trail
- .agents/teamwork/explorer_m3_1/handoff.md — Final 5-component handoff report
