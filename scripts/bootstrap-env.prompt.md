# Urban Assist — Bootstrap Environment Files

You are setting up the `.env` files for an urban-assist monorepo.
The project root is `C:\workspace\urban-assist` (or wherever the repo was cloned).

## Instructions

Create these 4 env files. Every variable that has a value below must be written **exactly** as shown.

---

### File 1: `apps/customer/.env`

```env
# Supabase
NEXT_PUBLIC_SUPABASE_URL=https://<your-project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key

# Firebase (push notifications only)
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
NEXT_PUBLIC_FIREBASE_APP_ID=
FIREBASE_SERVICE_ACCOUNT_JSON=

# Stripe
STRIPE_SECRET_KEY=
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=
STRIPE_WEBHOOK_SECRET=
STRIPE_CONNECT_CLIENT_ID=

# Upstash Redis
UPSTASH_REDIS_REST_URL=https://<your-redis-instance>.upstash.io
UPSTASH_REDIS_REST_TOKEN=your-upstash-redis-token

# Maps / address lookup
NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=
POSTCODE_LOOKUP_API_KEY=

# App config
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_DEFAULT_CURRENCY=GBP
NEXT_PUBLIC_VAT_RATE=0.20
```

---

### File 2: `apps/provider/.env`

```env
# Supabase
NEXT_PUBLIC_SUPABASE_URL=https://<your-project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key

# Firebase (push notifications only)
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
NEXT_PUBLIC_FIREBASE_APP_ID=
FIREBASE_SERVICE_ACCOUNT_JSON=

# Stripe
STRIPE_SECRET_KEY=
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=
STRIPE_WEBHOOK_SECRET=
STRIPE_CONNECT_CLIENT_ID=

# Upstash Redis
UPSTASH_REDIS_REST_URL=https://<your-redis-instance>.upstash.io
UPSTASH_REDIS_REST_TOKEN=your-upstash-redis-token

# Maps / address lookup
NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=
POSTCODE_LOOKUP_API_KEY=

# App config
NEXT_PUBLIC_APP_URL=http://localhost:3001
NEXT_PUBLIC_DEFAULT_CURRENCY=GBP
NEXT_PUBLIC_VAT_RATE=0.20
```

---

### File 3: `apps/admin/.env`

```env
# Supabase
NEXT_PUBLIC_SUPABASE_URL=https://<your-project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key

# Firebase
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
NEXT_PUBLIC_FIREBASE_APP_ID=
NEXT_PUBLIC_FIREBASE_VAPID_KEY=
FIREBASE_SERVICE_ACCOUNT_JSON=

# Stripe
STRIPE_SECRET_KEY=
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=
STRIPE_WEBHOOK_SECRET=
STRIPE_CONNECT_CLIENT_ID=

# Upstash Redis
UPSTASH_REDIS_REST_URL=https://<your-redis-instance>.upstash.io
UPSTASH_REDIS_REST_TOKEN=your-upstash-redis-token

# Maps / address lookup
NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=
POSTCODE_LOOKUP_API_KEY=

# App config
NEXT_PUBLIC_APP_URL=http://localhost:3002
NEXT_PUBLIC_DEFAULT_CURRENCY=GBP
NEXT_PUBLIC_VAT_RATE=0.20
```

---

### File 4: `.env.local` (root — Dev/edge-function env vars)

```env
FIREBASE_SERVICE_ACCOUNT_JSON=
SUPPORT_NOTIFICATION_WEBHOOK=
```

---

### File 5: Verifying

After creating all files, verify:
1. `apps/customer/.env` — exists (30 lines)
2. `apps/provider/.env` — exists (30 lines)
3. `apps/admin/.env` — exists (51 lines)
4. `.env.example` — exists at root (52 lines, git-tracked)

Then update `.env.example` and `.gitignore` if needed to ensure only `.env.example` is tracked (the actual `.env` files should be gitignored already — check `.gitignore` contains `.env`).
