# Antigravity test brief: mandatory DBS vetting — 2026-09-22

Branch: `feat/provider-dbs-vetting` (commit `b0c6d74`)
Migration: `supabase/migrations/20260922104500_provider_dbs_documents.sql` — **already applied**
to both the local stack and hosted project `xouanfmyieodnqmmkuxi`.

Paste everything below the line into Antigravity.

---

## What you are testing

Provider vetting used to prove identity only (an ID photo and a selfie). It now also
requires a **DBS certificate** (UK Disclosure and Barring Service — a criminal-records
check). Your job is to prove the feature works end to end, and — more importantly — to
try to break the one security property it rests on.

**The security property, in one sentence:** a provider must not be able to author their
own proof.

Two values, two authors:

| Value | Author | Trust |
|---|---|---|
| `provider_documents.issued_on`, `dbs_level`, `storage_path` | the provider, at upload | **untrusted** — a claim for an admin to review |
| `profiles.dbs_verified_until` | `admin_set_provider_vetting()` only, computed in SQL | trusted — this is what the customer badge renders |

If a provider can write `expires_at`, `purged_at`, or update any document row, the whole
feature is theatre: the approval guard would just be repeating the provider's own claim,
and the admin's "Valid until …" chip would be showing a provider-supplied date back to
the reviewer. **Section 3 is the part that actually matters. Do not skip it.**

## Agents to use

- **ruflo** — use it to coordinate the run. Load its MCP tools with `ToolSearch`, then
  `swarm_init` + `agent_spawn` to run the three app surfaces (customer / provider / admin)
  in parallel, and `memory_store` each finding as you go so a later session can pick up
  the thread. Use `memory_search` first — there may already be notes on the KYC flow.
  Sections 1–3 have a strict order inside themselves, but the three *apps* can be driven
  concurrently once the fixtures exist.
- **TypeSafe Jev** (System One, `docs.typesafe.ai`) — use it for the copy-truth checks in
  section 5, not for the functional ones. Those checks are semantic judgements over page
  text ("does this page assert a DBS check as a fact about every chef?"), which is exactly
  what a typed Noul/Choice answer is for and what a string match is bad at. Do **not** use
  it to decide whether an uploaded certificate is genuine or legible — that is a human
  judgement on a criminal-records document and is deliberately out of scope.

---

## 0. Environment

Local stack, not hosted, for everything that writes data:

```bash
npx -y supabase@latest start          # Docker must be running
npx -y supabase@latest db reset       # applies migrations + seed fixtures
```

Apps (each in its own terminal):

```bash
pnpm --filter @urban-assist/customer dev   # http://localhost:3000
pnpm --filter @urban-assist/provider dev   # http://localhost:3001
pnpm --filter @urban-assist/admin    dev   # http://localhost:3002
```

**Gotchas that will otherwise eat your afternoon:**

- Never pipe the dev server (`pnpm dev | grep …`). EPIPE wedges every request after
  "Ready". Redirect to a file and poll it.
- The customer homepage caches data for 300s. Restart the dev server after code changes
  or you will be looking at a stale page and think nothing happened.
- `pnpm -r typecheck` OOMs on `apps/customer` while Docker is running. Use
  `NODE_OPTIONS=--max-old-space-size=6144`.
- `vitest` full-suite hits `spawn UNKNOWN` on Windows alongside the containers. Use
  `--no-file-parallelism`.
- GoTrue throttles repeat OTP requests for the same phone. If a login rejects, wait ~60s
  rather than hammering it.

## 1. Logins

All phone logins are Supabase **test numbers with a fixed OTP — no real SMS is sent**.
Enter the number, then `123456` as the code.

| Role | Phone | OTP | Profile id | Notes |
|---|---|---|---|---|
| Provider, approved | `447700900001` | `123456` | `a0000000-0000-4000-8000-000000000001` | Seeded with id + selfie + **dbs** (issued 30 days ago, `enhanced`) |
| Provider, pending | `447700900002` | `123456` | `a0000000-0000-4000-8000-000000000002` | **No documents** — use this one for the upload flow |
| Customer | `447700900003` | `123456` | `a0000000-0000-4000-8000-000000000003` | |
| Customer (IN) | `919876543210` | `123456` | — | |

