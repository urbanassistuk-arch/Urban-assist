# Urban Assist — Full API Stress & Breakpoint Report (2026-11-27)

Literal measured output from `load/stress-all-apis.mjs` (`autocannon` v8.0.0, Node v25.6.0). Zero invented targets.

## Run Configuration

- Targets: customer `http://127.0.0.1:3000`, provider `http://127.0.0.1:3001`, admin `http://127.0.0.1:3002`
- Supabase Backend: `http://127.0.0.1:54341` (validated by `load/target-guard.mjs`)
- Concurrency Steps: `[10, 25, 50, 100, 200, 350, 500, 750, 1000]`
- Step Duration: `15s` · Cooldown: `5s`
- Total Manifest Routes: `103` · Tested: `55` · Skipped/Blocked: `12`

## Summary Table

| App | Method | Endpoint | Auth | Max Safe Concurrency | Peak req/s | Safe p99 (ms) | Breakpoint Concurrency | Failure Mode |
| --- | --- | --- | --- | ---: | ---: | ---: | ---: | --- |
| customer | POST | `/api/account/delete` | customer | 0 | 471.27 | N/A | 10 | 401/403 auth failure |
| customer | POST | `/api/account/email` | customer | 1000 | 416.54 | 4552 | >1000 | none (passed max step) |
| customer | POST | `/api/account/export` | customer | 0 | 568.14 | N/A | 10 | 429 rate-limit |
| customer | POST | `/api/auth/start` | anonymous | 0 | 608.87 | N/A | 10 | 429 rate-limit |
| customer | GET | `/api/auth/wrong-app` | anonymous | 1000 | 1843.4 | 633 | >1000 | none (passed max step) |
| customer | POST | `/api/bookings` | customer | 0 | 524.94 | N/A | 10 | 429 rate-limit |
| customer | POST | `/api/bookings/[id]/cancel` | customer | 500 | 298.47 | 4131 | 750 | latency > 5s |
| customer | POST | `/api/bookings/[id]/reschedule` | customer | 200 | 222.54 | 1346 | 350 | latency > 5s |
| customer | POST | `/api/bookings/[id]/retry` | customer | 0 | 240.87 | N/A | 10 | 400 state/validation |
| customer | POST | `/api/chef-bookings` | customer | 1000 | 369.6 | 3888 | >1000 | none (passed max step) |
| customer | POST | `/api/chef-bookings/[id]/respond` | customer | 750 | 233 | 4078 | 1000 | latency > 5s |
| customer | POST | `/api/chef-bookings/[id]/review` | customer | 0 | 514.34 | N/A | 10 | 429 rate-limit |
| customer | POST | `/api/csp-report` | anonymous | 1000 | 1954.94 | 945 | >1000 | none (passed max step) |
| customer | POST | `/api/fcm-token` | customer | 0 | 341.34 | N/A | 10 | 429 rate-limit |
| customer | POST | `/api/messages` | customer | 0 | 400.87 | N/A | 10 | 429 rate-limit |
| customer | POST | `/api/monitoring` | anonymous | 1000 | 2534.34 | 612 | >1000 | none (passed max step) |
| customer | GET | `/api/platform-status` | anonymous | 750 | 1997.47 | 898 | 1000 | OOM/crash |
| customer | GET | `/api/postcode/[code]` | anonymous | 0 | 1025.6 | N/A | 10 | 429 rate-limit |
| customer | POST | `/api/quote` | customer | 0 | 404.2 | N/A | 10 | 429 rate-limit |
| customer | POST | `/api/referrals/code` | customer | 1000 | 364.6 | 4003 | >1000 | none (passed max step) |
| customer | POST | `/api/report` | customer | 0 | 606.27 | N/A | 10 | 429 rate-limit |
| customer | POST | `/api/revalidate` | cron | 1000 | 1720.2 | 1029 | >1000 | none (passed max step) |
| customer | POST | `/api/reviews` | customer | 0 | 459.54 | N/A | 10 | 429 rate-limit |
| customer | POST | `/api/stripe/webhook` | webhook | 500 | 493.54 | 1863 | 750 | latency > 5s |
| customer | POST | `/api/support` | customer | 0 | 372.4 | N/A | 10 | 429 rate-limit |
| customer | POST | `/api/voice/inbound` | webhook | 750 | 323.61 | 3632 | 1000 | latency > 5s |
| provider | POST | `/api/account/delete` | provider | 0 | 345.74 | N/A | 10 | 401/403 auth failure |
| provider | POST | `/api/account/export` | provider | 0 | 372.34 | N/A | 10 | 429 rate-limit |
| provider | POST | `/api/auth/start` | anonymous | 0 | 445.47 | N/A | 10 | 429 rate-limit |
| provider | GET | `/api/auth/wrong-app` | anonymous | 1000 | 1471.47 | 982 | >1000 | none (passed max step) |
| provider | POST | `/api/cash-confirm` | provider | 750 | 259.87 | 4019 | 1000 | latency > 5s |
| provider | POST | `/api/csp-report` | anonymous | 1000 | 2202 | 668 | >1000 | none (passed max step) |
| provider | GET | `/api/earnings/balance` | provider | 350 | 241.07 | 3757 | 500 | timeout |
| provider | POST | `/api/fcm-token` | provider | 0 | 449.74 | N/A | 10 | 429 rate-limit |
| provider | DELETE | `/api/fcm-token` | provider | 1000 | 433.34 | 3535 | >1000 | none (passed max step) |
| provider | GET | `/api/health` | anonymous | 1000 | 2214.67 | 1153 | >1000 | none (passed max step) |
| provider | POST | `/api/jobs/[id]/complete` | provider | 200 | 168.2 | 3790 | 350 | latency > 5s |
| provider | POST | `/api/jobs/[id]/photo` | provider | 200 | 172.07 | 3390 | 350 | latency > 5s |
| provider | PATCH | `/api/jobs/[id]/status` | provider | 350 | 182.54 | 4925 | 500 | latency > 5s |
| provider | POST | `/api/kyc/verify` | provider | 0 | 200.47 | N/A | 10 | 429 rate-limit |
| provider | POST | `/api/location` | provider | 0 | 199.94 | N/A | 10 | 429 rate-limit |
| provider | POST | `/api/messages` | provider | 0 | 195.54 | N/A | 10 | 429 rate-limit |
| provider | POST | `/api/monitoring` | anonymous | 1000 | 2770.6 | 606 | >1000 | none (passed max step) |
| provider | PATCH | `/api/offers/[id]` | provider | 0 | 194.47 | N/A | 10 | 429 rate-limit |
| provider | POST | `/api/offers/[id]/expire` | provider | 350 | 179.27 | 4661 | 500 | latency > 5s |
| provider | POST | `/api/online` | provider | 200 | 196 | 2204 | 350 | latency > 5s |
| provider | GET | `/api/platform-status` | anonymous | 1000 | 1998.87 | 1849 | >1000 | none (passed max step) |
| provider | POST | `/api/register` | provider | 0 | 1044.54 | N/A | 10 | 429 rate-limit |
| provider | POST | `/api/reviews` | provider | 0 | 184.07 | N/A | 10 | 429 rate-limit |
| provider | POST | `/api/support` | provider | 0 | 180.8 | N/A | 10 | 429 rate-limit |
| provider | POST | `/api/training/[itemId]/complete` | provider | 200 | 158.81 | 2865 | 350 | latency > 5s |
| provider | GET | `/api/training/[itemId]/quiz` | provider | 200 | 169 | 3221 | 350 | latency > 5s |
| provider | POST | `/api/training/[itemId]/quiz` | provider | 200 | 142.54 | 3798 | 350 | latency > 5s |
| admin | GET | `/api/audit/export` | admin | 100 | 91.34 | 2924 | 200 | latency > 5s |
| admin | POST | `/api/auth/login` | anonymous | 0 | 1404.94 | N/A | 10 | 429 rate-limit |

