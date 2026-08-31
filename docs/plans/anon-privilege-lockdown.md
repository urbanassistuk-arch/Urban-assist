# Plan: revoke `anon` / `authenticated` privileges granted by Supabase default ACL

Hand this to opencode. Every fact below was verified against the live database on
2026-08-31; the "Verified" lines say how. Do not skip Phase 0 — it is the snapshot
you diff against in Phase 4.

---

## The bug

`ALTER DEFAULT PRIVILEGES` on the remote grants **every newly created object in
`public`** to `anon` and `authenticated` automatically:

```
grantor=postgres schema=public objtype=f  →  postgres=X | anon=X | authenticated=X | service_role=X
grantor=postgres schema=public objtype=r  →  postgres=arwdDxtm | anon=arwdDxtm | authenticated=arwdDxtm | service_role=arwdDxtm
```

Verified: `select * from pg_default_acl where defaclobjtype in ('f','r')`.

Consequence: **43 SECURITY DEFINER functions are executable by `anon`.**
SECURITY DEFINER runs as the owner, so it bypasses RLS entirely.

### Why the round-5 fix did not hold

`202608170001_security_audit_round5_fixes` **is applied** (confirmed in
`supabase_migrations.schema_migrations`). It contains:

```sql
revoke all on function public.get_assignment_candidates(uuid) from public;
grant execute on function public.get_assignment_candidates(uuid) to service_role;
```

That revoke targets the `PUBLIC` pseudo-role. The default ACL grants to `anon` and
`authenticated` as **named roles**, and `REVOKE ... FROM PUBLIC` does not remove a
named-role grant. So the revoke was a no-op.

Verified: `get_assignment_candidates` ACL today is
`postgres=X/postgres | anon=X/postgres | authenticated=X/postgres | service_role=X/postgres`,
and `has_function_privilege('anon', oid, 'EXECUTE')` returns `true`.

**Every revoke in this plan must name `anon, authenticated` explicitly.** A
`FROM PUBLIC` revoke will silently do nothing and you will believe you fixed it.

### Unguarded and reachable by anon

The 6 `admin_*` functions check `is_admin_user()` / `auth.uid()` internally, so they
fail closed — defence-in-depth only. These five have **no internal guard**:

| Function | Exposure |
|---|---|
| `get_assignment_candidates` | Provider PII: `full_name`, `email`, `earnings_pence`, ratings |
| `get_admin_analytics` | Revenue, refund totals, business metrics |
| `apply_wallet_credit` | Writes wallet credit |
| `clear_booking_payout_hold` | Clears the hold stopping disputed/partially-refunded payouts |
| `redeem_promo_code` | Promo redemption |

Verified: `pg_get_functiondef()` searched for `is_admin_user|has_admin_role|admin_has_permission|auth.uid()`.

### Table-level

48 tables in `public`: `anon` has SELECT on 39, and INSERT/UPDATE/DELETE on 29.
RLS is the only thing standing between `anon` and those 29.

One table has anon write **and no RLS**: `spatial_ref_sys` (PostGIS reference data —
low value, but a real unauthenticated write primitive).

`commission_rules`, `pricing_modifiers`, `stripe_webhook_events` have RLS enabled
with **zero policies** — that is deny-all for anon/authenticated and safe, since
`service_role` bypasses RLS. Leave them; they are INFO-level advisor noise.

---

## Phase 0 — snapshot (read-only, run first, save the output)

```sql
-- 0a. function privileges before
select p.proname, p.pronargs,
       has_function_privilege('anon', p.oid,'EXECUTE') as anon_x,
       has_function_privilege('authenticated', p.oid,'EXECUTE') as auth_x
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' order by 1,2;

-- 0b. table privileges before
select c.relname, c.relrowsecurity,
       has_table_privilege('anon',c.oid,'SELECT') as anon_sel,
       has_table_privilege('anon',c.oid,'INSERT') as anon_ins,
       has_table_privilege('anon',c.oid,'UPDATE') as anon_upd,
       has_table_privilege('anon',c.oid,'DELETE') as anon_del
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relkind='r' order by 1;
```

---

## Phase 1 — the migration

Create `supabase/migrations/<timestamp>_revoke_anon_function_execute.sql`.

**Do not use `apply_migration` via MCP — it renames the migration version.** Write
the file, then `supabase db push`.

### 1a. KEEP — do not revoke these

**RLS-policy helpers (4).** Postgres evaluates RLS policy expressions as the
*calling* role. Revoking these breaks every query against the listed tables with
`permission denied for function`. This is the single most dangerous mistake in this
plan.

| Function | Used in policies on |
|---|---|
| `user_role` | admin_permissions, analytics_events, audit_log, bookings, chef_bookings, payments, profiles, provider_documents, provider_sensitive_details, support_tickets (12 policies) |
| `admin_has_permission` | analytics_events, audit_log, bookings, chef_bookings, payments, profiles, provider_documents, provider_sensitive_details, support_tickets (11 policies) |
| `has_admin_role` | admin_roles, admin_user_roles, provider_admin_notes, provider_service_areas (5 policies) |
| `is_admin_user` | admin_roles, booking_integration_outbox, booking_status_logs, notification_delivery_outbox, otp_verifications (5 policies) |