Two of the low-numbered test phones are provider accounts, so don't assume
`447700900004+` are customers — check `profiles.role` before relying on one.

**Admin (`localhost:3002`) — credentials are NOT in this document and NOT in the repo.**
The admin app uses email + password + TOTP MFA, and there is no admin user in the seed.
Ask the repo owner for an admin login before starting section 4. If you cannot get one,
do sections 1–3 and 5, and drive the approval path through the RPC directly (section 3.4)
instead of guessing at credentials.

If the MFA step rejects a correct-looking code, the answer is in `auth.mfa_challenges`,
not the app logs — a challenge is minted at code submission, not at password entry.

## 2. Happy path — the provider flow

Sign in as the **pending** provider (`447700900002`).

1. Go to `/documents`. You should see three upload cards: government ID, selfie, and
   **"3. DBS CERTIFICATE"**.
2. On the DBS card, confirm the file input is **disabled** until you have picked a
   certificate level (Basic / Standard / Enhanced) **and** an issue date. The helper text
   should say "Add the level and issue date first". This ordering is deliberate: a DBS row
   must never be written without the issue date the admin needs to judge it.
3. The issue date input must not accept a future date (`max` = today).
4. Upload a PDF (and separately, re-test with a JPEG/PNG/WebP). Max 5 MB.
5. Confirm "SUBMIT FOR VERIFICATION" stays **disabled** until ID + selfie + DBS are all
   present *and* the background-check consent box is ticked. Remove the DBS document and
   confirm the button disables again.
6. Submit. The API response body should report `missing: []` when complete. Submit with
   only ID + selfie and confirm it reports `missing: ["dbs"]`.

Then sign in as the **approved** provider (`447700900001`) and confirm:

7. They are **not** bounced to `/onboarding`. Providers approved before DBS existed are
   deliberately grandfathered — the app-shell gate still requires only ID + selfie.
   If this provider gets locked out of the app, that is a **P1 regression**, not a pass.

**Also test:** try to upload a **PDF as the selfie**. It must be rejected with "Choose a
JPEG, PNG or WebP image." (This was a real bug — the PDF allowance was applied to every
card, including the one that is supposed to be a photograph.)

## 3. The adversarial section — this is the real test

You are the provider, signed in at `localhost:3001`. Get the session's access token out of
the browser (it is in local storage under the Supabase auth key) and hit PostgREST
directly at `http://127.0.0.1:54321/rest/v1/provider_documents`. Every one of these must
**fail with `42501`**:

1. `INSERT` a row with `expires_at` set to a far-future date.
   *Why it matters:* this is the forgery. If it succeeds, a provider certifies their own
   DBS as valid forever and the admin screen displays their date as verification.
2. `INSERT` a row with `purged_at` set.
   *Why it matters:* it would fake a completed retention purge.
3. `UPDATE` any of your own document rows (try changing `issued_on`).
   *Why it matters:* `UPDATE` is revoked outright — replacing a document is delete + insert.
4. As an **anonymous** client (anon key, no session), `SELECT` from `provider_documents`.
   Must be a hard privilege error, **not** an empty list. An empty list would mean the
   grant is gone and RLS alone is holding the door.

These must **succeed**: inserting a normal row with `provider_id`, `doc_type`,
`storage_path`, `issued_on`, `dbs_level`; and deleting your own row.

Then the **approval guard**. Each of these must refuse with `dbs_missing_or_expired`:

5. Approve a provider with ID + selfie but **no** DBS row.
6. Approve on a DBS row whose `issued_on` is **more than 12 months ago**.
7. Approve on a DBS row with `storage_path = null` (a "certificate" with no file attached).
   *Why it matters:* `storage_path` is provider-insertable and nullable (the retention cron
   nulls it), so a fileless row is the cheapest possible fake.
8. Approve on a DBS row that has already been purged (`purged_at` set).

And on success:

9. Approve with a DBS issued ~30 days ago. Then read the profile and confirm
   `dbs_verified_until` is **exactly 12 months after the issue date** and `kyc_decided_at`
   is set. The provider never supplied that date — SQL computed it.
10. Reject the provider and confirm `dbs_verified_until` is cleared back to null.

