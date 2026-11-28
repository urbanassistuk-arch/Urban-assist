# Plan: Portsmouth, Winchester & Fareham + boundary-safe postcode matching (rev 2)

Date: 2026-11-28. Status: not started. Supersedes the first draft after review against the code and the live database.

## What changed from rev 1

| Rev 1 | Rev 2 | Why |
| :--- | :--- | :--- |
| `operating_areas` table + RLS + `get_operating_area` RPC + `/settings/areas` admin page, plus a TS `OPERATING_CITIES` constant as fallback | TS constant only | Two sources of truth drift. Four cities do not need a CRUD screen. Add the table when ops must edit without a deploy. |
| Customer SEO, globe pins and copy in the same change | Moved to Phase 2, gated on real supply | No approved provider covers Hampshire and the coverage gate is off. Advertising it invites bookings with no candidates (honest-V1 rule). |
| "No existing rows affected" | `700` row called out | That row prefix-matches today and stops matching under the new rules. |
| Matcher had no rule for odd patterns | Unknown shapes return `false`; admin input rejects them | Sector patterns (`SW1A1`) and non-UK patterns were undefined. |
| TS and SQL matchers tested separately | One shared fixture file drives both | The two must not disagree. |
| London seeded as "Greater London" | London = inner postal areas, labelled as such | `E/EC/N/NW/SE/SW/W/WC` excludes CR, HA, BR and other outer boroughs. |

## Scope

| City | Districts |
| :--- | :--- |
| Portsmouth | `PO1` `PO2` `PO3` `PO4` `PO5` `PO6` |
| Winchester | `SO21` `SO22` `SO23` |
| Fareham | `PO14` `PO15` `PO16` `PO17` |

Core districts only. `SO31`, `SO24`, `PO7–PO9`, `PO12–PO13` are out; adding one later is a one-line change to the constant.

## Matcher rules (TS and SQL must be identical)

Normalise both inputs: uppercase, strip whitespace.

Outcode of the postcode input:
- valid full UK postcode (existing `UK_POSTCODE_RE`): everything except the last 3 characters;
- already outcode-shaped (`^[A-Z]{1,2}[0-9][A-Z0-9]?$`): itself;
- anything else: no match.

Pattern shapes:

| Pattern shape | Example | Matches when |
| :--- | :--- | :--- |
| Full postcode | `SW1A1AA` | normalised postcode equals pattern |
| Area, `^[A-Z]{1,2}$` | `SW`, `E` | outcode is the pattern followed by a digit |
| District, one digit, `^[A-Z]{1,2}[0-9]$` | `PO1`, `SW1`, `N1` | outcode equals pattern, or pattern plus one letter (`SW1A`, `N1C`) |
| District, two digits, `^[A-Z]{1,2}[0-9]{2}$` | `PO14`, `SO21` | outcode equals pattern |
| Sub-district, `^[A-Z]{1,2}[0-9][A-Z]$` | `EC1A` | outcode equals pattern |
| Anything else | `700`, `SW1A1` | never (`false`, not NULL) |

## Phase 1: matcher, SQL fix, admin tooling

### 1. `packages/utils`