Verified by matching `pg_policies.qual`/`with_check` against every anon-executable
function name.

**Genuine anon caller (1):** `chef_social_proof` — `apps/customer/lib/chef-social-proof.ts:26`
uses `createAnonServer`. Keep `anon` EXECUTE.

**Genuine authenticated caller (1):** `wallet_balance` — called via
`getSupabaseServer()` (user session) from `apps/customer/app/(dashboard)/account/page.tsx:26`
and `apps/customer/app/(dashboard)/book/[serviceId]/page.tsx:70`. Keep
`authenticated` EXECUTE; revoke `anon`.

**PostGIS (3):** the three `st_estimatedextent` overloads are extension-owned.
Leave them alone.

### 1b. REVOKE from `anon, authenticated`

All are called only from `createServiceRole()` clients (admin app, domain services,
Stripe webhook) — verified by reading every `.rpc(` call site, or they are trigger
functions, which do not need an EXECUTE grant at all because triggers run as the
table owner.

```sql
-- Admin RPCs (internally guarded; this is defence in depth)
revoke execute on function public.admin_add_provider_note(uuid, text, uuid, inet, text) from anon, authenticated;
revoke execute on function public.admin_configure_provider(uuid, uuid[], jsonb, uuid, inet, text) from anon, authenticated;
revoke execute on function public.admin_set_customer_blocked(uuid, boolean, uuid, inet, text) from anon, authenticated;
revoke execute on function public.admin_set_provider_blocked(uuid, boolean, uuid, inet, text) from anon, authenticated;
revoke execute on function public.admin_set_provider_vetting(uuid, text, uuid, inet, text) from anon, authenticated;
revoke execute on function public.set_admin_user_roles(uuid, uuid[], uuid, inet, text) from anon, authenticated;

-- Unguarded, highest priority
revoke execute on function public.get_assignment_candidates(uuid) from anon, authenticated;
revoke execute on function public.get_admin_analytics() from anon, authenticated;
revoke execute on function public.get_admin_action_logs() from anon, authenticated;
revoke execute on function public.apply_wallet_credit(uuid, integer, uuid) from anon, authenticated;
revoke execute on function public.clear_booking_payout_hold(uuid) from anon, authenticated;
revoke execute on function public.set_booking_payout_hold(uuid, text) from anon, authenticated;
revoke execute on function public.redeem_promo_code(text, uuid) from anon, authenticated;
revoke execute on function public.release_promo_code(text, uuid) from anon, authenticated;
revoke execute on function public.claim_booking_for_provider(uuid, uuid) from anon, authenticated;
revoke execute on function public.append_admin_action_log(uuid, text, text, jsonb, inet, text) from anon, authenticated;
revoke execute on function public.record_booking_status_sync(uuid, text) from anon, authenticated;
revoke execute on function public.refresh_provider_training_eligibility(uuid) from anon, authenticated;

-- Trigger functions: triggers execute as table owner, no grant needed
revoke execute on function public.handle_new_user() from anon, authenticated;
revoke execute on function public.handle_new_admin() from anon, authenticated;
revoke execute on function public.guard_profile_protected_columns() from anon, authenticated;
revoke execute on function public.guard_provider_service_training() from anon, authenticated;
revoke execute on function public.log_booking_status_change() from anon, authenticated;
revoke execute on function public.log_kyc_change() from anon, authenticated;
revoke execute on function public.log_payment_status_change() from anon, authenticated;
revoke execute on function public.log_profile_role_change() from anon, authenticated;
revoke execute on function public.recompute_acceptance() from anon, authenticated;
revoke execute on function public.bookings_fill_duration() from anon, authenticated;
revoke execute on function public.rls_auto_enable() from anon, authenticated;
revoke execute on function public.trigger_support_webhook() from anon, authenticated;

-- Internal helpers (called inside SECURITY DEFINER bodies, which run as owner)
revoke execute on function public.commission_bps(uuid) from anon, authenticated;
revoke execute on function public.create_booking_start_code() from anon, authenticated;
revoke execute on function public.provider_has_conflicting_booking(uuid, timestamptz, timestamptz, uuid) from anon, authenticated;
revoke execute on function public.provider_is_training_eligible(uuid, uuid) from anon, authenticated;

-- wallet_balance: keep authenticated, drop anon
revoke execute on function public.wallet_balance(uuid) from anon;

-- Table: the one anon-writable table with no RLS
revoke insert, update, delete on public.spatial_ref_sys from anon, authenticated;
```

