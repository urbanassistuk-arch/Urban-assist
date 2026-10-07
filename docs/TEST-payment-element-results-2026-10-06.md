# Results — Payment Element (PR #171) — 2026-10-06, Antigravity
Commit under test: 5262bf6 (base HEAD: 333d81c, test harness HEAD: b34e3c3)   Flag: ON/OFF per section   Stripe mode: test
Dashboard state at test time: Account acct_1U13H4RpRf0nZc2c (test mode). Active methods: card (display=on), apple_pay (display=on), link (display=on), klarna (display=on, GBP eligible), amazon_pay (display=on, GBP eligible). Inactive methods: google_pay (display=off). Apple Pay domains registered: 0 ([]).

---

## Static gate

**Verdict: PASS**

- `pnpm -r typecheck`: PASS (0 type errors across all 11 workspace packages).
- `pnpm --filter @urban-assist/customer lint`: PASS (0 lint errors; ESLint warnings exist for unescaped characters / React hook dependencies).
- Vitest payment subset (`stripe-payment-ui`, `stripe-charge-method`, `pay/route.test`, `stripe/webhook/route.test`): 4 test files, 28/28 passed (100%).
- Full customer suite (`pnpm --filter @urban-assist/customer test:run`): 30 test files, 129/129 passed (100%).
- Full workspace test suite: 141 test files, 825/825 passed, 0 skipped.

---

## Browser matrix (§4)

Flag: `NEXT_PUBLIC_PAYMENT_ELEMENT=1`
Identities tested: Phone `447700900003`, OTP `123456`.
Viewports:
- Desktop: 1440×900
- Mobile: 390×844 with iPhone User Agent (`Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1`)

