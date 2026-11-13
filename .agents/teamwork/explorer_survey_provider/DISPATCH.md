## 2026-10-31T10:38:50Z
You are explorer_survey_provider.
Your working directory is: c:\workspace\urban-assist\.agents\teamwork\explorer_survey_provider
You must read ORIGINAL_REQUEST.md first: c:\workspace\urban-assist\.agents\teamwork\ORIGINAL_REQUEST.md

Your mission:
Deeply inspect and map the existing `apps/provider` codebase in the monorepo.
1. Survey the directory structure, package dependencies (`package.json`), build configuration (`next.config.js` or `next.config.mjs`/`ts`), and TypeScript configuration.
2. Examine the Next.js App Router structure: pages, layouts, route handlers, server vs client components (`'use client'`), server actions, dynamic routes.
3. Investigate styling setup: Tailwind CSS, PostCSS, global styles, theme configuration, icon libraries, UI component libraries.
4. Investigate Supabase integration: authentication client setup, session management, middleware, auth guards/redirects, cookie handling vs local storage, API calls to backend/Supabase tables.
5. Catalog all provider workflows, screens, and operational features:
   - Onboarding & KYC verification screens and flows
   - Provider Dashboard & home screen
   - Lead alerts & job request acceptance
   - Active bookings / Job detail screens
   - Doorstep arrival tracking / status change
   - Start OTP verification screen/modal
   - Job completion & Proof-of-work photo uploads
   - Earnings, wallet, profile, and settings
6. Identify any browser-only APIs or server-side rendering dependencies that affect running in a native mobile WebView shell (Capacitor).

Produce a detailed investigation report at `c:\workspace\urban-assist\.agents\teamwork\explorer_survey_provider\report.md` and your handoff at `c:\workspace\urban-assist\.agents\teamwork\explorer_survey_provider\handoff.md`.
Communicate your completion back to parent using send_message.
