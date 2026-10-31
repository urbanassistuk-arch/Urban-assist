# Dependabot wave 6: clear the 30 open security alerts

Plan and outcome for clearing all 30 Dependabot security alerts on `main` across 9 packages.

## Facts (established 2026-10-31)

- 30 alerts surfaced across 9 packages on `main`.
- All 30 vulnerabilities have official upstream patched releases available. No dismissals were required.
- Target packages and resolved versions:
  1. `next` (14 alerts: #179–#189, #191, #192, #194; Critical/High): bumped to `16.4.1` (GHSA-673q-mjm6-r5xr, GHSA-2464-fhr4-w9xw, GHSA-p3m5-59mp-jv5r).
  2. `undici` (6 alerts: #201, #203, #204, #205, #206, #207; High/Med): floored `undici@<8.12.2` → `8.12.2` (GHSA-4w7w-5xrc-9h26, GHSA-2m5v-pch6-74hx, GHSA-qrxm-fqhp-jwvm, GHSA-9fm3-97px-rjf6, GHSA-55wc-3pg8-jfw6, GHSA-f72v-6w45-q472).
  3. `fast-uri` (4 alerts: #197, #198, #199, #200; Med/Low): floored `fast-uri@<3.1.9` → `3.1.9` (GHSA-w74x-v6f9-j3xg, GHSA-xhq7-xmqj-769h, GHSA-wjr9-j795-jxcr, GHSA-333x-w4r6-6crp).
  4. `body-parser` (1 alert: #196; High): floored `body-parser@<1.20.9` → `1.20.9` (GHSA-27r3-jxmh-p828).
  5. `zod` (1 alert: #195; High): bumped/floored `zod@<4.6.6` → `4.6.6` / `4.6.7` (GHSA-mrhx-c7xc-m3w5).
  6. `re2js` (1 alert: #208; High): floored `re2js@<2.8.7` → `2.8.7` (GHSA-gg6h-894w-4m9c).
  7. `qs` (1 alert: #202; Med): raised existing floor `qs@<6.16.0` to `qs@<6.16.1` → `6.16.1` (GHSA-6pq8-jhm2-2vcw).
  8. `ip-address` (1 alert: #193; Med): raised existing floor `ip-address@<10.7.1` to `ip-address@<10.7.4` → `10.7.4` (GHSA-rxp7-6hxx-x8q5).
  9. `vite` (1 alert: #190; Low): floored `vite@8.2.4` (GHSA-9jrq-w75r-8gcw).

| Alert | Sev | Package (resolved → fix) | Reaches us via | Action |
|---|---|---|---|---|
| #179–#189, #191, #192, #194 | **critical** / high | next 16.3.8 → 16.4.1 | direct workspace dependency (`apps/*`, `packages/*`) | bump direct manifests + floor |
| #201, #203–#207 | high / med | undici 8.11.2 → 8.12.2 | jsdom 30.1.2 (dev/test) | floor |
| #197–#200 | med / low | fast-uri 3.1.8 → 3.1.9 | @sentry/nextjs → webpack → schema-utils → ajv | floor |
| #196 | high | body-parser 1.20.6 → 1.20.9 | @lhci/cli → express | floor |
| #195 | high | zod 4.6.5 → 4.6.6+ (4.6.7) | domain, utils, apps | bump manifests + floor |
| #208 | high | re2js 2.8.6 → 2.8.7 | firebase 12.19.0 → @firebase/firestore | floor |
| #202 | medium | qs 6.16.0 → 6.16.1 | @lhci/cli → express | raise existing floor |
| #193 | medium | ip-address 10.7.1 → 10.7.4 | @lhci/cli → puppeteer-core → proxy-agent → socks | raise existing floor |
| #190 | low | vite 8.2.0 → 8.2.4 | vitest 4.1.11, @vitejs/plugin-react, boneyard-js | floor |

## Changes Made

1. **Root `package.json`**:
   - `pnpm.overrides`:
     - Updated `qs@<6.16.0` → `qs@<6.16.1`: `6.16.1`
     - Updated `ip-address@<10.7.1` → `ip-address@<10.7.4`: `10.7.4`
     - Added `undici@<8.12.2`: `8.12.2`
     - Added `fast-uri@<3.1.9`: `3.1.9`
     - Added `body-parser@<1.20.9`: `1.20.9`
     - Added `re2js@<2.8.7`: `2.8.7`
     - Added `zod@<4.6.6`: `4.6.6`
     - Added `vite`: `8.2.4`
   - Added `"vite": "8.2.4"` to root `devDependencies` to satisfy peer dependencies cleanly.
   - Documented Wave 6 in `"//"` justification string with GHSA IDs.
2. **Workspace package manifests**:
   - `apps/admin/package.json`: `next` → `16.4.1`, `zod` → `^4.6.6`
   - `apps/customer/package.json`: `next` → `16.4.1`, `zod` → `^4.6.6`
   - `apps/provider/package.json`: `next` → `16.4.1`, `zod` → `^4.6.6`
   - `packages/db/package.json`: `next` (peer & dev) → `16.4.1`
   - `packages/ui/package.json`: `next` (dev) → `16.4.1`
   - `packages/domain/package.json`: `zod` → `^4.6.6`
   - `packages/utils/package.json`: `zod` → `^4.6.6`
3. **Design lint ratchet fix**:
   - `apps/customer/components/services/sku-options.tsx`: removed redundant `min-h-11` from `<label className="tap flex ...">` (the `tap` utility enforces touch target height without conflicting with `tapWithSmallMinH`).
4. **Test suite consistency**:
   - `apps/customer/__tests__/chef-e2e.ts`: added `supabaseReachable` probe with `describe.skipIf(!reachable)` consistent with `packages/db/src/rls.db.test.ts`.

## Verification Outcomes

- `pnpm typecheck`: Exit 0 (all 11 packages and 3 Next.js applications typecheck with zero errors).
- `pnpm lint`: Exit 0 (0 errors, warnings within baseline).
- `pnpm design:lint`: Exit 0 (`design-lint: OK (at or under all ratchet thresholds)`).
- `pnpm security:lint`: Exit 0 (all 7 security checks passed).
- `pnpm test`: Exit 0 (147 test suites passed, 23 skipped, 848 unit tests passed).
- `pnpm exec lhci --version`: Exit 0 (`0.15.1`).
- `pnpm audit --prod --audit-level=high`: Exit 0 (0 high or critical vulnerabilities).
- Lockfile diff: `+336 / -287` lines in `pnpm-lock.yaml`, moving only the targeted dependency trees.