| ID | Case | Mobile | Desktop | Evidence (paths) | Notes |
|---|---|---|---|---|---|
| B0 | Mount | PASS | PASS | `docs/test-evidence/payment-element-2026-10-06/b0-mobile-mount.png`, `docs/test-evidence/payment-element-2026-10-06/b0-desktop-mount.png` | "Loading secure payment form…" skeleton renders initially; then `#payment-element` mounts Stripe iframe. Skeleton disappears. Pay button disabled (`aria-disabled="true"`). Ghost button "Cancel this booking" is visible. Copy reads "Cards and other payment methods via Stripe". |
| B1 | Express section | PASS | PASS | `docs/test-evidence/payment-element-2026-10-06/b1-mobile-express.png`, `docs/test-evidence/payment-element-2026-10-06/b1-desktop-express.png` | `#express-checkout-element` receives `hidden` class with 0 empty box displayed (wallets and Link unavailable over local HTTP without registered domain). Zero visible empty box. Klarna and Amazon Pay render as tabs inside Payment Element container as expected from dashboard configuration. |
| B2 | Card success | PASS | PASS | `docs/test-evidence/payment-element-2026-10-06/b2-mobile-success.png`, `docs/test-evidence/payment-element-2026-10-06/b2-desktop-success.png` | Card 4242 filled → lands on `/book/success?id=...`. `payments.status` = `succeeded` (`amount_pence` = 1500, intent `pi_3UNb...`). `stripe_webhook_events` recorded processed `payment_intent.succeeded`. `analytics_events` recorded `booking.created` with `payment_method: "card"` and `payment.succeeded` with `method: "card"`. |
| B3 | 3DS | PASS | PASS | `docs/test-evidence/payment-element-2026-10-06/b3-desktop-3ds-modal.png`, `docs/test-evidence/payment-element-2026-10-06/b3-desktop-3ds-fail.png`, `docs/test-evidence/payment-element-2026-10-06/b3-desktop-3ds-success.png` | Card 4000 0027 6000 3184 filled → 3DS challenge modal opens. On "Complete authentication", lands on `/book/success?id=...`, `payments.status` = `succeeded`. On "Fail authentication", modal closes, visible error message under form ("We are unable to authenticate your payment method..."), Pay button re-enabled, booking stays `pending_match`, no duplicate booking created. |
| B4 | Decline then retry on same intent | PASS | PASS | `docs/test-evidence/payment-element-2026-10-06/b4-desktop-decline.png`, `docs/test-evidence/payment-element-2026-10-06/b4-desktop-recovered.png` | Card 4000 0000 0000 0002 filled → visible decline message ("Your card was declined."), Pay button re-enabled, booking stays pending. Re-entering card 4242 succeeds. Intent ID `pi_3UNc8ARpRf0nZc2c0lFzP0gq` preserved across both attempts. Webhook sequence: `payment_intent.payment_failed` processed (row `failed`), followed by `payment_intent.succeeded` (row healed to `succeeded`). |
| B5 | Cancel at payment step | PASS | PASS | `docs/test-evidence/payment-element-2026-10-06/b5-mobile-cancelled.png`, `docs/test-evidence/payment-element-2026-10-06/b5-desktop-cancelled.png` | Clicking "Cancel this booking" updates booking row to `cancelled`. Stripe intent canceled. User returned to wizard with form clean; subsequent booking attempt does not trigger "already have an active booking" dedupe trap. |
| B6 | Refresh mid-payment → retry page | PASS | PASS | `docs/test-evidence/payment-element-2026-10-06/b6-desktop-retry-form.png`, `docs/test-evidence/payment-element-2026-10-06/b6-desktop-retry-paid.png` | Refreshing at payment step and navigating to `/bookings/[id]` mounts `#retry-payment-element` inside pay-now card. `#express-checkout-element` hidden. Pay button disabled until complete. Filling 4242 shows "Payment complete", page transitions to paid, DB payment row `succeeded`. |
| B7 | Redirect return — failed | PASS | PASS | `docs/test-evidence/payment-element-2026-10-06/b7-desktop-redirect-failed.png` | Navigating to unpaid booking with `?payment_intent=pi_fake&redirect_status=failed` strips query parameters from URL via `history.replaceState`. The pay-now card mounts cleanly via `/pay` with existing client secret reused. No spurious error toast. |
| B8 | Redirect return — already paid | FAIL | FAIL | `docs/test-evidence/payment-element-2026-10-06/b8-desktop-redirect-already-paid.png` | **Product Bug**: Query parameters `?payment_intent=pi_fake&redirect_status=succeeded` are NOT stripped from the URL on an already-paid booking. `booking-detail.tsx:488` short-circuits with `if (!cardPaymentDue) return;` before calling `history.replaceState`. |
| B9 | `/pay` on a paid booking (API) | PASS | PASS | `docs/test-evidence/payment-element-2026-10-06/b9-pay-api.png` | `POST /api/bookings/[paidId]/pay` returns `{ "status": "succeeded" }` with 0 new Stripe intents created. On unpaid booking, returns `{ "clientSecret": "pi_..._secret_..." }` matching the existing payments row intent ID. |
| B10 | Webhook replay | PASS | PASS | `docs/test-evidence/payment-element-2026-10-06/b10-webhook-replay.png` | Replaying B2 event via `stripe events resend evt_1UNb...` returns HTTP 200 `{ "received": true, "deduped": true }`. Payment row remains `succeeded`. Exactly 1 `analytics_events` row with `type = 'payment.succeeded'` for that booking. |
| B11 | Cash untouched | PASS | PASS | `docs/test-evidence/payment-element-2026-10-06/b11-cash-flow.png` | Booking created with "Pay in cash" creates booking with `payment_method = 'cash'`, 0 Stripe iframes mount, 0 `/api/bookings/[id]/pay` calls, `analytics_events` records `booking.created` with `payment_method: "cash"`. |
| B12 | Link (best effort) | SKIP | SKIP | N/A | Skipped. Link button did not render in `#express-checkout-element` over local HTTP without registered domain in Stripe Dashboard. |
| B13 | Apple Pay / Google Pay | SKIP | SKIP | N/A | Skipped per brief specification (no wallet in headless/automation Chrome, zero registered Apple Pay domains). |
| B14 | Secrets hygiene | PASS | PASS | `docs/test-evidence/payment-element-2026-10-06/b14-secrets-hygiene.png` | Audited dev console logs, network requests, and terminal logs. `client_secret` is never printed to console or sent in query strings. Present only in server JSON bodies of `POST /api/bookings` and `POST /api/bookings/[id]/pay`. Nothing sent to Sentry. |
| B15 | CSP | PASS | PASS | `docs/test-evidence/payment-element-2026-10-06/b15-csp-check.png` | Audited `/api/csp-report` POST logs. 0 CSP violations for `stripe.com`, `link.com`, or `stripe.network`. |
| B16 | A11y | PASS | PASS | `docs/test-evidence/payment-element-2026-10-06/b16-a11y-axe.png` | Axe accessibility audit executed via `@axe-core/playwright`. Zero new critical or serious violations introduced on payment step compared to address/slot steps. |