## Skipped / Blocked Routes

| App | Method | Endpoint | Auth | Category | Reason |
| --- | --- | --- | --- | --- | --- |
| customer | POST | `/api/bookings/[id]/pay` | customer | payment | Calls external Stripe paymentIntents API; STRIPE_SECRET_KEY disabled locally to satisfy hard safety rule 3 (no live payments). |
| customer | POST | `/api/firebase/token` | customer | auth | Requires FIREBASE_SERVICE_ACCOUNT_JSON; Firebase disabled locally to guarantee zero live FCM/Firestore traffic. |
| customer | POST | `/api/tips` | customer | payment | Calls external Stripe createTipIntent API; STRIPE_SECRET_KEY disabled locally to satisfy hard safety rule 3. |
| provider | POST | `/api/firebase/token` | provider | auth | Requires FIREBASE_SERVICE_ACCOUNT_JSON; Firebase disabled locally to guarantee zero live FCM/Firestore traffic. |
| provider | POST | `/api/stripe/connect/dashboard` | provider | payment | Calls external Stripe Connect accounts.createLoginLink API; STRIPE_SECRET_KEY disabled locally. |
| provider | POST | `/api/stripe/connect/onboard` | provider | payment | Calls external Stripe Connect accountLinks/accounts API; STRIPE_SECRET_KEY disabled locally. |
| provider | POST | `/api/stripe/payout` | provider | payment | Calls external Stripe Connect transfer API; STRIPE_SECRET_KEY disabled locally. |
| admin | POST | `/api/auth/password` | admin | auth | Blocked at c=1 dry-run by pre-existing app bug: apps/admin/app/api/auth/password/route.ts:69 calls throwaway.auth.signOut() (global scope) which revokes the caller session before sessionDb.auth.updateUser() on line 71, returning 400 {"error":"Auth session missing!"}. |
| admin | POST | `/api/financials/connect-link` | admin | payment | Calls external Stripe Connect accountLinks API; STRIPE_SECRET_KEY disabled locally. |
| admin | POST | `/api/financials/payout` | admin | payment | Calls external Stripe Connect transfer API; STRIPE_SECRET_KEY disabled locally. |
| admin | POST | `/api/payments/[id]/refund` | admin | payment | Calls external Stripe refund API; STRIPE_SECRET_KEY disabled locally. |
| admin | POST | `/api/services/media` | admin | write | Blocked in local HTTP Supabase: Postgres constraint service_skus_image_url_check requires image_url LIKE 'https://%', rejecting local Storage URLs (http://127.0.0.1:54341/...). Also note apps/admin/lib/admin-catalog.ts:239 uses ${Date.now()}.${ext} with upsert:false, causing same-ms Storage upload collisions on HTTPS staging. |

## Measured Breakpoints Ranked (Lowest Concurrency First)

- **provider `POST /api/support`**: breakpoint @ `10` (429 rate-limit), peak safe req/s=`180.8`, max p99=`309ms`
- **provider `POST /api/location`**: breakpoint @ `10` (429 rate-limit), peak safe req/s=`199.94`, max p99=`274ms`
- **provider `POST /api/reviews`**: breakpoint @ `10` (429 rate-limit), peak safe req/s=`184.07`, max p99=`273ms`
- **provider `POST /api/messages`**: breakpoint @ `10` (429 rate-limit), peak safe req/s=`195.54`, max p99=`265ms`
- **provider `POST /api/kyc/verify`**: breakpoint @ `10` (429 rate-limit), peak safe req/s=`200.47`, max p99=`261ms`
- **provider `PATCH /api/offers/[id]`**: breakpoint @ `10` (429 rate-limit), peak safe req/s=`194.47`, max p99=`259ms`
- **customer `POST /api/bookings/[id]/retry`**: breakpoint @ `10` (400 state/validation), peak safe req/s=`240.87`, max p99=`109ms`
- **provider `POST /api/account/delete`**: breakpoint @ `10` (401/403 auth failure), peak safe req/s=`345.74`, max p99=`58ms`
- **customer `POST /api/fcm-token`**: breakpoint @ `10` (429 rate-limit), peak safe req/s=`341.34`, max p99=`55ms`
- **provider `POST /api/account/export`**: breakpoint @ `10` (429 rate-limit), peak safe req/s=`372.34`, max p99=`49ms`
- **customer `POST /api/quote`**: breakpoint @ `10` (429 rate-limit), peak safe req/s=`404.2`, max p99=`48ms`
- **provider `POST /api/auth/start`**: breakpoint @ `10` (429 rate-limit), peak safe req/s=`445.47`, max p99=`48ms`
- **customer `POST /api/messages`**: breakpoint @ `10` (429 rate-limit), peak safe req/s=`400.87`, max p99=`43ms`
- **customer `POST /api/support`**: breakpoint @ `10` (429 rate-limit), peak safe req/s=`372.4`, max p99=`42ms`
- **provider `POST /api/fcm-token`**: breakpoint @ `10` (429 rate-limit), peak safe req/s=`449.74`, max p99=`42ms`
- **customer `GET /api/postcode/[code]`**: breakpoint @ `10` (429 rate-limit), peak safe req/s=`1025.6`, max p99=`40ms`
- **customer `POST /api/reviews`**: breakpoint @ `10` (429 rate-limit), peak safe req/s=`459.54`, max p99=`40ms`
- **customer `POST /api/account/delete`**: breakpoint @ `10` (401/403 auth failure), peak safe req/s=`471.27`, max p99=`39ms`
- **customer `POST /api/account/export`**: breakpoint @ `10` (429 rate-limit), peak safe req/s=`568.14`, max p99=`33ms`
- **customer `POST /api/auth/start`**: breakpoint @ `10` (429 rate-limit), peak safe req/s=`608.87`, max p99=`32ms`
