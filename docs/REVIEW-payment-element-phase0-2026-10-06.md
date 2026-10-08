# Payment Element rollout — Phase 0 findings (2026-10-06)

Branch: `stripe-payment-module-debayan` (1 commit ahead of `main`: `9191376`).
Audited against `PLAN: Add UK-friendly payment methods`.

## Verdict

The branch already implements Phases 1–6 of the plan (vanilla Stripe.js, shared module,
booking + retry migration, webhook `processing` + failed→succeeded heal, CSP, e2e C1 swap,
docs). One blocker, several unverified items.

## Blocker

- **Typecheck fails.** `packages/integrations/src/stripe/client.ts:27` pins
  `apiVersion: '2026-07-29.dahlia'` with a comment claiming the installed SDK requires it.
  At review time, that literal was older than the one required by installed
  `stripe@22.6.2`, causing TS2322 in both `integrations` and `customer`.
  The fix was to restore the SDK-aligned pin from `main`; Plan §2 also stated the
  wrong version. As of 2026-10-08, the Node SDK is `stripe@23.0.0` and the pin is
  `2026-09-30.endive`. The Deno payment-release function is upgraded separately.

## Verified (green)

- Unit: `stripe-payment-ui.test.ts`, `pay/route.test.ts`, `webhook/route.test.ts` — 24/24 pass
  (`pnpm exec vitest run stripe-payment-ui pay/route.test stripe/webhook/route.test` from root).
- Lint: 0 errors on all touched customer files (38 pre-existing `any` warnings).
- Typecheck: only the apiVersion error above; UI code is clean.
- Vanilla vs React: vanilla, no new dependency (`@stripe/react-stripe-js` not installed). Correct call.
- `getStripe()` lazy loader kept.
- `automatic_payment_methods: { enabled: true }` kept; no `payment_method_types` added.
- Cash path untouched.
- Tips (`rating-prompt.tsx`) deliberately left on Card Element (Connect destination charge, §6.1).
- Return URL: `/bookings/{id}`; `booking-detail.tsx` strips `payment_intent*` / `redirect_status`
  params and reconciles via `POST /api/bookings/[id]/pay` — server truth, not the query string.
- `/pay` answers `{ status: 'processing' }` with no secret while an async rail is in flight (§6.4
  double-charge guard). Reuses a `requires_payment_method` intent after a failed wallet attempt.
- Webhook: `payment_intent.succeeded` now heals a `failed` row (same intent retried); never
  regresses `succeeded`/`refunded`. `payment_intent.processing` acknowledged, row stays `pending`
  so payout gating (`succeeded` only) and admin assignment are unaffected.
- CSP adds `https://*.js.stripe.com` (script) and `link.com` origins (connect/frame).

## Fixed on this branch after Phase 0 (2026-10-06)

- apiVersion restored to the stripe 22 SDK-aligned literal — typecheck green (`d91daa9`).
  Superseded on 2026-10-08 by stripe 23 + `2026-09-30.endive` (Node only).
- **Express Checkout never showed**: Stripe reports availability as an object
  (`{ applePay, googlePay, link, … }`), the module checked `Array.isArray` → always "none".
  Now listens to `availablepaymentmethodschange` with `ready.availablePaymentMethods` as a
  deprecated fallback; element is no longer torn down when nothing is available.
- Funnel split by method (§7.3): `booking.created.payment_method`, `payment.succeeded.method`
  (apple_pay / google_pay / card / link …) via one charge retrieve in the webhook.
- `PRODUCT.md` payment copy (§7.4).
- Flag-removal ticket: https://github.com/Itinerant18/Urban-assist/issues/170
- §6.5 amount drift: closed. `booking-service.ts` applies wallet then creates the intent for
  `total − wallet` in the same call; `/pay` reuses `payments.amount_pence`; cancel gives the
  wallet back. No path changes the amount after intent creation.
- §5 CSP report-only: already the case — `tooling/security-headers.js` emits
  `Content-Security-Policy-Report-Only` with `report-uri /api/csp-report`. Nothing to do
  except watch reports after the first flag-on deploy.

## Stripe test-mode account state (read via API, 2026-10-06)

- Payment method configuration "Default": **card, apple_pay, link ON; google_pay OFF**.
  Also ON and GBP-eligible: **klarna, amazon_pay** (plan §3 says no BNPL in release 1 — these
  will appear in the Payment Element unless turned off). Many non-GBP methods ON but
  currency-gated (affirm, cashapp, blik, eps, pix, …) — harmless, won't render for GBP.
- **Zero webhook endpoints** in test mode. The `payment_intent.processing` /
  `payment_failed` branches are untestable until an endpoint exists with those events enabled.
- **Zero Apple Pay domains** registered.

## Not done / unverified (plan items still open)

Owner actions (Stripe Dashboard / test mode):
1. Turn **google_pay ON**; turn **klarna + amazon_pay OFF** for release 1 (§3, §7.2).
2. Create the test-mode webhook endpoint for the customer app with `payment_intent.succeeded`,
   `payment_intent.payment_failed`, `payment_intent.processing`, `charge.refunded`,
   `charge.dispute.created`, `charge.dispute.closed`; set `STRIPE_WEBHOOK_SECRET`.
3. Register the customer-app hostname(s) for Apple Pay (runbook step already written).

Still unverified:
4. **Perf baseline** (§6.7): no before/after bundle measurement. Stripe.js stays lazy, so risk is low.
5. **E2E**: not run locally (needs local stack + `NEXT_PUBLIC_PAYMENT_ELEMENT=1` at build AND test
   time). Test matrix in §Phase 6 (3DS, decline, redirect return, webhook race) is manual-only.
6. Stripe docs re-check (§Phase 0.3): done for `expressCheckout` events and Payment Element
   `change` (found the availability bug above). `confirmPayment({ elements, confirmParams,
   redirect: 'if_required' })` matches docs. The `as never` casts around `expressCheckout`
   remain and would hide future type drift.