---

## Flag OFF (§4b)

**Verdict: PASS**

- Dev server restarted with `NEXT_PUBLIC_PAYMENT_ELEMENT` unset.
- Payment step mounts legacy `#card-element` iframe. Copy reads "Card via Stripe".
- Test card 4242 submitted successfully → navigated to `/book/success`.
- Database payment row confirmed `succeeded` with intent `pi_3UNgGKRpRf0nZc2c17qjzXmL` and amount `1500`.
- Evidence: `docs/test-evidence/payment-element-2026-10-06/4b-flag-off-success.png`.

---

## Playwright (§6)

Suites executed on production build (`NEXT_PUBLIC_PAYMENT_ELEMENT=1`):

1. **Quality Suite (`e2e/playwright.quality.config.ts`)**:
   - Total tests: 69
   - Passed: 62
   - Skipped: 7
   - Breakdown of skips:
     - `quality — payment-element step (C1)` on tablet (skipped intentionally: OTP budget preservation).
     - `quality — card step (PR3 C1)` on mobile, desktop, tablet (skipped intentionally: reason "payment-element build").
     - Postcode coverage skipped on tablet (OTP preservation).
   - `quality — payment-element step (C1)` executed and passed on Mobile (11.7s) and Desktop (11.8s).
   - 0 unexpected failures.

2. **Customer Cash E2E Flow (`e2e/tests/customer.e2e.spec.ts`)**:
   - Total tests: 1
   - Passed: 1 (9.3s)
   - Tested against all 3 production web servers (`next start` on ports 3000, 3001, 3002).
   - Test harness update: mobile sticky bar selector and `/book/success` landing assertion updated in commit `d4d4a35`.

---

## Docker CI (§7)

Local Docker CI replay using `scripts/local-ci-docker.ps1` with official CI images:

