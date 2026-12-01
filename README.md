# Urban Assist

UK home services marketplace — connect customers with vetted professionals.  
Built as a **pnpm monorepo** with Next.js 16 (`16.4.5`) · Supabase · Stripe · Upstash Redis · Firebase FCM · Resend.

---

## Directory Map

```
urban-assist/
├── apps/
│   ├── customer/        # Customer web app + Capacitor wrapper → localhost:3000
│   ├── provider/        # Provider web app + Capacitor wrapper → localhost:3001
│   └── admin/           # Admin operations panel             → localhost:3002
│
├── packages/
│   ├── ui/              # Shared design system (Tailwind tokens, components)
│   ├── db/              # Supabase server/browser clients + generated DB types
│   ├── utils/           # Universal utilities (env schema, Sentry scrubbing, formatting, pricing)
│   ├── types/           # Shared domain & API request contracts
│   ├── domain/          # Business logic (KYC, matching, analytics, bookings, chef, payouts)
│   ├── integrations/    # Stripe, Redis, Firebase FCM, Resend, and postcode adapters
│   ├── native/          # Capacitor native shell helpers (push, biometric/session vault)
│   └── config/          # Shared ESLint/TS/tooling presets
│
├── supabase/
│   ├── migrations/      # Incremental additive SQL migrations (schema, RLS, RPCs, crons)
│   ├── functions/       # Supabase Edge Functions (match-cascade, notification-dispatch, payment-release)
│   └── seed.sql         # Local development seed fixture
│
├── docs/                # PRDs, API_MAP.md, runbooks, architecture & reverse-engineering docs
├── e2e/                 # Playwright E2E + security probe suites
├── load/                # k6 / concurrency load test harnesses
├── scripts/             # Repo lint gates (security-lint, design-lint, admin bootstrap)
├── .env.example         # Canonical env template (114 documented variables)
├── pnpm-workspace.yaml
└── package.json         # Root scripts
```

---

## Apps

| App | Port | Who uses it | Purpose |
| --- | --- | --- | --- |
| `apps/customer` | **3000** | Customers | Discover services, book, track, pay, review |
| `apps/provider` | **3001** | Professionals | Onboarding, job offers, schedule, earnings |
| `apps/admin` | **3002** | Operations team | KYC review, manual assignment, payouts, refunds, moderation, support tickets |

## Shared Packages

| Package | Description |
|---|---|
| `@urban-assist/ui` | Design tokens, shared CSS variables, primitives (`Button`, `Card`, `Badge`), `AppShell`, `LiveStatusTrack`, `Rating` |
| `@urban-assist/db` | Supabase client factory (`getSupabaseServer`, `getSupabaseBrowser`, `createServiceRole`), route auth guards, generated DB types |
| `@urban-assist/utils` | Runtime env validation (`validateRuntimeEnv`), Sentry PII scrubbing, currency/date formatting, VAT/pricing |
| `@urban-assist/types` | Shared domain entities and API payload contracts |
| `@urban-assist/domain` | Business logic — KYC, matching cascade, assignment engine, bookings, chef triage, analytics, admin services |
| `@urban-assist/integrations` | External adapters — Stripe payments/Connect, Upstash Redis, Firebase FCM, Resend email, and postcode lookup |
| `@urban-assist/native` | Capacitor bridge for native Android session vault & FCM notifications |
| `@urban-assist/config` | Shared repository configuration packages |

### Package Dependency Graph

```
apps/customer ──┐
apps/provider ──┼──→ @urban-assist/db           ──→ Supabase
apps/admin    ──┤──→ @urban-assist/utils        ──→ env schema · scrubbing · formatting
                │──→ @urban-assist/types        ──→ shared contracts
                │──→ @urban-assist/domain       ──→ KYC · matching · bookings · admin
                │──→ @urban-assist/integrations ──→ Stripe · Redis · FCM · Resend · postcodes
                │──→ @urban-assist/native       ──→ Capacitor Android shell
                └──→ @urban-assist/ui           ──→ design-only, no external deps
```

---

## Quick Start

```bash
# 1. Install dependencies
pnpm install

# 2. Set up environment variables for each app (minimum Supabase URL + anon + service-role keys required at boot)
cp .env.example apps/customer/.env.local
cp .env.example apps/provider/.env.local
cp .env.example apps/admin/.env.local

# 3. Start local Supabase and push migrations
supabase start
pnpm db:migrate

# 4. Start the apps
pnpm dev:customer    # http://localhost:3000
pnpm dev:provider    # http://localhost:3001
pnpm dev:admin       # http://localhost:3002
```

Each Next.js app validates runtime environment variables at server startup via `instrumentation.ts` (`@urban-assist/utils/env`). Next production builds (`next build`) skip runtime-secret presence checks so CI builds can run without live keys.

---

## Repository Remotes & Deployment Topology

| Remote | Repository | Role |
| --- | --- | --- |
| `origin` | `Itinerant18/Urban-assist` | Primary development repo and GitHub Actions CI (`typecheck / lint`, `tests (with database)`, `build`, Playwright a11y/perf & adversarial probes) |
| `arch` | `urbanassistuk-arch/Urban-assist` | Production deployment remote wired to Vercel projects (`urbanassist.co.uk`, `provider.urbanassist.co.uk`, `admin.urbanassist.co.uk`) |

---

