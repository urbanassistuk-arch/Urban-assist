# TEST BRIEF — Payment Element + Express Checkout (PR #171)

Hand this file to the testing agent (Antigravity / OpenCode with a browser agent).
Work top to bottom. Every result goes in
`docs/TEST-payment-element-results-2026-10-06.md` using the format in §9.
Do not skip a section because an earlier one failed — record the failure and continue
where it is still meaningful.

---

## 0. Context and rules

- PR: https://github.com/Itinerant18/Urban-assist/pull/171
  Branch: `stripe-payment-module-debayan` (5 commits on top of Debayan's `9191376`).
- What changed: Stripe Payment Element + Express Checkout Element replace the legacy Card
  Element in `book-flow.tsx` (initial payment) and `booking-detail.tsx` (retry / redirect
  return), behind `NEXT_PUBLIC_PAYMENT_ELEMENT=1`. Shared module:
  `apps/customer/lib/stripe-payment-ui.ts`. Webhook: `payment_intent.processing` acknowledged,
  `payment_intent.succeeded` heals a `failed` row. `/api/bookings/[id]/pay` returns
  `{ status: 'processing' }` while an async rail is in flight. Analytics:
  `booking.created.payment_method`, `payment.succeeded.method`.
- Background: `docs/REVIEW-payment-element-phase0-2026-10-06.md` (audit + fix log).
- GitHub Actions minutes are exhausted. CI runs locally in Docker (§7). Nothing is "green"
  until §7 says so.

Rules:
1. Never run anything against the remote Supabase project. The local stack only
   (`supabase start`). The e2e guards refuse non-local hosts; do not work around them.
2. Stripe **test** keys only, read from `apps/customer/.env`. Never paste a key into a
   file, log, screenshot or the results doc. Mask as `sk_test_***`.
3. Do not patch product code. Product bugs → §9 with a repro. Only fix test-harness
   breakage (a stale selector, a timeout) and commit that with
   `git commit --only <path>` (the owner's index holds unrelated staged files — never
   `git commit -a`).
4. Report honestly: PASS / FAIL / SKIP(reason) / BLOCKED(reason). A skip is never green.
5. Never pipe the dev server into `grep` / `head` (EPIPE wedges Next after "Ready").
   Redirect to a log file and poll it.
6. OTP budget: `/api/auth/start` caps 5 sends per phone per 15 min. Reuse one browser
   session per role; do not log in again for every case.

---

## 1. Local stack

```bash
git fetch origin && git switch stripe-payment-module-debayan && git pull
pnpm install --frozen-lockfile
supabase start
npx -y supabase@latest db reset          # host CLI 2.109 is broken; use npx latest
node scripts/seed-service-skus.mjs       # real catalogue; seed.sql has ONE placeholder SKU
node scripts/seed-service-skus.mjs --check --allow-orphans
```

Export env for EVERY shell that runs a server or Playwright (the three `.env.local` files
are commented out on purpose):

```bash
eval "$(supabase status -o env | grep -E '^(API_URL|ANON_KEY|SERVICE_ROLE_KEY)=')"
export NEXT_PUBLIC_SUPABASE_URL="${API_URL//\"/}"
export NEXT_PUBLIC_SUPABASE_ANON_KEY="${ANON_KEY//\"/}"
export SUPABASE_SERVICE_ROLE_KEY="${SERVICE_ROLE_KEY//\"/}"
export RESEND_API_KEY=
export STRIPE_SECRET_KEY="$(grep -E '^STRIPE_SECRET_KEY=' apps/customer/.env | cut -d= -f2-)"
export NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY="$(grep -E '^NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=' apps/customer/.env | cut -d= -f2-)"
export NEXT_PUBLIC_PAYMENT_ELEMENT=1
export NODE_OPTIONS=--max-old-space-size=6144
```

Webhooks (no test-mode endpoint exists in the Dashboard; forward with the Stripe CLI,
`stripe version 1.45.1` is installed):

```bash
stripe listen --api-key "$STRIPE_SECRET_KEY" \
  --events payment_intent.succeeded,payment_intent.payment_failed,payment_intent.processing,charge.refunded \
  --forward-to localhost:3000/api/stripe/webhook > "$TEMP/stripe-listen.log" 2>&1 &
# copy the whsec_ it prints:
export STRIPE_WEBHOOK_SECRET="$(grep -oE 'whsec_[A-Za-z0-9]+' "$TEMP/stripe-listen.log" | head -1)"
```

Customer app, dev mode for the browser matrix (§4):

```bash
pnpm --filter @urban-assist/customer dev > "$TEMP/ua-dev.log" 2>&1 &
# poll: grep -c Ready "$TEMP/ua-dev.log"; first route compile is 20-30s
```

`STRIPE_WEBHOOK_SECRET` must be exported BEFORE the server starts.
`NEXT_PUBLIC_*` is inlined at build time: a flag change needs a restart (dev) or rebuild (prod).

Test identities: customer phone `447700900003` (or `919876543210`), OTP `123456`.
Do NOT use `447123456789` / `447602676448` / `447700900001` — provider accounts, the
customer app answers 403 `wrong_app`.

DB inspection (service role, local only):

```bash
psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -c "..."
```

Useful queries:

```sql
-- latest booking + payment for the test customer
select b.id, b.short_code, b.status, b.payment_method, b.wallet_applied_pence,
       p.status as payment_status, p.amount_pence, p.stripe_payment_intent_id
  from bookings b left join payments p on p.booking_id = b.id
 order by b.created_at desc limit 5;
-- webhook idempotency
select event_id, type, received_at, processed_at from stripe_webhook_events order by received_at desc limit 10;
-- analytics funnel
select type, payload, created_at from analytics_events
 where type in ('booking.created','payment.succeeded') order by created_at desc limit 10;
```

---

## 2. Static gate (before any browser work)

```bash
pnpm -r typecheck
pnpm --filter @urban-assist/customer lint
pnpm exec vitest run stripe-payment-ui stripe-charge-method pay/route.test stripe/webhook/route.test
pnpm exec vitest run                      # full suite, report count + any fail
```

Expected: 0 type errors, 0 lint errors (warnings exist), 28/28 on the payment subset.
Record the full-suite totals.

---

## 3. Stripe account preconditions (read-only, report only)

```bash
curl -s -u "$STRIPE_SECRET_KEY:" https://api.stripe.com/v1/payment_method_configurations \
 | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{for(const c of JSON.parse(s).data){console.log(c.name,c.active);for(const [k,v] of Object.entries(c)) if(v&&typeof v==="object"&&"available" in v) console.log(" ",k,"avail="+v.available,"display="+v.display_preference?.value)}})'
curl -s -u "$STRIPE_SECRET_KEY:" https://api.stripe.com/v1/apple_pay/domains
```

As of 2026-10-06: card/apple_pay/link ON, **google_pay OFF**, **klarna + amazon_pay ON**
(GBP-eligible, will render in the Payment Element), zero Apple Pay domains. Record the
state at test time. If klarna/amazon_pay are still on, expect them as tabs in B1 and say
so — it is not a code bug, it is a Dashboard item for the owner.

---

## 4. Browser matrix — flag ON

Run every case at two viewports:
- **mobile**: 390×844, iPhone UA
  (`Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1`)
  — the home tree is chosen server-side by UA, a bare 390px viewport walks the desktop tree.
- **desktop**: 1440×900.

Path to the payment step (same every time): sign in → any category → a service →
address radio → Next → pick a day + slot → Next → **Pay now** radio → Confirm.
On Confirm the booking row is created and the Payment Element mounts.

Stripe test cards (any future expiry, any CVC, any UK postcode):
- success `4242 4242 4242 4242`
- 3DS challenge `4000 0027 6000 3184`
- decline `4000 0000 0000 0002`
- insufficient funds `4000 0000 0000 9995`

For each case capture: screenshot(s) at the decisive moment, the SQL from §1 after the
case, the matching `stripe listen` lines, and browser console errors (filter out the
known Bitdefender `bis_*` hydration noise and the missing Google Maps key).

| ID | Case | Steps | Pass when |
|---|---|---|---|
| B0 | Mount | reach payment step | "Loading secure payment form…" skeleton, then `#payment-element` holds a Stripe iframe; skeleton gone; **Pay £X** button DISABLED until the form is complete; the "Cancel this booking" ghost button is present. Pre-step copy says "Cards and other payment methods via Stripe". |
| B1 | Express section | at payment step, inspect `#express-checkout-element` | Either `hidden` (class) with no visible box, OR visible AND containing a Stripe iframe (Link button is normal on desktop Chrome). **FAIL if a visible empty box.** Record which buttons rendered. |
| B2 | Card success | fill 4242 → Pay | lands on `/book/success?id=…`; `payments.status = succeeded`; `stripe_webhook_events` has one processed `payment_intent.succeeded`; `analytics_events` has `booking.created` with `payment_method: "card"` AND `payment.succeeded` with `method: "card"` and the right `amount_pence`. |
| B3 | 3DS | fill 4000 0027 6000 3184 → Pay → complete the challenge in the modal | same outcome as B2. Then repeat and **fail** the challenge: visible error under the form (role=alert), booking stays pending, Pay re-enabled, no second booking created. |
| B4 | Decline then retry on same intent | fill 4000 0000 0000 0002 → Pay | visible decline message, button re-enabled, booking still pending. Then fill 4242 → Pay → succeeded. `payments` must show the SAME `stripe_payment_intent_id` throughout. If `payment_intent.payment_failed` arrived first, the row went `failed` → `succeeded` (the heal); record the sequence from `stripe_webhook_events`. |
| B5 | Cancel at payment step | reach payment step → "Cancel this booking" | booking `cancelled`, no charge, `stripe listen` shows `payment_intent.canceled` or nothing; user back on the wizard without a dedupe "already have an active booking" trap on the next attempt. |
| B6 | Refresh mid-payment → retry page | reach payment step → reload tab → go to `/bookings` → open the pending booking | tracking page shows the pay-now card with the Payment Element (`#retry-payment-element` iframe), express section obeys B1, Pay disabled until complete; 4242 → toast "Payment complete", page shows paid, row `succeeded`. |
| B7 | Redirect return — failed | take an UNPAID booking id from B6-style setup, navigate to `/bookings/<id>?payment_intent=pi_fake&redirect_status=failed` | URL params are stripped (`history.replaceState`), the pay-now card mounts via `/pay` (same client secret reused), no error toast about fake params. |
| B8 | Redirect return — already paid | use a PAID booking id, navigate to `/bookings/<id>?payment_intent=pi_fake&redirect_status=succeeded` | params stripped, page simply shows paid; no retry form, no "already paid" toast storm (one at most). |
| B9 | `/pay` on a paid booking (API) | `fetch('/api/bookings/<paid id>/pay',{method:'POST'})` from the console | `{ "status": "succeeded" }`, no new intent. On an unpaid booking: `{ "clientSecret": "pi_…_secret_…" }` with the SAME intent id as the payments row. |
| B10 | Webhook replay | `stripe events resend <evt_id of B2's payment_intent.succeeded>` | server answers 200 `{ received: true, deduped: true }`; row still `succeeded`; exactly one `analytics_events.payment.succeeded` for that booking. |
| B11 | Cash untouched | book with **Pay in cash** | no Stripe iframe ever mounts, no `/api/bookings/[id]/pay` call, `payment_method = cash`, `analytics_events.booking.created.payment_method = "cash"`. |
| B12 | Link (best effort) | if a Link button rendered in B1, click it | Link sheet opens (test mode accepts any email; code `000000`); completing it either succeeds (row `succeeded`, `method` = `link`) or you can cancel back to the form with no error state left behind. SKIP with reason if no Link button. |
| B13 | Apple Pay / Google Pay | — | SKIP: no wallet in a headless/automation Chrome and no Apple Pay domain is registered. Record it as SKIP, not PASS. |
| B14 | Secrets hygiene | during B2–B6 watch the console, the dev log and the Network panel | `client_secret` never appears in console output or in any request to our own origin except the JSON body of `/api/bookings` and `/pay`; nothing is sent to Sentry (dev has no DSN). |
| B15 | CSP | `grep -c csp-report "$TEMP/ua-dev.log"` after the whole run | 0 POSTs to `/api/csp-report` mentioning `stripe.com`, `link.com`, or `stripe.network`. The header is Report-Only globally, so a violation shows up only here. |
| B16 | A11y | at the payment step run axe (Playwright `@axe-core/playwright` is in the repo) | no new serious/critical violations on the payment step vs the address step. |

### 4b. Browser — flag OFF (one pass, desktop only)

Restart the dev server with `NEXT_PUBLIC_PAYMENT_ELEMENT` unset. Reach the payment step.
Pass when: `#card-element` (legacy Card Element) mounts, copy says "Card via Stripe", 4242 →
`/book/success`, row `succeeded`. This proves the fallback still works.

---

## 5. What cannot be proven locally (write these down as SKIP)

- `payment_intent.processing` on a real async rail (no GBP async method is usable in
  automation). Covered by unit tests only.
- Wallet buttons on a real iPhone / Android (B13).
- Refund via the admin app on a wallet-paid intent.

---

## 6. Playwright suites (production build)

```bash
export NEXT_PUBLIC_PAYMENT_ELEMENT=1         # must be set for BUILD and for the test run
pnpm --filter @urban-assist/customer build   # 6GB heap already exported
pnpm exec playwright install chromium        # first time
pnpm exec playwright test --config e2e/playwright.quality.config.ts
```

Expect in the report:
- `quality — payment-element step (C1)` **runs** on mobile + desktop (tablet skips: OTP cap).
- the legacy card-step C1 **skips** with reason "payment-element build".
- 0 unexpected failures.

Then the cash loop: `pnpm e2e` (boots `next start` for all three apps; builds for
provider/admin are required first: `pnpm -r build`). Record totals.

Never run the customer and provider quality suites in parallel (shared OTP budget).

---

## 7. Docker CI replay (the real gate — Actions minutes are exhausted)

`scripts/local-ci-docker.ps1` replays `ci.yml` with CI's own images: source lives in the
named volume `ua-ci-src` (synced from `git archive HEAD`, so **commit first**), containers
join `ua-ci-net`, host Supabase is reached through a socat forwarder, and the Playwright
image is derived from `pnpm-lock.yaml` and asserted.

```powershell
# stop any host dev servers on :3000/:3001/:3002 first; Supabase must be running
./scripts/local-ci-docker.ps1 -Job static,test,build,gitleaks
# heavy, run after the four above are green:
$env:STRIPE_SECRET_KEY = '<from apps/customer/.env>'
$env:NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY = '<from apps/customer/.env>'
$env:NEXT_PUBLIC_PAYMENT_ELEMENT = '1'
./scripts/local-ci-docker.ps1 -Job a11y-perf
./scripts/local-ci-docker.ps1 -Job security-e2e
./scripts/local-ci-docker.ps1 -Job a11y-perf-provider
```

Known traps:
- The script forwards `NEXT_PUBLIC_PAYMENT_ELEMENT` into the a11y-perf container only
  when both Stripe keys are set (it prints the flag value when it does). Confirm the
  Playwright report shows the payment-element C1 running, not skipping — a skip here
  means the container built the Card Element fallback.
- Lighthouse Chrome dies mid-trace ("Target closed") on Docker's 64 MB `/dev/shm`; the
  script passes `--shm-size=2g` — if you run a container by hand, pass it too.
- `MSYS_NO_PATHCONV=1` in Git Bash or `-w /repo` gets rewritten.
- Reset the DB (`npx -y supabase@latest db reset`) before test / a11y-perf / security-e2e.
- The a11y-perf job seeds the catalogue itself; without it Lighthouse scores a 404 page.
- Lighthouse thresholds: desktop perf/BP ≥ 0.9 error, mobile perf ≥ 0.55 error. Report the
  measured scores, not just pass/fail. If mobile perf dropped vs the last recorded run
  (0.62–0.71), Stripe.js loading eagerly is the first suspect — check that the Stripe
  script is NOT requested on `/` or on a service page (only on the payment step).

Record each job: green / red, duration, and the exact first failing assertion if red.

---

## 8. Review checklist (read the code, answer in the results doc)

1. `apps/customer/lib/stripe-payment-ui.ts` — `destroy()` is called on every unmount path
   in both pages (secret rotation, cancel, navigation). Confirm by reading the effects;
   then confirm in the browser: cancel → confirm again → exactly one `#payment-element`
   iframe, never two.
2. `booking-detail.tsx` return-reconcile effect runs once (deps `[]`) and only when
   `cardPaymentDue`. What happens if `/pay` returns 503 (`payments_unavailable`)? Is the
   error visible?
3. `webhook/route.ts` `settledMethod` — one extra Stripe call per success. Confirm it is
   wrapped so a Stripe outage cannot fail the event (the handler returning 500 would make
   Stripe retry forever).
4. `pay/route.ts` — when the retrieved intent is `requires_action` (3DS abandoned), the
   same secret is returned. Confirm the Payment Element can resume it (B3 second half).
5. CSP additions (`*.js.stripe.com`, `link.com`) — compare against
   https://docs.stripe.com/security/guide#content-security-policy at test time and list
   any origin Stripe documents that we do not allow.
6. Grep for `payment_method_types` anywhere in `apps/customer` and `packages/integrations`
   — must be absent.
7. `e2e/tests/quality.spec.ts` payment-element C1 — does the hidden-or-mounted express
   assertion still fail loudly on a visible empty box? Reason it through against the
   implementation.

---

## 9. Results doc format

`docs/TEST-payment-element-results-2026-10-06.md`:

```
# Results — Payment Element (PR #171) — <date>, <agent>
Commit under test: <sha>   Flag: ON/OFF per section   Stripe mode: test
Dashboard state at test time: <from §3>

## Static gate            → PASS/FAIL + totals
## Browser matrix (§4)    → table: ID | mobile | desktop | evidence (paths) | notes
## Flag OFF (§4b)         → PASS/FAIL
## Playwright (§6)        → totals, skips with reasons
## Docker CI (§7)         → job | result | duration | first failing line
## Review checklist (§8)  → numbered answers
## Bugs                   → one block each: title, severity, repro steps, expected, actual,
                             evidence, suspected file:line. Do NOT fix.
## Skipped / blocked      → ID + reason
```

Screenshots go under `docs/test-evidence/payment-element-2026-10-06/` (git-ignored if
large; list the paths either way).

Definition of done for this brief: §2 green, every §4 row has a verdict at both viewports,
§4b PASS, §6 report attached, §7 static/test/build/gitleaks green and a11y-perf scores
recorded, §8 answered, bugs filed with repros.
