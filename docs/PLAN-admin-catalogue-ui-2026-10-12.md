# PLAN — Admin catalogue UI (PR6 of the admin 16-module plan)

Executor: Codex. Scope: UI only. The data layer shipped in PR5 (`feat/admin-pr5-catalogue`): the DB is now the catalogue's source of truth, and `apps/admin/lib/admin-catalog.ts` is the only write path. Do not add SQL, RPCs, or new dependencies.

## Goal

An ops admin can create, edit, deactivate, reorder and illustrate categories, subcategories and SKUs from `/services` without a deploy, and the change is visible on the customer app within seconds.

## Reuse (do not reinvent)

| Need | Use |
|---|---|
| Auth + service-role client | `requireAdminPermission('can_manage_bookings')` → `{ db, user }` (`apps/admin/lib/admin-auth.ts`) |
| Writes | `saveCatalogRow(db, user, kind, id \| null, input)`, `setCatalogActive(db, user, kind, id, active)`, `reorderCatalog(db, user, kind, ids)` from `apps/admin/lib/admin-catalog.ts`. Each validates (zod schemas `CategoryInput` / `SubcategoryInput` / `SkuInput` are exported), audits, and flushes the customer cache. They return `{ ok, error }`; never throw on bad input. |
| Image upload | `POST /api/services/media` with `multipart/form-data`: `kind`, `id`, `file` (≤ 2 MiB, webp/png/jpeg; bytes are sniffed). Returns `{ url }` and sets the row's `image_url` itself. |
| Layout primitives | `apps/admin/components/bento.tsx`: `PageHeader`, `SectionHeader` (title + `trailing` only, no subtitle), `BentoGrid`, `BentoTile`, `TableTile`, `StatusChip` (tones: success / pending / danger / accent), `BentoEmpty` |
| Form controls | `@urban-assist/ui`: `Button` (variants primary / outline / danger / ghost; sizes sm / md), `Input`, `Textarea`, `Select`, `Switch` |
| Server-action pattern | `'use server'` + zod + `redirect('?error=…')` / `?saved=…`, exactly as in `apps/admin/app/(app)/settings/platform/page.tsx` and `customers/[customerId]/page.tsx`. Two buttons on one form use bound `formAction` (Next drops the submitter's value). |
| Existing pages to extend | `apps/admin/app/(app)/services/page.tsx` (category list → subcategory links, "Add subcategory") and `services/[subcategoryId]/page.tsx` (SKU create/update forms with `audit()` helper). |

## Build

### `/services` (`services/page.tsx`)
1. Replace the category `SectionHeader` with a category card: name, slug, `is_customer_visible` chip, 7×7 `ServiceImage` (pass `imageUrl={cat.image_url}` — already wired), an **Edit** disclosure that reveals a form (name, slug, description, icon, 6-digit hex colour, min/max £, sort order, visible checkbox) submitting to a `saveCatalogRow(…, 'category', cat.id, …)` server action. Keep the "Training gated / Open category" chip.
2. **Add category** form at the top (name + slug optional + colour). `saveCatalogRow(…, 'category', null, …)`.
3. Subcategory rows gain: **Edit** (name, slug, description, icon, sort order → `saveCatalogRow('subcategory', id)`), **Active** toggle (`setCatalogActive('subcategory', id, bool)`; inactive rows render dimmed with a `pending` chip "Hidden"), and **↑ / ↓** buttons that call `reorderCatalog('subcategory', idsInNewOrder)` for that category's siblings. No drag-and-drop library.
4. Select `is_active, sort_order, image_url` on subcategories; admin lists inactive rows too (customers never see them).
5. Image: a small `<input type="file" accept="image/webp,image/png,image/jpeg">` per category / subcategory inside a client component that `fetch`es `/api/services/media` and calls `router.refresh()` on success. Show the current image via `ServiceImage` with `imageUrl`.

### `/services/[subcategoryId]`
1. Existing create/update SKU forms: migrate to `saveCatalogRow(…, 'sku', …)` (drop the local `audit()` helper and direct inserts). Add **name** and **slug** and **sort order** to the update form; keep inclusions/exclusions as line-separated text (`linesToList` / `listToLines` from `lib/admin-service-sku-copy.ts`).
2. **Active** toggle via `setCatalogActive('sku', id, bool)` (replaces the raw `is_active` checkbox) and ↑/↓ reorder via `reorderCatalog('sku', ids)`.
3. Image upload per SKU (same client component as above).
4. Deactivated subcategory banner at the top of this page ("Hidden from customers") when `is_active = false`.

### Nav / copy
- Keep the pages under `Operations → Services`. Subtitle: "Changes reach customers within seconds. Deactivate instead of deleting: bookings and provider services reference these rows."

## Guard rails
- Never `select('*')` on `service_*` tables (column grants elsewhere); name the columns.
- Never delete rows. There is no delete in the lib on purpose.
- Slug uniqueness errors come back as `{ ok: false, error: 'That slug is already used here.' }` — show them.
- Colour must be `#RRGGBB`; the schema rejects anything else.
- All writes stay in server actions; the only client component is the uploader + the reorder buttons (they can be plain `<form>`s with hidden inputs too).

## Tests
- `apps/admin/lib/admin-catalog-forms.test.ts`: the form → input mapping helpers you add (FormData → `CategoryInput` etc.).
- Playwright `e2e/tests/admin.e2e.spec.ts`: "edit a subcategory name → the customer `/browse` shows it after `/api/revalidate`" and "deactivate a subcategory → gone from customer `/browse`". The admin fixture login is `signInWithTotp` in that spec; the customer app is `APP_URLS.customer`.

## Execution (read first)

- Work on branch `feat/admin-pr6-catalogue-ui` (already created from `feat/admin-pr14-roles`, the tip of the stacked admin PRs #182–#191; it contains PR5's data layer). Do not rebase or touch other branches.
- Commit with `git commit --only <explicit paths>` — the index may hold unrelated staged files. End every commit message with `Co-Authored-By: Claude Fable 5.1 <noreply@anthropic.com>`. Never add session links.
- Before finishing, run from `apps/admin`: `NODE_OPTIONS=--max-old-space-size=4096 npx tsc --noEmit -p tsconfig.json`, `npx eslint --ext .ts,.tsx app components lib`, and from the repo root `npx vitest run apps/admin`. All three must be clean (eslint: 0 errors; warnings about pre-existing `any` are fine).
- No local Supabase stack and no Docker here: do not run `*.db.test.ts` or Playwright; CI is also billing-blocked, so local tsc/eslint/vitest is the evidence. Describe the manual acceptance steps you could not run.
- Do not apply migrations, do not edit anything under `supabase/`, do not add dependencies.
- Push the branch and open a PR with `gh pr create --base feat/admin-pr14-roles --head feat/admin-pr6-catalogue-ui`; the body ends with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.

## Acceptance
1. From `/services`: create a category, a subcategory under it, and a SKU with an uploaded image; `/browse` and the header search on the customer app list them (within 300 s, or instantly when `REVALIDATE_SECRET` is set).
2. Deactivate the subcategory: it disappears from the customer app; the admin page still lists it dimmed.
3. Reorder two subcategories: the customer category page reflects the new order.
4. Every write above appears in `/audit` with the right action code (`CATEGORY_CREATE`, `SUBCATEGORY_UPDATE`, `SKU_CREATE`, `SUBCATEGORY_DEACTIVATE`, `CATALOG_REORDER`, `SERVICE_MEDIA_UPLOAD`).
5. `pnpm --filter admin typecheck` and `pnpm --filter admin lint` clean; `vitest run apps/admin` green.
