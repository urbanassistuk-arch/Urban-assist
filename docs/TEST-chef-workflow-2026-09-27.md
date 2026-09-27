# Test brief — Chef on Demand admin workflow (reopen / requote / quote email / conditional accept)

You are testing an UNCOMMITTED change set in `C:\workspace\urban-assist` (branch `main`, 12 modified/new files, see `git status`). Do not commit, do not fix product code, do not touch migrations. Your deliverable is a pass/fail report with evidence. A test that cannot fail is not a test: every check below names the observable that must be asserted; do not replace it with "page loaded" or "no error thrown".

## What changed (read these first)

- `apps/admin/lib/chef-transitions.ts` — new intents `reopen` (cancelled → requested) and `requote` (confirmed → quoted).
- `apps/admin/app/(app)/chef-requests/[id]/actions.ts` — handles both; `complete`/`cancel`/`reopen` now write **status + admin_notes only** (money fields, summary, assigned chef untouched); `send_quote`/`requote` fire `emailChefQuote()` in `after()`.
- `packages/domain/src/notifications/email.ts` — `emailChefQuote(admin, bookingId, quoteUrl)`: reads the persisted row, HTML-escapes, logs (never throws) on Resend failure, skips when customer has no email or no price.
- `apps/admin/lib/customer-app-url.ts` — single resolver for customer-app links (`CUSTOMER_APP_URL` → `NEXT_PUBLIC_CUSTOMER_APP_URL` → localhost:3000 / urbanassist.co.uk in production). Used by the page link AND the email.
- `apps/admin/app/(app)/chef-requests/[id]/quote-client.tsx` + `page.tsx` — `QuoteFormActions` (intent via hidden input, React 19 drops submitter value), `ProviderChefSelect` (registered providers, KYC badge, syncs `assigned_chef`), `CustomerPortalQuoteLink` (copy link / open customer view), action-specific success banner.
- `apps/customer/app/api/chef-bookings/[id]/respond/route.ts` — every write is one conditional statement (`.eq('status', …)` / `.in(...)` + `.select('id')`); zero rows → **409**. Accept also pins `quoted_price_pence` the client displayed → 409 `quote_changed` on mismatch.
- `apps/customer/app/(dashboard)/bookings/chef/[id]/chef-booking-client.tsx` — sends `quoted_price_pence` on accept; shows "This quote has just changed — check the new price and try again." on 409.

## Environment

- Customer app: `pnpm --filter @urban-assist/customer dev` → http://localhost:3000. Admin app: `pnpm --filter @urban-assist/admin dev` → http://localhost:3002. Start each with output redirected to a file and poll it (`> /tmp/customer.log 2>&1 &`); never pipe `pnpm dev` into `grep`/`head` — EPIPE wedges every request after Ready.
- Customer sign-in: phone OTP, test numbers `447700900003` or `919876543210`, OTP `123456` (Supabase test numbers, no SMS). The other seeded numbers are provider accounts and will not land on the customer dashboard.
- Admin sign-in: `E2E_ADMIN_EMAIL` / `E2E_ADMIN_PASSWORD` from `apps/admin/.env`, then TOTP. Budget your logins: ~8 admin logins in a short window trips MFA lockout. Reuse one session.
- Resend: `RESEND_API_KEY` + `RESEND_FROM` are in `apps/admin/.env`. If you want to see real delivery, set the test customer's `profiles.email` to an inbox you control (service role SQL). Without a key the composer is a no-op and only the "skipped" behaviour is testable.
- DB verification: use the Supabase MCP `execute_sql` (read-only queries only) against the project the apps point at. Never `select('*')` on `chef_bookings` from app code — it is column-granted.
- Do not run `supabase db reset` or apply migrations. No schema change is part of this set.

## Phase 0 — automated gates (all must be green before anything manual)

```
pnpm --filter @urban-assist/admin typecheck
pnpm --filter @urban-assist/customer typecheck
pnpm --filter @urban-assist/domain typecheck
pnpm --filter @urban-assist/admin exec eslint "app/(app)/chef-requests/[id]" lib/customer-app-url.ts
pnpm --filter @urban-assist/customer exec eslint "app/api/chef-bookings/[id]/respond" "app/(dashboard)/bookings/chef/[id]"
pnpm vitest run apps/admin/lib/chef-transitions.test.ts
pnpm vitest run apps/admin/lib/chef-quote-enter-key.test.tsx     # F1 regression: hidden Save is the form's default button
pnpm vitest run packages/domain/src/notifications/email.test.ts
pnpm vitest run "apps/customer/app/api/chef-bookings/[id]/respond/route.test.ts"
pnpm vitest run apps/customer/__tests__/chef-e2e.ts        # LIVE Supabase, creates+deletes a user, ~40s
pnpm exec playwright test -c e2e/playwright.config.ts e2e/tests/chef-realtime.e2e.spec.ts
pnpm exec playwright test -c e2e/playwright.config.ts e2e/tests/chef-quote-form.e2e.spec.ts   # replaces manual 4.1 / 4.6 / 3.3
```

