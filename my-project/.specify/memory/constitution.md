# Urban Assist Constitution

## Core Principles

### I. Test-First (NON-NEGOTIABLE)
TDD mandatory for business logic and user flows: Tests written → User approved → Tests fail → Then implement. Red-Green-Refactor cycle strictly enforced.
- Unit/integration: `vitest run` (`pnpm test`) for `packages/domain`, `packages/lib`, `packages/integrations`.
- User flows: Playwright E2E (`pnpm e2e`, `e2e:quality`, `attack` for security routes) for booking, pay, KYC, realtime tracking.
- No feature is done with failing or skipped tests; new library contracts require contract tests.

### II. Row-Level Security Everywhere (NON-NEGOTIABLE)
Every Supabase table ships with RLS enabled, least-privilege policies, and incremental migrations in `supabase/migrations/`.
- No `service_role` bypass in app runtime except via `@urban-assist/db` factories (`getSupabaseServer`, `getSupabaseBrowser`, `createServiceRole`) with explicit justification.
- Schema changes require migration + `pnpm db:types` regen. `bootstrap.sql` is reference only, never the source of truth.
- Realtime (booking status) uses Supabase Realtime with RLS-respecting channels; no Firestore for MVP state.

### III. Shared Packages, No Duplication
Monorepo layering is law. Apps (`apps/customer:3000`, `apps/provider:3001`, `apps/admin:3002`) are thin BFF + UI shells over shared packages:
- `@urban-assist/ui` — design-only (Tailwind tokens, Button/Card Badge AppShell LiveStatusTrack Rating). No external service deps.
- `@urban-assist/db` — typed Supabase client + generated DB types only.
- `@urban-assist/lib` — universal utils (format, pricing/VAT, UK postcode). Safe for client & server.
- `@urban-assist/domain` — business logic (KYC, matching, analytics, bookings, admin services).
- `@urban-assist/integrations` — external adapters (Stripe, Upstash Redis, Firebase FCM, postcode lookup) only.
- No cross-app imports. No business logic in components. No direct Stripe/Redis/FCM SDK use outside `integrations`.

### IV. Simplicity, YAGNI
Start simple. No organizational-only libraries, no premature abstraction, no Phase-2 scaffolding in Phase-1 PRs.
- Stripe Connect payouts stay stubbed (`packages/lib/src/stripe/payouts.ts` TODO) until onboarding/transfer flow is specced — no half-wired transfers.
- Admin V1 is KYC queue + booking overview + support tickets; full auto-assignment stays manual via Supabase dashboard until specced.
- Prefer serverless-friendly primitives already in the stack over new infra.

### V. Observability & Debuggability
Text I/O where possible; structured logging required for Edge Functions (`notification-dispatch`, `match-cascade`), Stripe webhooks (`/api/stripe/webhook`), and matching/KYC transitions.
- Apps boot with console warnings for missing SDK keys; never hard-crash on optional Stripe/FCM/Redis keys locally.
- Every external call (Stripe, Upstash, FCM, postcode) has timeout, retry/error mapping, and user-safe error message. No raw SDK errors to the client.

### VI. Marketplace Trust & UK Compliance
PII, money, and identity are first-class constraints, not follow-ups:
- KYC before payout eligibility; PII minimized, never logged.
- Pricing/VAT via `packages/lib` only (single source of truth). Currency GBP, UK postcode validation required for address flows.
- Test auth uses fixed numbers (`+44 7123 456789`, `+91 98765 43210` / OTP `123456`) — never real SMS in tests.

## Technology Stack & Constraints

Locked stack (changes require constitution amendment):
- Frontend: Next.js 14 App Router (SSR for SEO), React 19, Tailwind. Dev servers build to `.next-dev`; `pnpm build`/`next start` use `.next` — never share/mix.
- Primary DB/Auth/Realtime: Supabase (PostgreSQL + Auth + RLS + Realtime + Edge Functions + pg_net scheduler + Vault for `edge_function_secret`).
- Payments: Stripe (test keys, webhook at customer `/api/stripe/webhook` with `STRIPE_WEBHOOK_SECRET` verification).
- Caching/rate-limit: Upstash Redis (`UPSTASH_REDIS_REST_URL`/`TOKEN` required on Vercel; missing = 500 by design on limited routes).
- Push: Firebase FCM (VAPID + service-account JSON). Maps/places via `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` (optional).
- Toolchain: pnpm 9 workspaces, TypeScript (shared `tsconfig.base.json`), ESLint (`.eslintrc.js`), Prettier, Vitest + Playwright + LHCI.
- New dependencies require justification; security floors in root `package.json` `pnpm.overrides` must not be loosened without a CVE review.

## Security Requirements

- RLS on every table; policies reviewed per migration. `security-lint` (`scripts/security-lint.mjs`) must pass.
- Stripe webhooks verified by signature; idempotent handlers. No payouts without verified KYC + auditable balance ledger (`payouts` table).
- Secrets only via per-app `.env` (from `.env.example`); service-role/VAPID/webhook secrets never ship to client bundles (`NEXT_PUBLIC_*` allowlist only).
- `design-lint` (`scripts/design-lint.mjs`) must pass for UI changes; no inline secrets, no raw `<img>` external URLs without allowlist.

## Development Workflow & Quality Gates

- Spec-driven: `spec → plan → tasks → implement` with review gates. Constitution supersedes plan/spec on conflict.
- Required gates on every PR: `pnpm typecheck`, `pnpm lint`, `pnpm test` (vitest). E2E (`pnpm e2e`) required for booking/pay/KYC/realtime changes; `attack` + `e2e:quality` for auth/payment/admin surface changes.
- Migrations are incremental, reversible in intent, and pushed via `pnpm db:migrate`; types regen via `pnpm db:types` in the same PR.
- Monorepo scripts are the interface (`dev:customer`, `dev:provider`, `dev:admin`, `build`, `clean`, `db:*`). No bespoke shell one-offs in CI.
- After code changes, keep derived artifacts current (DB types, `graphify update .` for the knowledge graph).
- MCP/server list edits: `.mcp.json` first, then regenerate per-tool mirrors (Cursor, VS Code, Gemini, opencode, Codex, Antigravity).

## Governance

Constitution supersedes all other practices (AGENTS.md, skill guides, ad-hoc decisions). Amendments require documentation, approval, and a migration plan.
- All PRs/reviews must verify compliance with Principles I–VI and the quality gates above; non-compliance blocks merge.
- Complexity (new package, new service, new dep, RLS exception) must be justified in the PR/spec and recorded.
- Use `docs/` (PRDs, schema, flows) as runtime guidance; conflicts resolve in favor of this constitution.
- Principle changes bump MAJOR, new sections/constraints bump MINOR, clarifications bump BUILD.

**Version**: 1.0.0 | **Ratified**: 2026-10-09 | **Last Amended**: 2026-10-09