- **New `src/postcode.ts`**: `normalizePostcode`, `extractUkOutcode`, `matchesPostcodePattern(postcode, pattern)`, `isValidPostcodePattern(pattern)`, and `postcodePatternsOverlap(a, b)` defined as `matches(a, b) || matches(b, a)` for the admin filter.
- **New `src/operating-areas.ts`**: `OPERATING_CITIES` (`slug`, `name`, `region`, `patterns`, `lat`, `lng`) for London (`E EC N NW SE SW W WC`, region "London (inner postal areas)"), Portsmouth, Winchester, Fareham. Helpers `findOperatingCityByPostcode` and `findOperatingCityByName` (name or region, case-insensitive).
- **New `src/postcode-fixtures.json`**: rows of `{ postcode, pattern, expected }`. Must include: `PO1` vs `PO1 1AA` / `PO14 1AA` / `PO11 0AA` / `PO19 1AA`; `PO3` vs `PO3 5AA` / `PO30 1AA`; `PO14–PO17` vs Fareham and vs `PO1–PO6`; `SO21–SO23` vs `SO20` / `SO24` / `SO14`; `SW1` vs `SW1A 1AA` / `SW10 0AA`; `N1` vs `N1 0PQ` / `N1C 4AG` / `N10 1AA`; `SW` vs `SW1A 1AA`; `SW1A1AA` exact; `700` and `SW1A1` never match; empty and null inputs.
- **New `src/postcode.test.ts`**: loops the fixture file, plus `findOperatingCityByPostcode` cases (`PO30 1AA` returns nothing).
- **Modify `src/index.ts`**: re-export both modules.

### 2. Database

**New migration `20261128120000_postcode_boundary_matching.sql`**

1. `public.postcode_matches_pattern(p_postcode text, p_pattern text) returns boolean`, `language sql immutable`, `set search_path = ''`, wrapped in `coalesce(..., false)`. Then:
   ```sql
   revoke all on function public.postcode_matches_pattern(text, text) from public, anon, authenticated;
   grant execute on function public.postcode_matches_pattern(text, text) to service_role;
   ```
   The two callers below are `security definer`, so no client role needs EXECUTE. `service_role` is for the DB test.
2. `create or replace` `is_postcode_covered`: same body, the `LIKE` line swapped for `public.postcode_matches_pattern(p_postcode, psa.postcode_pattern)`. Re-state its revoke and grant.
3. `create or replace` `get_assignment_candidates`: body taken from the **live** definition (`pg_get_functiondef`), not from an older migration file. Keep the `do $migration$` block and the `@postgis@` templating from `20261115090000`. Only the `psa` join predicate changes.

No new table, no RLS, no new RPC.

**`supabase/seed.sql`**: add three addresses (`PO1 2AB`, `SO23 9BE`, `PO16 7EB`) and give approved seed provider `a0…01` cleaning coverage for `PO1` and `PO14`. Mirror the revoke on `postcode_matches_pattern` (seed re-grants after migrations). Keep the `N1` and `SW9` rows. Do not add electrical or AC coverage to that provider.

**`packages/db/src/postcode-coverage.db.test.ts`**: loop the shared fixture file through `postcode_matches_pattern` (service role). Add: `is_postcode_covered('PO1 2AB')` true, `('PO14 1AA')` true, `('PO11 0AA')` false, `('PO19 1AA')` false, and with a `PO3` row inserted in the test, `('PO30 1AA')` false. Existing N1 and SW9 assertions stay unchanged.

**`packages/db/src/types/generated.ts`**: add `postcode_matches_pattern`.

**Live row `700`** (approved provider, test account): stops matching after the migration. It only ever matched non-UK postcodes such as the Kolkata test address. Default: leave the row and accept that. Owner can delete it separately.

### 3. Pricing and postcode API

- **`packages/domain/src/pricing/services/pricing-modifiers.ts`**: replace `postcode.startsWith(prefix)` with `matchesPostcodePattern(ctx.postcode, rule.postcode_prefix)`. `pricing_modifiers` has 0 live rows, so no live price changes.
- **`pricing-modifiers.test.ts`**: `PO1` matches `PO1 1AA`, not `PO14 1AA`; `SO21` matches `SO21 1AA`, not `SO22 5AA`. Existing `SW1`, `SW`, `E1` cases must still pass.
- **`apps/customer/app/api/postcode/[code]/route.ts`**: add `operating_city` and `operating_region` from `findOperatingCityByPostcode(result.postcode)` (pure function, no extra query). `covered` stays provider-backed and unchanged.

### 4. Admin

