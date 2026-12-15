# Aikido scan triage — 2026-12-15

Branch `fix/aikido-security-2026-12-15`. Each DB finding was checked against the **live**
project (`xouanfmyieodnqmmkuxi`) with read-only queries, not against the files Aikido cited.
`supabase/bootstrap.sql` is a stale reference snapshot (constitution: "reference only"), and
most DB false positives come from it.

Legend: **FIXED** in this branch · **MIGRATION** authored, not applied · **FP** false positive
(live evidence) · **OPEN** real, not fixed yet · **VENDORED** third-party agent tooling · **OWNER** owner action

## 1 Improper Access Control
| # | Verdict | Evidence / change |
|---|---|---|
| 1.1 signup self-assigns role | FP | Live `handle_new_user` whitelists customer/provider only (202608170001). `authenticated` has no INSERT grant on profiles, and `trg_guard_profile_protected_columns` is live. |
| 1.2 public wallet-spend RPC | FP | `apply_wallet_credit` EXECUTE = postgres, service_role only. `wallet_balance` raises unless `auth.uid() = p_profile_id`. |
| 1.3 support issues wallet credit | FIXED | `tickets/[id]/actions/route.ts`: the credit branch now requires `can_manage_payments`. |
| 1.4 non-booking staff read chef requests | FIXED | List and detail pages use `requireAdminPermission('can_manage_bookings')`. |
| 1.5 dashboard shows all data to support | OPEN | The page is meant for every role (analyst = dashboards). Fix: gate each tile by permission. Product decision on who sees money tiles. |
| 1.6 impeccable apply write scope | VENDORED | |
| 1.7 candidates RPC exposes PII | FP | `get_assignment_candidates` EXECUTE = service_role only. Cited file is a plan doc. |
| 1.8 chat participants rewrite messages | FP | `authenticated` holds SELECT only on `messages`. |
| 1.9 impeccable journal | VENDORED | |
| 1.10 load cleanup forgeable prefix | NARROWED | `load/bootstrap-fixtures.mjs`: exact `load.*@example.com` regex. The `short_code LD-%` booking match is dropped (load users' bookings are matched by id). |
| 1.11 notification to any profile | FIXED | The `message` action 404s unless the target's `role = provider`. |
| 1.12 MFA reset of non-staff | FIXED | `resetAdminMfa` requires target `role = 'admin'`, matching `generateAdminResetLink`. |

## 2 / 5 Credentials
| # | Verdict | Notes |
|---|---|---|
| 2.1 service-role JWTs in history | OWNER | Rotation declined earlier; still treat it as compromised. |
| 5.1 Stripe keys in history · 5.2 Twilio recovery code | OWNER | Revoke the Twilio recovery code and regenerate it. Roll the historical Stripe keys. |
| 2.2, 2.3, 2.4 | VENDORED | impeccable / graphify docs |

## 3 MFA bypass
| 3.1 e2e preflight deletes admin MFA | FIXED | `scripts/e2e-chef-orchestrator.mjs`: reset only with `E2E_ALLOW_ADMIN_MFA_RESET=1`. |

## 4, 8, 10, 17, 22, 23, 26 + 9.6, 12.1, 21.2, 21.3 — impeccable / graphify
VENDORED. These are copies of the same skill in `.agents/`, `.cursor/` and `.claude/skills/`, and none of it ships in an app.
Decision needed: add an Aikido path exclusion, or untrack these directories.

## 6 Mass assignment
| 6 customers forge booking fields | FP | `authenticated` has no INSERT/UPDATE grant on bookings (column SELECT only). The status trigger is also live. |

## 7 IDOR
| 7 KYC detail reads any profile | FIXED | `getProviderKyc` adds `.eq('role','provider')`. |

## 9 Business logic
| # | Verdict | Evidence / change |
|---|---|---|
| 9.1 concurrent partial refunds | OPEN | `admin-refunds.ts` writes a stale absolute total. The webhook self-corrects later. Fix: re-read `amount_refunded` after the refund, or increment atomically. |
| 9.2 forged reviews | FP | No INSERT grant on reviews; `reviews_validate_participants` is live. |
| 9.3 `intent=save` rewrites price post-quote | FIXED | Outside `requested`, a save that changes price or payout redirects with `use_requote`. **Ops change:** draft prices on a `quoted` booking now go through Re-quote. |
| 9.4 customer skips chef quote acceptance | MIGRATION (partial — live CHECK `confirmed_requires_price` already blocks confirming with no price; the trigger closes requested→confirmed on an unsent draft price) | `20261215120000`: a BEFORE UPDATE trigger allows customers only quoted→confirmed (price set) and requested/quoted→cancelled. |
| 9.5 provider spoofs location | OPEN | Add a speed/jump check against the previous fix and reject accuracy over ~500 m. |
| 9.7 unpaid card bookings get matched | FIXED (code; edge redeploy owed) | `isBookingDispatchable` gates `sendNextOffer` and the edge cascade `sendNext`: a card booking needs a `succeeded` payment row. `payment_intent.succeeded` dispatches offers. The nightly cron (`purge-dbs-scans`) cancels unpaid card bookings older than 2h and settles them. **`match-cascade` must be redeployed** for the sweeper guard. |
| 9.8 preferred provider reorders offers | OPEN (partial) | Only already-eligible providers can be promoted. Fix: keep the preference only when there is a prior completed booking. |

## 11 Unpinned graphify
FIXED: both SKILL.md files pin `graphifyy==0.9.96`.

## 12 Sensitive data exposure
| 12.2 apksigner passwords in argv | FIXED | `env:` form instead of `pass:`. |
| 12.3 Realtime leaks admin chef fields | likely FP, payload unconfirmed | Live `realtime.apply_rls` filters with `has_column_privilege`. `admin_notes`, `chef_payout_pence` and `triage*` are not granted to authenticated. Confirm with one live UPDATE payload. |

## 13 Firebase user not rebound
FIXED: `authenticateFirebase` reuses `currentUser` only when its uid matches the custom token's uid, and signs out otherwise. `signOutFirebase()` now runs in every customer and provider logout handler.

## 14 seed-admin prints password
FIXED.

## 15 KYC storage exhaustion
MIGRATION (partial): the upload policy now also requires `user_role() = 'provider'`. Per-provider object count cap not added.

## 16 MFA limiter on Redis error
FIXED for admin login, login-IP, MFA and password: these fail closed when Redis errors. OTP and job start-code are left on the memory fallback **deliberately**: failing closed would block every customer sign-in and every job start during a Redis outage. The per-instance limit is weaker but still a limit, and the OTP 12/day phone cap still applies.

## 18 discuss amplifies paid triage
FIXED: new `chefDiscussRateLimit` (5 per hour per user+booking).

## 19 CI/CD
| 19.1 PR edits gitleaks baseline | PARTIAL | On PRs, config and baseline come from the base ref. A PR can still edit the workflow itself, so the remaining control is CODEOWNERS or a ruleset on `.github/workflows/**` and `.gitleaks*`. Legitimate baseline additions now go green only after merge. |
| 19.2 dry-run skips remote mutation gate | FIXED | Only `--reads-only` bypasses it now. |

## 20 Field-level authorization (profiles)
FIXED in code, MIGRATION `20261215130000` **not applied on purpose**. It revokes `stripe_account_id, is_blocked, kyc_decided_at, notification_prefs, bg_consent, last_seen_at` from anon/authenticated and adds `my_profile_private()` (own row, includes `id`). Session readers moved to `getOwnProfile(db, id)` (@urban-assist/db). Connect-dashboard login link now uses the service role. Admin reads were already service role. No policy, view or invoker function reads these columns (checked live). Local DB suite green, including a new 42501 assertion. **Order: deploy the app code to staging AND the prod fork first, then apply the migration.** Applying it first breaks provider pages, because the DB is shared.

## 21.1 Out-of-order dispute events
OPEN: when `dispute.created` arrives after a win, it holds the payout forever. Fix: `stripe.disputes.retrieve` in the created handler and skip the hold if already won.

## 24 Account deletion
| 24.1 storage beyond 100 objects | FIXED | The cleanup loop re-lists until a page comes back empty (bounded). |
| 24.2 anonymise RPC missing | FP | Handled (`account-service.ts:69-79`). Separate gap: if the RPC succeeds but auth delete fails, the user is left half-deleted. |
| 24.3 Firestore chat mirror survives | OPEN | Delete the user's `chat_messages` docs and the Firebase Auth user in `deleteUserAccount`. |

## 25 Open redirect
FIXED: the link regex rejects `\`, whitespace and control characters after the leading `/`.

## Migration status
- `20261215120000_aikido_db_hardening` — **APPLIED to prod 2026-12-15** after a clean local replay on remote Docker and the DB suite (133/133; 2 parallel-run flakes passed in isolation). A trigger probe confirmed: customer requested→confirmed denied, quoted→confirmed allowed. Live check: 0 TRUNCATE grants, trigger and policy present, schema_migrations row recorded.
- `20261215130000_profiles_private_columns` — authored and tested locally (DB suite green). **Not applied: waits for the app deploy** (see 20).

## Not in scan — found during verification
- **TRUNCATE granted to `authenticated` on 28 public tables** (payments, payouts, admin_user_roles…). TRUNCATE ignores RLS. PostgREST can't issue it, but nothing else stops it. MIGRATION `20261215120000` revokes it; mirrored in `seed.sql`.
- `provider_sensitive_details`: live `authenticated` still has DELETE, though seed.sql revokes it (drift). No DELETE policy, so it is inert.
- `has_admin_role(uuid, text)` is executable by authenticated, so any user can check whether another user is an admin. Low.
