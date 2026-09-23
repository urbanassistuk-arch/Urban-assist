## Summary

<!-- One line: what this PR changes and why. -->

## Test plan

<!-- How this was verified. Delete if not applicable. -->

- [ ]

## New /api route?

If this PR adds a route under `apps/*/app/api/**/route.ts`, it defaults to **gated**. Checklist (full rationale in the `e2e/tests/route-surface.security.e2e.spec.ts` header comment):

- New apps/*/app/api/**/route.ts defaults to gated: anonymous probe must be 401/403 (429 tolerated pre-auth; 503 only for /api/cron/ with unset CRON_SECRET).
- If public on purpose: allowlist entry with non-empty reason, narrowest expect list, and no 200 unless anonymous 200 is genuinely intended.
- 404 is not a refusal: existence-hiding 404s need an explicit allowlist entry; otherwise 401/403.
- Scope check: permission string matches the side effect (users vs tickets vs providers vs payments); inner money gates where applicable.
- docs/API_MAP.md unauthenticated list + rate-limit row updated in the same PR.

Delete this section if the PR adds no API routes.
