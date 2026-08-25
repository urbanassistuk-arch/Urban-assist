# Perf/a11y baseline — apps/customer — 2026-08-23

Phase 0 output of `docs/PLAN-customer-mobile-2026-08-23.md`. No source changes accompany it.
Every later phase diffs against these numbers.

## Environment

- Built with portable Node v22.18.0 (`C:\Users\itine\AppData\Local\Temp\opencode\node22`),
  PATH-pinned for the build only. System Node is v25.6.0 and crashes `next build`
  natively (exit 0xC0000005 / 0xC0000409 inside "Creating an optimized production build",
  reproducible 3/3). Until the system toolchain moves to an LTS, any build must pin the
  portable node dir first: `$env:PATH = "<temp>\node22;$env:PATH"`.
- Next.js 15.5.23 · pnpm 9 · production build, `.env` loaded.

## Per-route client JS (from `.next/app-build-manifest.json`)

Top lines (full list in `per-route-js.txt`; script inline in the plan):

```
1251KB /(dashboard)/services/[category]/[subcategory]/page
1234KB /(dashboard)/book/[serviceId]/page
1201KB /layout
1198KB /(dashboard)/account/page
1190KB /(dashboard)/layout
1189KB /(dashboard)/bookings/[id]/page
1180KB /(dashboard)/help/page
1172KB /(dashboard)/cart/page
1169KB /(dashboard)/notifications/page
1141KB /login/page
1141KB /(dashboard)/messages/page
1058KB /(dashboard)/page
```

Census figures reproduce exactly (`/layout` 1201 KB, book 1234 KB, dashboard 1058 KB).
`static/chunks` on disk: **2.3 MB** (2,367,780 bytes).

## Built CSS byte offsets (`095630cd1b5b15e9.css`)

| Selector | Offset |
| --- | --- |
| `.tap{` | 16658 |
| `.min-h-11{` | 16763 |

Deterministic Tailwind-v4 property sort confirmed: `.min-h-11` wins → every Button is
44px today. This is the Phase 5 gate; after the fix `.min-h-11{` must be absent from the
built CSS.

## Assets (bytes)

| File | Size | Note |
| --- | --- | --- |
| `app/icon.png` | 433,685 (1254×1254) | favicon on every route |
| `public/icon-192.png` | 433,685 | byte-identical to icon-512 |
| `public/icon-512.png` | 433,685 | mis-declared in manifest |
| `public/login-bg.png` | 631,388 | also OG image |
| `public/urban-assist.svg` | 607,616 | raster in SVG clothing |
| `public/media/loops/electrical-loop.mp4` | 9,665,118 | §6 limit ≤2MB |
| `public/media/loops/plumbing-loop.mp4` | 9,593,833 | §6 limit ≤2MB |
| `public/media/loops/cleaning-loop.mp4` | 2,994,450 | over by ~1MB |

## Lighthouse 12 (headless Chrome, form-factor mobile, iPhone UA)

| Route | Perf | A11y | BP | SEO | LCP | TBT | CLS |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `/` (iPhone UA → mobile tree) | **0.54** | 1.00 | 0.96 | 0.92 | **4.60s** | **11,920ms** | 0 |
| `/login` | **0.67** | 1.00 | 1.00 | 0.58 | 2.40s | 7,609ms | 0 |

Raw JSON alongside this file (`lighthouse_.json`, `lighthouse_login.json`).

Not automatable this session, deferred to the documented human pass:

- `/book/[serviceId]`, `/bookings/[id]` are auth-gated; without a Supabase session they
  measure the login redirect, which is a different page. Needs a logged-in browser profile.
- chrome-devtools MCP could not attach (stale profile lock at
  `~/.cache/chrome-devtools-mcp/chrome-profile`) — CLI runner used instead.
- SEO 0.58 on `/login` is expected (noindex-ish utility page), recorded not actioned.

## Reading of the numbers

The liability is now measured, not vibes: ~1.2MB of client JS on the root layout shared by
every route, ~12s TBT on the mobile home tree, LCP 4.6s. Phases 2/3 + the gated extra attack
the layout chunk; Phase 8's motion must not add main-thread work to `/`.
