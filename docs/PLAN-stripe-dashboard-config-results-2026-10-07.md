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
  - `https://urban-assist-mmqzwb5us-itinerant018aks-projects.vercel.app/.well-known/apple-developer-merchantid-domain-association`: `302 Found` (redirects to `vercel.com/sso-api`; blocked by Vercel Preview Deployment Protection).
  - `https://urban-assist-customer.vercel.app/.well-known/apple-developer-merchantid-domain-association`: `404 Not Found` (pending owner merging PR #172 to `main`).
  - `https://www.urbanassist.co.uk/.well-known/apple-developer-merchantid-domain-association`: `404 Not Found` (pending owner merging PR #172 to `main`).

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
- **Delivery proof code**:
  - Status: OWNER PENDING (§4.5 requires the owner to configure `test.urbanassist.co.uk` and set `STRIPE_WEBHOOK_SECRET` in Vercel Preview).

---

## 5. Domains (test)

- **Pre-registration read**:
  - `GET /v1/payment_method_domains`: 0
  - `GET /v1/apple_pay/domains`: 0
- **Registered & Validated Domains via API**:
  1. `test.urbanassist.co.uk` (`pmd_1UNofuRpRf0nZc2cXcrcA3Sd`):
     - `apple_pay.status`: `active`
     - `google_pay.status`: `active`
     - `link.status`: `active`
     - `amazon_pay.status`: `active`
     - `paypal.status`: `active`
     - `klarna.status`: `active`
     - `error_message`: None
  2. `www.urbanassist.co.uk` (`pmd_1UNog7RpRf0nZc2cvQvAwcZW`):
     - `apple_pay.status`: `active`
     - `google_pay.status`: `active`
     - `link.status`: `active`
     - `amazon_pay.status`: `active`
     - `paypal.status`: `active`
     - `klarna.status`: `active`
     - `error_message`: None
  3. `urbanassist.co.uk` (`pmd_1UNog9RpRf0nZc2cw8qc4dmV`):
     - `apple_pay.status`: `active`
     - `google_pay.status`: `active`
     - `link.status`: `active`
     - `amazon_pay.status`: `active`
     - `paypal.status`: `active`
     - `klarna.status`: `active`
     - `error_message`: None

---

## 6. Preview walk

**OWNER STEP — Required before turning on the flag in production:**

1. In Vercel Project `urban-assist` / `urban-assist-customer`:
   - Set `NEXT_PUBLIC_PAYMENT_ELEMENT=1` for **Preview** environment only.
   - Set `STRIPE_WEBHOOK_SECRET=<whsec_...>` (from `.env.stripe-webhook-secret.local`) for **Preview** environment.
   - Ensure `test.urbanassist.co.uk` is assigned to the customer project preview or disable Deployment Protection on preview branches so Stripe webhook deliveries reach the endpoint.
   - Redeploy the preview build.
2. Verification Matrix:
   - [ ] **Desktop Chrome**: Verify payment step shows Payment Element with tabs (Card, Link); no Klarna, no Amazon Pay. Express section is hidden or shows Link. Take screenshot.
   - [ ] **Real iPhone (Safari)**: With a card in Apple Wallet, verify Express section renders Apple Pay button. Tap → Apple Pay payment sheet opens → cancel. Take screenshot.
   - [ ] **Real Android Chrome**: With Google Pay configured, verify Google Pay button renders. Take screenshot.
   - [ ] **Test Card Payment**: Run one test booking with card 4242 end-to-end. Confirm `payments.status = succeeded` via the webhook (check `stripe_webhook_events` table in database).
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
   Repeat for `www.urbanassist.co.uk`. Requires PR #172 to be merged and deployed so `/.well-known/apple-developer-merchantid-domain-association` returns HTTP 200.
5. Production flag: Set `NEXT_PUBLIC_PAYMENT_ELEMENT=1` on Vercel **Production**, redeploy, and execute a small live charge + refund verification.
6. Domain Cutover Runbook: `docs/domain-cutover-runbook.md` updated with these exact webhook events and `payment_method_domains` steps (DONE).

---

## Blocked / owner-owed

1. **Merge PR #172**:
   - Merge [PR #172](https://github.com/Itinerant18/Urban-assist/pull/172) to `main` so `/.well-known/apple-developer-merchantid-domain-association` is deployed live on Vercel (`test.urbanassist.co.uk`, `urbanassist.co.uk` and `www.urbanassist.co.uk`).
2. **Vercel Preview Environment Variables**:
   - Set `STRIPE_WEBHOOK_SECRET` = value from `.env.stripe-webhook-secret.local` (or system clipboard) for **Preview** on customer project.
   - Set `NEXT_PUBLIC_PAYMENT_ELEMENT` = `1` for **Preview** on customer project.
3. **Execute Preview Walk (§6)**:
   - Perform the visual and mobile checks on iOS (Apple Pay), Android (Google Pay), desktop (Payment Element), and verify test card 4242 payment reconciliation via webhook.