- **`apps/admin/lib/admin-provider-filters.ts`**: `providerIdsCoveringCityPostcodes` uses `matchesPostcodePattern`.
- **`apps/admin/lib/admin-providers.ts`**:
  - `loadProviderIdsCoveringPostcode` uses `postcodePatternsOverlap`.
  - `loadProviderIdsInCity` also resolves the query through `findOperatingCityByName` and adds providers whose patterns overlap that city's patterns. `City = Portsmouth` then works before any customer address exists.
- **`admin-provider-filters.test.ts`**: add Portsmouth, Fareham and Winchester boundary cases.
- **`apps/admin/app/(app)/providers/[providerId]/provider-operations.tsx`**: "Quick-add city" chips for Portsmouth, Winchester and Fareham, imported from the constant. A click appends the missing districts for the selected category scope. No London chip: single-letter areas fail the 2-to-8 length check and the district list is 70+ rows.
- **`apps/admin/app/api/providers/[id]/route.ts`**: validate each `postcodePattern` with `isValidPostcodePattern` in the existing Zod schema, so shapes the matcher ignores cannot be saved. Disable Save in the editor on the same check.

Not changed: `search_admin_providers` and `search_admin_customers` keep prefix `LIKE`. They are type-ahead search boxes where prefix behaviour is expected.

## Phase 2: customer-facing claims (gated)

Start only when at least one approved provider covers each city, or `NEXT_PUBLIC_COVERAGE_GATE` is on.

- `apps/customer/app/(dashboard)/page.tsx`: `LocalBusiness.areaServed` adds the three cities.
- `components/provider-globe.tsx`: three markers from the constant's coordinates.
- `services/chef-on-demand/data.ts` and `page.tsx`: add `Hampshire` to `LOCATIONS` and `areaServed`. The cuisines list stays.
- `/about`, `/coming-soon`, `site-header.tsx`: name the active cities.
- City landing pages (`/areas/...`): deferred, not in this plan.

## Verification

1. Unit tests, local:
   ```powershell
   pnpm vitest run packages/utils/src/postcode.test.ts packages/domain/src/pricing/pricing-modifiers.test.ts apps/admin/lib/admin-provider-filters.test.ts
   ```
2. `pnpm typecheck` (delete stale `tsbuildinfo` first), `pnpm security:lint`, `pnpm design:lint`.
3. DB suite on the remote Docker stack (it skips itself when no local Supabase is reachable, so a green run on this machine alone proves nothing).
4. `pnpm build` in CI or the Docker recipe; local builds run out of memory.
5. Live apply: owner confirms first. Run the DB suite before applying. The MCP renames the migration version, so reconcile the `schema_migrations` row with the file name. Prod shares this database, so the SQL change reaches production before the code does. That is safe here: the SQL change is self-contained.
6. Live checks after apply:
   ```sql
   select public.is_postcode_covered('SW1A 1AA');          -- unchanged: true
   select public.postcode_matches_pattern('PO14 1AA','PO1'); -- false
   select public.postcode_matches_pattern('PO30 1AA','PO3'); -- false
   select proacl from pg_proc where proname = 'postcode_matches_pattern';
   ```
7. Manual: `/api/postcode/PO12AB` returns `operating_city: "Portsmouth"`; `/api/postcode/PO301AA` returns `operating_city: null`. In admin, click `+ Portsmouth` on a provider, save, then `/providers?city=Portsmouth` lists that provider.
8. `graphify update .`

## Open owner decisions

1. London: inner postal areas only (default), or add outer-borough areas (BR, CR, DA, EN, HA, IG, KT, RM, SM, TW, UB, WD)? Several of those cross the Greater London boundary.
2. Row `700`: leave (default) or delete.
3. Phase 2 trigger: first approved Hampshire provider, or turning the coverage gate on.

## Separate follow-up, not in this plan

"Use my location" in `PostcodeGate` and `AddressForm`: browser geolocation, reverse lookup to the nearest postcode, then the existing address picker.