There is already a suite covering all of this at
`packages/db/src/provider-documents.db.test.ts` (12 tests). Run it, but **also do the
probes by hand** — a test that agrees with itself is weaker evidence than a live 42501:

```bash
npx vitest run packages/db/src/provider-documents.db.test.ts --no-file-parallelism
```

## 4. Admin review (`localhost:3002` → `/kyc/<providerId>`)

1. The document tab should read **"DBS CERTIFICATE"**, not `DBS`.
2. Selecting the DBS document shows its **level** and a status chip: green
   `Valid until DD/MM/YYYY`, or red `Expired …`, or amber `No issue date given`.
3. A PDF certificate must preview in the iframe; zoom and download must both work.
4. Open the reject form. The reasons list must include **"Expired DBS Certificate"** and
   **"Unacceptable / Unofficial DBS Document"**. Check the **mobile** viewport too — the
   mobile reject flow uses a `prompt()` that previously carried a hand-typed copy of the
   list. Both must now show the same six reasons.
5. Approving a provider with no valid DBS must show a readable explanation, not a raw
   error code like `dbs_missing_or_expired`.
6. If a document has been purged, the preview area must say "Certificate purged on
   DD/MM/YYYY", not "Cannot preview file".

## 5. Customer-facing truth — use Jev here

This product has a standing rule, stated in five places in `docs/`: **never claim a
verification the provider records do not back.** Three hard-coded "DBS checked" claims
shipped anyway and were rewritten in this change. Your job is to confirm they stay honest.

1. Provider profile (`/providers/<id>` on `localhost:3000`, logged out):
   - The approved seeded provider **should** show a "DBS checked" line.
   - A provider with `dbs_verified_until = null` must show **no DBS claim at all**.
   - Set `dbs_verified_until` to a past date and confirm the badge **disappears**.
2. Confirm the badge works **logged out**. This is a real trap: `anon` must hold a column
   grant on `profiles.dbs_verified_until`, and if it doesn't, the query returns empty and
   the page renders identically to "not DBS checked". A missing badge here is ambiguous —
   check the network response, not just the pixels.
3. Chef landing page (`/services/chef-on-demand`) and its FAQ.

For step 3, scrape the rendered text and put it to Jev rather than grepping. Ask, per
block of copy, a **Noul**: *"Does this text assert, as an established fact about every
chef on the platform, that they have passed a DBS check?"* Page-level copy speaks for the
whole roster, so a "yes" is a **failure** — the page may describe the DBS *requirement*
("we require a current DBS certificate from any chef working around children or vulnerable
guests"), but it must not assert the outcome for everyone. Per-person proof is the badge
in step 1. Run the same question over the trust strip, the safety list, and the FAQ answer.

Flag anything above ~0.5 for human review rather than auto-passing it.

## 6. Retention

`/api/cron/purge-dbs-scans` on the admin app deletes the stored certificate 30 days after
the vetting decision, keeping the level, issue date and `dbs_verified_until`.

- No `CRON_SECRET` set → **503**.
- Wrong bearer → **401**.
- Correct bearer → 200, file gone from the `provider_documents` bucket, row keeps its
  metadata with `storage_path = null` and `purged_at` set.
- Make the storage delete fail and confirm rows are **not** marked purged — otherwise the
  system loses track of files that are still sitting in the bucket.

## What NOT to do

- **Do not run the write probes in section 3 against the hosted project**
  (`xouanfmyieodnqmmkuxi`). Local stack only. The migration is already applied to hosted;
  it does not need your help.
- Do not "fix" `apps/provider/app/(app)/layout.tsx` to also require `dbs`. It looks
  inconsistent and it is deliberate — see the comment there. Changing it locks out every
  provider approved before this change.
- Do not re-add blanket "DBS checked" copy to marketing pages to make section 5 pass.
- Do not edit `supabase/migrations/20260922104500_*.sql`. It is applied. New migration if
  something needs changing.
- Do not use an AI judgement to decide whether a certificate is genuine or legible.

## Report back

For each finding: what you did, what you expected, what happened, and the file:line or the
exact HTTP response. Rank by severity, and put **any** section-3 failure at the top
regardless of how small it looks — a grant hole is not a cosmetic bug. Store the summary
via ruflo `memory_store` so the next session starts from it.