Expected: 0 type errors, 0 lint errors (pre-existing `no-explicit-any` warnings are fine), 6 + 1 + 11 + 4 + 12 tests passing, Playwright green. Record the exact counts.

**Run 1 (2026-09-27) result:** 61/62 pass. F1 (4.1 Enter key → `send_quote` + email) FIXED afterwards with `DefaultSaveSubmit` rendered first in the form (`quote-client.tsx`, `page.tsx`) plus the unit test above. 3.5 allergy badge BLOCKED by missing `TYPESAFE_API_KEY` (env, expected). **Run 2 (2026-09-27, no tester agent — automated instead):** the run-2 scope is now `e2e/tests/chef-quote-form.e2e.spec.ts` (Playwright, local stack, no LLM involved): 4.1 Enter ×3 → `action=saved`, status requested, price persisted; 4.6 hidden Save has `tabindex=-1` and 30 Tabs never land on it; 4.1 Send Quote → `action=quote_sent` + banner; 3.3 stale accept at £475 after a requote to £500 → 409 `quote_changed`, page updates via realtime, fresh accept pins 50000 → confirmed. **4/4 pass, twice.** Runs with `supabase start` + the three dev servers pointed at the local stack (the `.env.local` files are commented out; export `NEXT_PUBLIC_SUPABASE_URL`/`ANON_KEY`/`SUPABASE_SERVICE_ROLE_KEY` from `supabase status -o env`, blank `RESEND_API_KEY`, and give the customer dev server `NODE_OPTIONS=--max-old-space-size=6144` or it OOMs). Nothing from the manual matrix remains open.

## Phase 1 — state machine (admin UI, one booking per row)

Create a fresh chef request as the customer (Services → Chef on Demand → book) or reuse the one `chef-e2e.ts` leaves if you disable its cleanup. For each row: perform the action in the admin UI, then verify the DB row and the banner text.

| # | Start status | Action (button) | Expected status | Expected banner (`?saved=1&action=`) | Also assert |
|---|---|---|---|---|---|
| 1.1 | requested | Save (no price) | requested | `saved` | quoted_price_pence still null |
| 1.2 | requested | Send quote (no price) | requested | — | redirect to `?error=needs_price`, no row change |
| 1.3 | requested | Send quote, price 450, payout 320 | quoted | `quote_sent` | quoted_price_pence=45000, chef_payout_pence=32000, updated_at advanced |
| 1.4 | quoted | Send quote again, price 500 | quoted | `quote_sent` | price 50000 (re-quote before accept is allowed) |
| 1.5 | quoted | Confirm | confirmed | `confirmed` | — |
| 1.6 | confirmed | Re-quote (button visible only here), price 475 | quoted | `quote_sent` | price 47500 |
| 1.7 | quoted | Confirm → Complete | completed | `completed` | Reopen/Requote/Cancel buttons all absent on completed |
| 1.8 | confirmed | Cancel request (two-step: "Cancel request" → "Yes, cancel request") | cancelled | `saved` or cancel banner — record what renders | quoted_price_pence, quote_summary, assigned_chef **unchanged** from before the cancel |
| 1.9 | cancelled | Reopen | requested | `reopened` | old price still on the row (accepted), customer page shows no quote card |
| 1.10 | cancelled | Requote | — | `?error=bad_transition` | button should not be rendered; if it is, submit via devtools and expect bad_transition |
| 1.11 | completed | Reopen | — | not rendered; forced submit → `bad_transition` | — |
| 1.12 | any | Payout > price | unchanged | `?error=negative_margin` | — |

