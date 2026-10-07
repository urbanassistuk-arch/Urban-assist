# Stripe config results — 2026-10-07 — Antigravity

Mode: test (live: §7 NOT RUN — pending §6 Preview bake)

---

## 0. Inputs from owner

- **Preview / test hostname**: `test.urbanassist.co.uk` (as given verbatim by owner).
  - Note: Vercel project `urban-assist-customer` also serves default alias `urban-assist-customer.vercel.app` (publicly accessible without SSO protection). Preview deployment URLs under `itinerant018aks-projects` have Vercel Deployment Protection (SSO) active.
- **Live customer hostname**: `urbanassist.co.uk` (as given verbatim by owner; with `www.urbanassist.co.uk` as primary alias on Vercel).

---

## 3. Apple Pay file

- **Documentation check (2026-10-07)**:
  - Consulted `https://docs.stripe.com/payments/payment-methods/pmd-registration` and `https://docs.stripe.com/apple-pay`.
  - Confirmed download URL: `https://stripe.com/files/apple-pay/apple-developer-merchantid-domain-association`.
  - Confirmed requirement: Stripe and Apple require hosting this exact plain-text association file at `/.well-known/apple-developer-merchantid-domain-association` on all domains showing Apple Pay via Elements / Express Checkout.
- **Pull Request**:
  - Opened PR: [#172](https://github.com/Itinerant18/Urban-assist/pull/172) (`chore(customer): serve the Apple Pay domain-association file`) on branch `chore/apple-pay-domain-file`.
  - Merged to `main` at `2026-10-07T08:26:48Z` (commit `f19277296638d23ede990ffe5362bc44cb8ab8a7`).
  - Touched files:
    - `apps/customer/public/.well-known/apple-developer-merchantid-domain-association` (downloaded upstream file)
    - `apps/customer/proxy.ts` (excluded `\.well-known` from proxy matcher)
    - `e2e/tests/quality.spec.ts` (added Playwright quality assertion)
- **Local Verification**:
  - Built customer app (`pnpm --filter @urban-assist/customer build`): SUCCESS (0 errors).
  - Started customer app (`next start -p 3000`).
  - Executed `curl -sI http://localhost:3000/.well-known/apple-developer-merchantid-domain-association`:
    - HTTP Status: `200 OK`
    - Content-Type: `application/octet-stream` (accepted by Apple / Stripe)
    - Content-Length: `9094`
  - SHA256 checksum comparison:
    - Downloaded file: `2DE7B483319C713BF649352F7F158F1FEDBDA92F546BEBFE576AE0A2D2C526C6`
    - Served response: `2DE7B483319C713BF649352F7F158F1FEDBDA92F546BEBFE576AE0A2D2C526C6`
    - Result: Byte-identical (`sha256sum` matches exactly).
  - Gating checks:
    - `pnpm --filter @urban-assist/customer typecheck && pnpm --filter @urban-assist/customer lint`: 0 errors.
- **Deployed curl per hostname**:
  - `https://test.urbanassist.co.uk/.well-known/apple-developer-merchantid-domain-association`: `200 OK` (Content-Length: 9094, Content-Type: application/octet-stream; served from preview deployment `dpl_B47NA7kDZqBB2bPSU2LEyg1VXPvi` on branch `preview/payment-element`).
  - `https://urban-assist-customer.vercel.app/.well-known/apple-developer-merchantid-domain-association`: `200 OK` (Content-Length: 9094; served from production deployment `dpl_CF4nSAzad3i5Wr19ksTe3eb1oxJF`).
  - `https://www.urbanassist.co.uk/.well-known/apple-developer-merchantid-domain-association`: `200 OK` (Content-Length: 9094; served from production deployment `dpl_CF4nSAzad3i5Wr19ksTe3eb1oxJF`).

---

## 4. Webhook (test)

- **Pre-creation read (`GET /v1/webhook_endpoints`)**:
  - `data: []` (0 endpoints in test mode).
- **Creation (`POST /v1/webhook_endpoints`)**:
  - `id`: `we_1UNofDRpRf0nZc2cTA6bbT4M`
  - `url`: `https://test.urbanassist.co.uk/api/stripe/webhook`
  - `description`: `urban-assist customer (test / preview)`
  - `status`: `enabled`
  - Secret: `whsec_***` (captured at creation, written securely to gitignored `.env.stripe-webhook-secret.local` and copied to system clipboard).
- **Read-back (`GET /v1/webhook_endpoints/we_1UNofDRpRf0nZc2cTA6bbT4M`)**:
  - `status`: `enabled`
  - `enabled_events` (6 total):
    1. `payment_intent.succeeded`
    2. `payment_intent.payment_failed`
    3. `payment_intent.processing`
    4. `charge.refunded`
    5. `charge.dispute.created`
    6. `charge.dispute.closed`
- **Infrastructure & Delivery Setup**:
  - Hostinger DNS: CNAME `test` -> `cname.vercel-dns.com.` active and verified globally.
  - Vercel Domain: `test.urbanassist.co.uk` assigned to `urban-assist-customer` project with `gitBranch = preview/payment-element`.
  - Vercel SSO: `ssoProtection` disabled (`null`) on customer project.
  - Vercel Environment Variables:
    - `STRIPE_WEBHOOK_SECRET` = `whsec_...` added targeting `preview` only.
    - `NEXT_PUBLIC_PAYMENT_ELEMENT` = `1` added targeting `preview` only.
    - Production `STRIPE_WEBHOOK_SECRET` scoped to `production` only.
  - Endpoint reachability verified:
    - `POST https://test.urbanassist.co.uk/api/stripe/webhook` returns `HTTP 400 Bad Request {"error":"no_sig"}` directly from Next.js (no SSO redirect, no auth challenge).
    - Stripe test event triggered with `pi_3UNqRPRpRf0nZc2c0h5Kbcco`, producing `evt_3UNqRPRpRf0nZc2c0BLV73jK` (`payment_intent.succeeded`) with `pending_webhooks: 0`.

---

## 5. Domains (test)

- **Pre-registration read**:
  - `GET /v1/payment_method_domains`: 0
  - `GET /v1/apple_pay/domains`: 0
- **Registered & Validated Domains via API**:
  1. `test.urbanassist.co.uk` (`pmd_1UNofuRpRf0nZc2cXcrcA3Sd`):
     - `apple_pay.status`: `active` (validated post-deployment)
     - `google_pay.status`: `active`
     - `link.status`: `active`
     - `amazon_pay.status`: `active`
     - `paypal.status`: `active`
     - `klarna.status`: `active`
     - `error_message`: None
  2. `www.urbanassist.co.uk` (`pmd_1UNog7RpRf0nZc2cvQvAwcZW`):
     - `apple_pay.status`: `active` (validated post-deployment)
     - `google_pay.status`: `active`
     - `link.status`: `active`
     - `amazon_pay.status`: `active`
     - `paypal.status`: `active`
     - `klarna.status`: `active`
     - `error_message`: None
  3. `urbanassist.co.uk` (`pmd_1UNog9RpRf0nZc2cw8qc4dmV`):
     - `apple_pay.status`: `active` (validated post-deployment)
     - `google_pay.status`: `active`
     - `link.status`: `active`
     - `amazon_pay.status`: `active`
     - `paypal.status`: `active`
     - `klarna.status`: `active`
     - `error_message`: None

---

## 6. Preview walk

**READY FOR OWNER VERIFICATION:**

1. Environment Status:
   - Preview domain: `https://test.urbanassist.co.uk` (active, serving branch `preview/payment-element`).
   - Feature flag: `NEXT_PUBLIC_PAYMENT_ELEMENT=1` active on Preview.
   - Webhook: `https://test.urbanassist.co.uk/api/stripe/webhook` active with test secret.
   - Apple Pay association file: `https://test.urbanassist.co.uk/.well-known/apple-developer-merchantid-domain-association` returns HTTP 200.
2. Verification Matrix:
   - [ ] **Desktop Chrome**: Navigate to `https://test.urbanassist.co.uk/book/<service-id>`. Verify payment step shows Payment Element with tabs (Card, Link); no Klarna, no Amazon Pay. Express section is hidden or shows Link. Take screenshot.
   - [ ] **Real iPhone (Safari)**: With a card in Apple Wallet, navigate to booking flow. Verify Express section renders Apple Pay button. Tap → Apple Pay payment sheet opens → cancel. Take screenshot.
   - [ ] **Real Android Chrome**: With Google Pay configured, verify Google Pay button renders. Take screenshot.
   - [ ] **Test Card Payment**: Run one test booking with card 4242 end-to-end. Confirm `payments.status = succeeded` via webhook delivery.
   - [ ] **CSP Report Inspection**: Check `/api/csp-report` function logs on Vercel to confirm zero violations for `*.stripe.com`, `link.com`, `m.stripe.network`, `apple.com`, `google.com`.

---

## 7. Live

**Status**: NOT RUN (Deferred until §6 is clean on Preview for at least 24 hours).

**Runbook Steps for Owner (Live mode at the terminal):**
1. Export live secret key in own terminal: `export STRIPE_SECRET_KEY="sk_live_..."`.
2. Inspect Payment Method Configuration in live mode:
   ```bash
   curl -s -u "$STRIPE_SECRET_KEY:" "https://api.stripe.com/v1/payment_method_configurations"
   ```
   If needed, ensure `google_pay` is ON, `klarna` is OFF, and `amazon_pay` is OFF.
3. Live Webhook Endpoint:
   Check existing webhooks:
   ```bash
   curl -s -u "$STRIPE_SECRET_KEY:" "https://api.stripe.com/v1/webhook_endpoints"
   ```
   If `https://urbanassist.co.uk/api/stripe/webhook` (or `www.urbanassist.co.uk`) does not exist, create it with all 6 events:
   ```bash
   curl -s -u "$STRIPE_SECRET_KEY:" -X POST "https://api.stripe.com/v1/webhook_endpoints" \
     -d url="https://urbanassist.co.uk/api/stripe/webhook" \
     -d description="urban-assist customer (live / production)" \
     -d "enabled_events[]=payment_intent.succeeded" \
     -d "enabled_events[]=payment_intent.payment_failed" \
     -d "enabled_events[]=payment_intent.processing" \
     -d "enabled_events[]=charge.refunded" \
     -d "enabled_events[]=charge.dispute.created" \
     -d "enabled_events[]=charge.dispute.closed"
   ```
   Save the live `whsec_...` and set `STRIPE_WEBHOOK_SECRET` in Vercel **Production** environment.
4. Register and validate live domains:
   ```bash
   curl -s -u "$STRIPE_SECRET_KEY:" -X POST "https://api.stripe.com/v1/payment_method_domains" \
     -d domain_name="urbanassist.co.uk"
   curl -s -u "$STRIPE_SECRET_KEY:" -X POST "https://api.stripe.com/v1/payment_method_domains/<pmd_id>/validate"
   ```
   Repeat for `www.urbanassist.co.uk` (both already serve the verified `.well-known` file).
5. Production flag: Set `NEXT_PUBLIC_PAYMENT_ELEMENT=1` on Vercel **Production**, redeploy, and execute a small live charge + refund verification.
6. Domain Cutover Runbook: `docs/domain-cutover-runbook.md` updated with these exact webhook events and `payment_method_domains` steps (DONE).

---

## Blocked / owner-owed

1. **Execute Preview Walk (§6)**:
   - Perform the physical device checks on iOS Safari (Apple Pay sheet), Android Chrome (Google Pay button), and complete a test card 4242 payment at `https://test.urbanassist.co.uk`. All infrastructure prerequisites are complete.
