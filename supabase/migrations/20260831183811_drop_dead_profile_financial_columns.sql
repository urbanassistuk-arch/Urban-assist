-- Drop six dead columns from public.profiles.
--
-- The policy `read provider public fields` is qual: (role = 'provider') with no
-- column restriction. RLS filters ROWS, never COLUMNS, so despite its name every
-- provider row was readable in full by anon (closed in 20260831183444 with
-- column grants) and remained readable in full by `authenticated`.
--
-- After the anon fix, the remaining exposure was entirely in these six columns,
-- and they are dead:
--   * 0 non-null values across all 8 rows in profiles
--   * 0 views, functions, policies, indexes or constraints reference them
--     (checked pg_views, pg_proc, pg_policies, pg_indexes, pg_constraint)
--   * apps/provider/app/api/register/route.ts:105 validates this data and writes
--     it to provider_sensitive_details via service_role — never to profiles
--
-- Dropping beats revoking here. Column grants are per-role, not per-policy, so a
-- revoke would break `select('*')` on a user's OWN profile at seven call sites:
--   apps/customer/app/(dashboard)/account/page.tsx:17
--   apps/customer/app/(dashboard)/account/account-client.tsx:155
--   apps/provider/app/(app)/account/page.tsx:67
--   apps/provider/app/(app)/documents/page.tsx:13
--   apps/provider/app/(app)/page.tsx:32
--   apps/provider/app/(app)/performance/page.tsx:25
--   apps/provider/lib/provider-data.ts:53
-- Removing the columns closes the exposure with no app change, and leaves nothing
-- to accidentally re-grant later.
--
-- apps/provider/app/(app)/jobs/[id]/invoice/page.tsx:40 documents the workaround
-- this makes unnecessary: booking_customer_name() was written as a SECURITY
-- DEFINER function precisely because an embedded profiles join would have
-- exposed these columns in the same row.
--
-- provider_sensitive_details remains the system of record, with its own RLS and
-- UPDATE revoked from anon/authenticated (202608170001).
--
-- Reversal: re-add the columns. There is no data to restore — all six were NULL
-- in every row at the time of the drop.

alter table public.profiles
  drop column nino,
  drop column utr_number,
  drop column bank_sort_code,
  drop column bank_account_number,
  drop column bank_account_holder_name,
  drop column date_of_birth;

-- Verified after apply:
--   authenticated `select *` on own profile          -> OK (all 7 call sites safe)
--   anon `select id, full_name, rating_avg` provider -> OK (public pages work)
--   anon `select email`                              -> permission denied