## How Database Migrations Reach Production

Migrations live under `supabase/migrations/` and target hosted project `xouanfmyieodnqmmkuxi`.

- **CI and Vercel do NOT run DB migrations or Edge Function deploys automatically.** Merging to `main` or deploying to Vercel only ships the Next.js applications (`apps/customer`, `apps/provider`, `apps/admin`).
- **Operator push:** database changes are applied directly from an authenticated operator workstation via `pnpm db:migrate` (wrapping `supabase db push`), and Edge Functions are deployed via `supabase functions deploy`.
- **Additive safety:** new migrations must remain backwards-compatible and additive (e.g. nullable or defaulted columns, `create policy` / `add column if not exists`) so running code and pending pushes do not break live traffic.

---

## Testing & Authentication

To log in or test the **Customer** and **Provider** apps without generating real SMS charges on local Supabase:

* **UK Test Number**: `+44 7123 456789` (Enter as country UK, number `7123456789`)
* **India Test Number**: `+91 98765 43210` (Enter as country India, number `9876543210`)
* **Fixed OTP Code**: `123456`

---

## Available Scripts

| Script | What it does |
| --- | --- |
| `pnpm dev:customer` | Start customer app in dev mode (port 3000) |
| `pnpm dev:provider` | Start provider app in dev mode (port 3001) |
| `pnpm dev:admin` | Start admin panel in dev mode (port 3002) |
| `pnpm build` | Build all apps and packages |
| `pnpm clean` | Delete every app's `.next` and `.next-dev` (use when a build cache is suspect) |
| `pnpm test` | Run Vitest unit + DB test suites |
| `pnpm lint` | Lint all apps and packages |
| `pnpm typecheck` | Type-check all apps and packages |
| `pnpm security:lint` | Run static security guards (`select('*')`, route auth coverage, `server-only`) |
| `pnpm design:lint` | Check design token and layout constraints |
| `pnpm db:types` | Regenerate TypeScript types from local Supabase schema |
| `pnpm db:migrate` | Push migrations to Supabase |

Dev servers build into `.next-dev`; `pnpm build` (and `next start`) use `.next`. The split keeps dev and production build artifacts isolated.

---

## Infrastructure Setup

### 1. Supabase (Required)

1. Configure `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`
2. Apply migrations via `pnpm db:migrate`
3. Deploy Edge Functions (`match-cascade`, `notification-dispatch`, `payment-release`) with `--no-verify-jwt` and set `EDGE_FUNCTION_SECRET` (plus `SENTRY_DSN`, `STRIPE_SECRET_KEY`, `FIREBASE_SERVICE_ACCOUNT_JSON`):

```bash
supabase functions deploy match-cascade notification-dispatch payment-release --no-verify-jwt
supabase secrets set EDGE_FUNCTION_SECRET=<value>
```

Scheduled cron triggers (`pg_cron` + `pg_net` helper `invoke_scheduled_edge_function`) read `app.settings.edge_function_url` and Vault secret `edge_function_secret`:

```sql
alter database postgres set app.settings.edge_function_url =
  'https://<project-ref>.supabase.co/functions/v1';
select vault.create_secret(
  '<value>', 'edge_function_secret', 'Bearer secret for scheduled Edge Functions'
);
```

### 2. Stripe (Payments & Connect Payouts)

1. Configure `STRIPE_SECRET_KEY`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET`, and `STRIPE_CONNECT_CLIENT_ID`
2. Point a webhook endpoint at `https://<customer-domain>/api/stripe/webhook`

### 3. Upstash Redis (Required in Production)

1. Create a Redis database at [console.upstash.com](https://console.upstash.com)
2. Set both `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` together (rate limiting + matching cache)

### 4. Resend & Twilio

1. Set both `RESEND_API_KEY` and `RESEND_FROM` for transactional email delivery
2. Set `TWILIO_AUTH_TOKEN`, `CALL_BRIDGE_NUMBER`, and `TWILIO_VOICE_WEBHOOK_URL` for SMS OTP / masked voice bridging

### 5. Firebase & Google Maps (Optional)

1. Set `NEXT_PUBLIC_FIREBASE_*` and `FIREBASE_SERVICE_ACCOUNT_JSON` for FCM push notifications and Realtime chat sync
2. Set `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` and optional `POSTCODE_LOOKUP_API_KEY` (`getAddress.io` premise lookup; `postcodes.io` works without a key)

---

## Key Technical Decisions

| Technology | Decision | Rationale |
| --- | --- | --- |
| **Frontend** | Next.js 16 (`16.4.5`, App Router) | SSR/RSC, shared workspace packages, BFF API route handlers |
| **Primary DB** | Supabase (PostgreSQL) | Relational integrity, built-in Auth + MFA (`aal2`), Row Level Security, `pg_cron` |
| **Real-time** | Supabase Realtime + Firebase RTDB | Live booking state updates and immutable booking status audit log |
| **Payments** | Stripe + Stripe Connect Express | Card PaymentIntents, webhooks, idempotent Connect payouts and refunds |
| **Caching / Rate-limit** | Upstash Redis | Serverless REST sliding-window rate limits + matching cache |
| **Push / Email** | Firebase FCM + Resend | Reliable cross-platform push and transactional email delivery |
| **Monorepo** | pnpm workspaces | Strict dependency isolation and workspace protocol linking |