> **Signatures are placeholders.** Do not trust the argument lists above — I read
> them from advisor output, not from `pg_proc` for every one. Generate the exact
> `revoke` statements from the catalog instead:
>
> ```sql
> select format('revoke execute on function public.%I(%s) from anon, authenticated;',
>               p.proname, pg_get_function_identity_arguments(p.oid))
> from pg_proc p join pg_namespace n on n.oid=p.pronamespace
> where n.nspname='public'
>   and has_function_privilege('anon', p.oid,'EXECUTE')
>   and p.proname not in ('user_role','admin_has_permission','has_admin_role',
>                         'is_admin_user','chef_social_proof','wallet_balance',
>                         'st_estimatedextent');
> ```
> Paste that output into the migration. That is the authoritative list.

### 1c. Stop the bleeding — the part that makes this stick

Without this, the next `create function` re-grants `anon` and you are back here.

```sql
alter default privileges in schema public revoke execute on functions from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
```

Run these **as the `postgres` role**, since `pg_default_acl.defaclrole = postgres`
is the entry that matters. `ALTER DEFAULT PRIVILEGES` only affects the grantor who
runs it.

> **Consequence, and it is not small:** every future table then starts with no
> `anon`/`authenticated` grants, so new tables need an explicit
> `grant select on <table> to authenticated;` to be readable by the app. RLS alone
> will not be enough. Decide whether the team wants that discipline before you run
> it. If not, skip 1c and accept that 1b must be re-run after every migration that
> creates a function.

---

## Phase 2 — verify the app still works

The revokes are the risky part. Exercise these paths against a preview deploy or
local stack **before** pushing to the production project:

1. **Signed-out browse** — `/`, `/browse`, `/services/*`, a chef page. Catches a
   bad `chef_social_proof` or `user_role` revoke. A broken RLS helper shows up as
   `permission denied for function user_role`.
2. **Customer sign-in via OTP** — catches `handle_new_user` and `is_admin_user`
   (middleware, `packages/db/src/middleware.ts:107`).
3. **Account page + booking flow** — catches `wallet_balance`. Both call it with a
   user session, so `authenticated` must survive.
4. **Complete a card booking** — catches `redeem_promo_code`, `apply_wallet_credit`,
   `create_booking_start_code`, `bookings_fill_duration`.
5. **Admin app**: analytics page, audit page, assignment panel, KYC vetting —
   catches `get_admin_analytics`, `get_admin_action_logs`,
   `get_assignment_candidates`, `admin_set_provider_vetting`. All should still work
   because the admin app uses `createServiceRole()`.
6. **Stripe webhook** — `set_booking_payout_hold` / `clear_booking_payout_hold` at
   `apps/customer/app/api/stripe/webhook/route.ts:284,306`. Uses `createServiceRole()`.

Then re-run Phase 0's queries and diff. Expect `anon_x = false` everywhere except
the six kept functions.

## Phase 3 — mirror into `seed.sql`

`supabase/seed.sql` re-grants DML after migrations on `db reset`. Every revoke added
here must be mirrored there, or a local reset silently reopens the hole and the next
developer's local DB disagrees with production.

## Phase 4 — rollback

Revokes are reversible. If Phase 2 fails, re-grant the specific function from the
Phase 0 snapshot:

```sql
grant execute on function public.<name>(<args>) to authenticated;  -- or anon
```

Do not blanket re-grant everything; re-grant only what the failing path needs, and
record why in the migration comment.

---

## Gaps I could not close — verify these yourself

1. **Live exploitability was never proven.** The sandbox blocked my outbound
   `curl`, so "anon can read provider PII" rests on catalog privileges, not a 200
   response. Confirm before deciding severity:
   ```
   curl -s -X POST "$NEXT_PUBLIC_SUPABASE_URL/rest/v1/rpc/get_admin_analytics" \
     -H "apikey: $NEXT_PUBLIC_SUPABASE_ANON_KEY" -H "Content-Type: application/json" \
     -d '{}' -w "\nHTTP %{http_code}\n"
   ```
   PostgREST may still refuse on other grounds. A 200 with data confirms it; a 401/404
   downgrades the finding to defence-in-depth.
2. **`commission_bps` may be referenced by a view or generated column**, which the
   RLS-policy scan would not catch. Check `pg_views` and `pg_attrdef` before revoking it.
3. **`refresh_provider_training_eligibility` has 4 call sites.** I confirmed
   `apps/provider/app/(app)/training/page.tsx:17` uses `createServiceRole()`. Check the
   other three (`performance/page.tsx:18`, `api/training/[itemId]/complete/route.ts:84`,
   `api/training/[itemId]/quiz/route.ts:138`) before revoking `authenticated`.
4. **Which environment is this?** `apps/customer/.env` points at
   `xouanfmyieodnqmmkuxi.supabase.co`, and that is the project my read-only queries
   ran against. Vercel production has previously pointed at a *different, dead*
   project. Confirm the deployed bundle's project ref before assuming this plan
   targets production.
5. **`booking_customer_name` is not in the anon-executable list** — the newest
   migration (`20260831045534`) got its grants right. Use it as the reference pattern
   for new functions.