R3 specific (1.8 and a sibling): open the request in **two admin tabs**. Tab A changes price 450 → 600 and clicks Send quote. Tab B (still showing 450) clicks Cancel request. Assert DB: status=cancelled, quoted_price_pence=**60000** (Tab B's stale 450 must NOT be written). Repeat with Tab B clicking Complete on a confirmed booking: price must survive.

Stale-tab transition: Tab A confirms; Tab B (still on quoted) clicks Send quote → expect `?error=bad_transition` and the row stays confirmed.

## Phase 2 — quote email

Set the customer's `profiles.email` to your inbox first.

| # | Action | Assert |
|---|---|---|
| 2.1 | Send quote with summary `Three courses <b>for 8</b> & wine`, assigned chef `Chef "Rahul" O'Neil` | Email arrives. Subject contains `£450.00`. Body shows the summary **literally** (`<b>` visible as text, not bold). Chef name intact. Rows: Event date (en-GB, e.g. `12 Oct 2026`), Quote, Includes, Your chef. |
| 2.2 | Click the CTA "View & accept quote" | Lands on `<customer-app-url>/bookings/chef/<id>`. Host must equal the "Open customer view" link in the admin page (same resolver). Test with `CUSTOMER_APP_URL` unset and only `NEXT_PUBLIC_CUSTOMER_APP_URL` set — both links must still agree. |
| 2.3 | Requote from confirmed | Second email, new price. |
| 2.4 | Confirm (no requote) | **No** email (known asymmetry, just record it). |
| 2.5 | Customer with `profiles.email = null` → Send quote | No email, **no** `[email]` error line in the admin server log. |
| 2.6 | Set `RESEND_API_KEY` to an invalid value, restart admin, Send quote | Admin log shows exactly one line `[email] chef.quote not delivered: <resend error>`; the action still redirects to `?saved=1&action=quote_sent` (email is post-response). |
| 2.7 | Send quote text/plain part | Contains `Quote: £450.00` and the accept URL. |

## Phase 3 — customer side + the money race

Customer logged in at http://localhost:3000/bookings/chef/<id>.

| # | Setup | Action | Assert |
|---|---|---|---|
| 3.1 | status quoted, price 450 | Accept & Confirm | 200, timeline moves to Confirmed, DB status=confirmed. Network tab: POST body contains `"quoted_price_pence":45000`. |
| 3.2 | status quoted, customer page open showing 450 | Admin re-quotes to 500 **before** the customer clicks | Realtime updates the page to £500 within ~2s without reload. Then Accept → confirms at 50000. |
| 3.3 | Race: block realtime (devtools → offline for WebSocket only, or throttle) so the page still shows 450; admin re-quotes to 500; customer clicks Accept | Response **409 `{ "error": "quote_changed" }`**. UI shows "This quote has just changed — check the new price and try again." DB status still **quoted**, price 50000. Never confirmed at the old price. |
| 3.4 | status quoted; admin cancels while customer page still shows quoted | Customer clicks Accept | 409. DB status stays cancelled. No `ok: true` response (this was the original false-success bug). |
| 3.5 | status quoted | Discuss with message `my son has a peanut allergy` | 200, status stays quoted, `notes` gains a `[Customer, <stamp>] Wants to discuss: …` line, admin detail shows it, triage re-runs (allergy badge appears). |
| 3.6 | status confirmed | Discuss / Accept via devtools fetch | 409 `not_quoted`. |
| 3.7 | status requested | Cancel | 200, cancelled. Then Cancel again → 409 `not_cancellable`. |
| 3.8 | status completed | Cancel via fetch | 409. |
| 3.9 | Column grant probe (security): as customer, `fetch` a PATCH to PostgREST setting `quoted_price_pence` | Rejected (42501 / 403). Customers may only write `status`, `notes`. |
| 3.10 | Another customer's booking id | Any action | 404 `not_found` (RLS hides the row). |

## Phase 4 — admin UI components

| # | Check |
|---|---|
| 4.1 | `QuoteFormActions`: click each button, inspect the submitted form data (Network → Request payload): `intent` equals the button pressed every time, never `save`. Press Enter inside the price field → submits as `save`, not as the last-clicked intent. |
| 4.2 | `ProviderChefSelect`: lists only `role='provider'` profiles; KYC badge matches `profiles.kyc_status`; selecting a provider fills `assigned_chef` with the provider's full name; typing a custom name that does not match any provider leaves no card highlighted; typing a name that is a **substring** of a provider name (e.g. `Chef Rahul` vs provider `Chef Rahul Singh`) — record whether the wrong card highlights (known fragility, report, do not fix). Call/email links use the provider's phone/email and are not visible in the customer app. |
| 4.3 | `CustomerPortalQuoteLink`: rendered only for quoted/confirmed; "Copy link" writes the exact URL to the clipboard; "Open customer view ↗" opens a new tab; URL host matches resolver rules in 2.2. Not rendered for requested/cancelled/completed. |
| 4.4 | Banner: after each action the banner text matches the action; a reload of the same `?saved=1&action=…` URL still shows it (server-rendered, not client state); navigating away and back shows none. |
| 4.5 | `CancelRequestButton`: first click arms ("Yes, cancel request" + "Keep"), "Keep" disarms with no submit, second click submits `intent=cancel`. |
| 4.6 | Keyboard: tab through the action row, every button reachable, armed cancel button receives focus (`autoFocus`). |
| 4.7 | Mobile 390px: action row wraps, no horizontal scroll, banner readable. |

## Phase 5 — regression

```
pnpm vitest run apps/admin
pnpm vitest run apps/customer
pnpm vitest run packages/domain
```
All green. Then run the full admin e2e list for `/chef-requests` (the list view) — confirm the list still renders, status chips still map (`cancelled` and `requested` after reopen both render a chip), and the `?saved=1` parameter is not shown on the list.

## Report format

One markdown table per phase, columns `# | Result (PASS/FAIL/BLOCKED) | Evidence`. Evidence is a DB row snippet, a network response body, a log line, or a screenshot path — not "worked". For any FAIL: exact repro steps, expected vs actual, the file:line you believe is responsible, no fix. For BLOCKED: what blocked it (MFA lockout, missing Resend key, etc.). End with the list of automated counts from Phase 0 and the git status at the end of the run (must equal the start: nothing committed, no new product files, test artefacts cleaned).

Known and accepted (do not report as bugs): `assigned_chef` is free text with no FK; no status-history table; no push notification on quote; confirm sends no email; KYC badge is informational, not a gate; the quote email re-sends on every Send quote click even when nothing changed.