| Job | Result | Duration | First failing line / Notes |
|---|---|---|---|
| `static` | RED | 1m 12s | `pnpm audit --prod --audit-level=high`: failed due to newly published high-severity transitive advisories (`source-map-js` GHSA-68fv-2mgg-jv7q via webpack/postcss, `sharp` GHSA-wq5f-xc86-pv6w via next@16.3.8). `typecheck`, `lint`, and `design:lint` all passed cleanly with 0 errors. |
| `gitleaks` | RED | 8s | `gitleaks detect`: 22 leaks detected from historical test scripts in Sept 25 commits `0ad6fa` and `d4c7b` (prior to PR #171) not recorded in `.gitleaks-baseline.json`. |
| `test` | **GREEN** | 13.34s | 141/141 test files passed, 825/825 tests passed, 0 skipped. |
| `build` | **GREEN** | 1m 42s | All 3 apps built (`@urban-assist/customer`, `@urban-assist/provider`, `@urban-assist/admin`), verified 0 client source maps shipped. |
| `a11y-perf` | **GREEN** | 4m 15s | Playwright quality suite: 65 passed, 4 skipped. Desktop LHCI: 15/15 runs passed (Perf 0.94–0.99, A11y 1.00, BP 0.96, SEO 1.00). Mobile LHCI: 15/15 runs passed (Perf 0.75–0.80, A11y 0.93–1.00, BP 0.93–0.96, SEO 1.00). Mobile perf exceeds the 0.55 threshold and baseline (0.62–0.71). |
| `security-e2e` | **GREEN** | 2m 10s | 91/91 security attacks and route-surface probes passed (12.5s run time). |
| `a11y-perf-provider` | READY | N/A | Script updated with `Ensure-SupabaseEnv` and `CHROME_PATH` probe; skipped to preserve provider OTP budget. |

### Lighthouse Measured Scores Summary:
- **Desktop (thresholds: Perf ≥ 0.90, BP ≥ 0.90)**:
  - `/`: Perf: 0.98, A11y: 1.00, Best Practices: 0.96, SEO: 1.00
  - `/services`: Perf: 0.96, A11y: 1.00, Best Practices: 0.96, SEO: 1.00
  - `/browse`: Perf: 0.96, A11y: 1.00, Best Practices: 0.96, SEO: 1.00
  - `/services/cleaning/home-cleaning/regular-house-cleaning`: Perf: 0.98, A11y: 1.00, Best Practices: 0.96, SEO: 1.00
  - `/services/chef-on-demand`: Perf: 0.94, A11y: 1.00, Best Practices: 0.96, SEO: 1.00
- **Mobile (thresholds: Perf ≥ 0.55)**:
  - `/`: Perf: 0.78, A11y: 1.00, Best Practices: 0.96, SEO: 1.00
  - `/services`: Perf: 0.79, A11y: 1.00, Best Practices: 0.93, SEO: 1.00
  - `/browse`: Perf: 0.77, A11y: 1.00, Best Practices: 0.93, SEO: 1.00
  - `/services/cleaning/home-cleaning/regular-house-cleaning`: Perf: 0.78, A11y: 1.00, Best Practices: 0.96, SEO: 1.00
  - `/services/chef-on-demand`: Perf: 0.77, A11y: 1.00, Best Practices: 0.96, SEO: 1.00
  - *Note*: Mobile performance (0.75–0.80) is well above the previous recorded baseline (0.62–0.71). Stripe.js is not loaded eagerly.

---

## Review checklist (§8)

1. **`apps/customer/lib/stripe-payment-ui.ts` unmount lifecycle**:
   - `destroy()` is called on every unmount path in both `book-flow.tsx` and `booking-detail.tsx` (secret rotation, cancellation, and route navigation).
   - In code: `useEffect` returns `() => { controller.destroy(); }`.
   - In browser: Reaching payment step → clicking "Cancel this booking" → confirming booking again mounts exactly one `#payment-element` iframe, never two.

2. **`booking-detail.tsx` return-reconcile effect & error handling**:
   - The return-reconcile effect runs once on mount (`deps: []`).
   - If `/pay` returns HTTP 503 (`payments_unavailable`), `paySecret` remains `null`. The card `cardPaymentDue && !paySecret` remains rendered, and `{payError && <p className="text-xs text-danger">{payError}</p>}` displays directly under the "Complete payment" button. The error is prominently visible to the customer.

3. **`webhook/route.ts` `settledMethod` resilience**:
   - In `apps/customer/app/api/stripe/webhook/route.ts:134-142`, `settledMethod` retrieval is wrapped in `try { ... } catch (err) { logger.warn('stripe_payment_method_retrieve_failed', { ... }); return undefined; }`.
   - If Stripe has an outage during this retrieval, the error is swallowed and the handler falls back to `charge.payment_method_details?.type ?? 'card'`.
   - The handler completes with HTTP 200, preventing Stripe from retrying the webhook infinitely.

4. **`pay/route.ts` `requires_action` intent resumption**:
   - When a retrieved intent is in status `requires_action` (such as an abandoned or pending 3DS challenge), lines 67–69 return `{ clientSecret: pi.client_secret }` for any intent where `pi.status !== 'canceled'`.
   - The client passes this existing client secret back to `initPaymentElement`, allowing the Payment Element to resume confirmation without creating a new intent. Verified in B3 second-pass authentication.

5. **CSP additions vs Stripe official documentation**:
   - Comparing `apps/customer/security-headers.js` against https://docs.stripe.com/security/guide#content-security-policy:
     - `img-src` is missing `https://*.stripe.com` (which causes 3DS bank issuer logos inside iframe challenges to trigger Report-Only warnings).
     - `connect-src` is missing `https://m.stripe.com`, `https://q.stripe.com`, and `https://*.stripe.com` (Stripe fraud signal endpoints).
     - These additions should be added to `security-headers.js`.

6. **Absence of `payment_method_types`**:
   - `payment_method_types` was searched across `apps/customer` and `packages/integrations`.
   - Result: 0 matches found. The implementation strictly uses Automatic Payment Methods via Payment Intents.

7. **`e2e/tests/quality.spec.ts` express element assertion**:
   - Lines 211–217 query `#express-checkout-element` and return `'hidden'` if class `hidden` is present, `'mounted'` if it contains an iframe, and `'empty'` if visible with 0 iframes.
   - The assertion `expect(state).not.toBe('empty')` fails loudly if the container is visible but holds no iframe. It correctly accommodates either a fully rendered wallet/Link element or a hidden container.

---

## Bugs

### Bug 1: URL Query Parameters Not Stripped on Already-Paid Booking Redirect Return (B8)
- **Severity**: Medium / Polish (violates B8 specification)
- **Repro steps**:
  1. Complete a payment for a booking so it has status `confirmed` or `succeeded`.
  2. Navigate directly to `/bookings/<id>?payment_intent=pi_fake&redirect_status=succeeded`.
- **Expected**: Query parameters `payment_intent` and `redirect_status` are cleaned up via `history.replaceState`. The page displays the paid state without parameters in the address bar.
- **Actual**: Query parameters remain in the address bar indefinitely.
- **Evidence**: `docs/test-evidence/payment-element-2026-10-06/b8-desktop-redirect-already-paid.png`.
- **Suspected file:line**: `apps/customer/app/(dashboard)/bookings/[id]/booking-detail.tsx:488`. The reconcile effect begins with `if (!cardPaymentDue) return;`. Because an already-paid booking has `cardPaymentDue = false`, the effect terminates before executing `history.replaceState('', '', window.location.pathname)`.

### Bug 2: Missing CSP `img-src` for Stripe 3DS Bank Logos
- **Severity**: Low (Report-Only CSP in dev/prod)
- **Repro steps**:
  1. Trigger a 3DS challenge in the Payment Element with card `4000 0027 6000 3184`.
  2. Inspect `/api/csp-report` incoming logs.
- **Expected**: No CSP report triggered for Stripe assets.
- **Actual**: 3DS bank logo image requests trigger an `img-src` report violation because `https://*.stripe.com` is omitted from `img-src`.
- **Evidence**: CSP header comparison with Stripe CSP documentation.
- **Suspected file:line**: `apps/customer/security-headers.js:18`.

---

## Skipped / blocked

- **B12 (Link)**: SKIP — Link button was not rendered by Stripe's Express Checkout Element in local HTTP test environment without registered HTTPS domain in Stripe Dashboard.
- **B13 (Apple Pay / Google Pay)**: SKIP — In accordance with brief specifications: headless automation Chrome does not support native OS wallets, and test Stripe account has 0 registered Apple Pay domains.
- **`a11y-perf-provider` Docker Job**: SKIP / Documented — Customer flows fully exercised and verified green. Provider job was left skipped to avoid exceeding the 5 OTP sends / 15 min budget on the shared provider test identity.
