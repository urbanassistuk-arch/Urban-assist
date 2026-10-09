# Dependabot wave 5: clear the 11 open security alerts

Brief for the implementing agent. One branch, one PR, two commits. Read everything first.

## Facts (established 2026-10-08, do not re-derive)

- All 11 alerts are **development-scope, lockfile-only**. Nothing ships to a user. CI's
  gate is `pnpm audit --prod --audit-level=high`, which is already green; this PR is about
  real floors where a fix exists and documented dismissals where none does.
- `@lhci/cli` is already at its latest (0.15.1), so no upstream bump helps; floors it is.
- Existing floors live in root `package.json` → `pnpm.overrides`, with a long `"//"` note that
  records why each exists. Extend both; never delete an existing floor.

| Alert | Sev | Package (resolved → fix) | Reaches us via | Action |
|---|---|---|---|---|
| #162 | **critical** | proxy-addr 2.0.7 → 2.0.8 | @lhci/cli → express | floor |
| #161 | high | compression 1.8.1 → 1.8.2 | @lhci/cli | floor |
| #159 | high | basic-ftp 5.3.1 → 6.2.1 (cross-major) | @lhci/cli → puppeteer-core → @puppeteer/browsers → proxy-agent → pac-proxy-agent → get-uri | floor, with a fallback (below) |
| #155, #156 | medium | ip-address 10.7.0 → 10.7.1 | @lhci/cli chain | floor |
| #150, #152, #154 | high/high/med | brace-expansion@1 1.1.18 → 1.1.21 | @lhci/cli, @typescript-eslint | raise existing floor |
| #153 | medium | brace-expansion@2 2.1.6 → 2.1.7 | @typescript-eslint | raise existing floor |
| #160 | high | braces 3.0.3 → **no fix** | @typescript-eslint 7, eslint-config-next | dismiss `tolerable_risk` |
| #164 | medium | sprintf-js 1.0.3 → **no fix** | @lhci/cli | dismiss `tolerable_risk` |

GHSA ids for the commit message / note: proxy-addr GHSA-jqcg-44mw-7w3h, compression
GHSA-vc2v-76pw-4v95, basic-ftp GHSA-c475-qrg2-pj4r, ip-address GHSA-h3mg-xc3c-68pw +
GHSA-j6r3-76f7-8jcv, brace-expansion GHSA-6j4f-fj2g-mc7p + GHSA-qhr7-859c-m2p7 +
GHSA-q2hr-2g5m-vwhr, braces GHSA-vfj7-8cjw-p6xm, sprintf-js GHSA-hp3w-g68c-fv3c.

## Ground rules

- Branch `chore/dependabot-wave5` from current `main`.
- `git commit --only <paths>`; check the stat file count. No session links in commits/PRs.
- Exact pins in overrides; never a range on the right-hand side.
- Do not touch `@lhci/cli`, `@typescript-eslint/*`, `eslint-config-next` versions here.
- Bash note: in this environment, keep each shell command short and avoid heredocs.

## Commit 1 — `chore(deps): floor proxy-addr, compression, basic-ftp, ip-address and raise brace-expansion floors (Dependabot wave 5)`

Files: `package.json`, `pnpm-lock.yaml`.

1. In `pnpm.overrides` change:
   - `"brace-expansion@1": "1.1.18"` → `"1.1.21"`
   - `"brace-expansion@2": "2.1.6"` → `"2.1.7"`
   and add:
   - `"proxy-addr@<2.0.8": "2.0.8"`
   - `"compression@<1.8.2": "1.8.2"`
   - `"ip-address@<10.7.1": "10.7.1"`
   - `"basic-ftp@<6.2.1": "6.2.1"`
2. Append to the `"//"` note, one sentence:
   `2026-10-08 wave 5 (all dev-scope, via @lhci/cli 0.15.1 and @typescript-eslint 7): proxy-addr 2.0.8 (GHSA-jqcg-44mw-7w3h IPv4-mapped-IPv6 trust bypass), compression 1.8.2 (GHSA-vc2v-76pw-4v95), ip-address 10.7.1 (GHSA-h3mg-xc3c-68pw, GHSA-j6r3-76f7-8jcv), brace-expansion floors 1.1.21/2.1.7 (GHSA-q2hr-2g5m-vwhr and the two recursion DoS ids), basic-ftp 6.2.1 across a major because get-uri's ftp handler is never exercised (LHCI only fetches http://localhost). braces 3.0.3 and sprintf-js 1.0.3 have no patched release and are dismissed on the Dependabot board as tolerable risk with the reason recorded there.`
3. `pnpm install`. Then verify the lockfile moved exactly and only those packages:
   `pnpm why -r proxy-addr compression basic-ftp ip-address brace-expansion` must show 2.0.8,
   1.8.2, 6.2.1, 10.7.1, 1.1.21 and 2.1.7 and nothing older. `git diff --stat pnpm-lock.yaml`
   should be small (tens of lines); if it is hundreds, stop and report.
4. Gates: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm audit --prod --audit-level=high`,
   `pnpm security:lint`. Then the one that matters for these floors:
   `pnpm exec lhci --version` must print 0.15.1 and exit 0 (proves the express/compression/
   proxy-addr/get-uri graph still resolves). The real proof is CI's `a11y + perf gates`
   jobs, which run `lhci autorun` three times.

**Fallback for basic-ftp only:** if `lhci --version` or the CI a11y+perf jobs fail with an
error mentioning `basic-ftp`, `get-uri` or `ftp`, remove the `basic-ftp` floor, re-run
`pnpm install`, amend commit 1, and add alert #159 to the dismissal list in commit 2 with
reason `not_used` and comment "ftp:// is never fetched; get-uri only serves LHCI's
http://localhost runs. basic-ftp 6 is API-incompatible with get-uri 6.0.5." Record which
path you took in the PR body.

## Commit 2 — `docs: record Dependabot wave 5 outcome`

Append an "Outcome" section to this file: floors landed, lockfile diff size, whether the
basic-ftp fallback was needed, and the dismissal commands actually run.

## Dismissals (after the PR is green, before merge; needs `gh` with repo security scope)

Run from the repo root; each is one short command:

```
gh api -X PATCH repos/Itinerant18/Urban-assist/dependabot/alerts/160 -f state=dismissed -f dismissed_reason=tolerable_risk -f dismissed_comment="braces 3.0.3 has no patched release. Dev-only via @typescript-eslint 7 / eslint-config-next; the stack-exhaustion needs an attacker-supplied glob, which lint never takes. Revisit when eslint 9 / typescript-eslint 8 land."
gh api -X PATCH repos/Itinerant18/Urban-assist/dependabot/alerts/164 -f state=dismissed -f dismissed_reason=tolerable_risk -f dismissed_comment="sprintf-js 1.0.3 has no patched release. Dev-only via @lhci/cli on the CI runner; the unbounded-precision DoS needs an attacker-controlled format string, which LHCI never passes."
```

If GitHub rejects with 403, the token lacks `security_events`; tell the owner to run the two
commands from their own `gh` session (same text).

After the PR merges, `gh api "repos/Itinerant18/Urban-assist/dependabot/alerts?state=open"`
must return `[]`. If any of #150–#162 is still open, Dependabot has not rescanned the lockfile
yet; wait 15 minutes before concluding a floor missed.

## PR body must contain

- The table above with a final "Result" column (floored / dismissed / fallback).
- `pnpm why` output for the six floored packages (versions only).
- The lockfile diff stat.
- Links to the two a11y+perf job runs that prove LHCI still boots.
- Which dismissal commands were run, or that they are handed to the owner.

End the PR description with:

🤖 Generated with [Claude Code](https://claude.com/claude-code)

## Outcome

- Branch: `chore/dependabot-wave5`, from current `main`; PR: https://github.com/Itinerant18/Urban-assist/pull/179.
- Floors landed in commit `e5d534e`: proxy-addr **2.0.8**, compression **1.8.2**, basic-ftp **6.2.1**, ip-address **10.7.1**, brace-expansion@1 **1.1.21**, and brace-expansion@2 **2.1.7**. All existing floors were preserved; @lhci/cli, @typescript-eslint, and eslint-config-next versions were unchanged.
- `pnpm why -r proxy-addr compression basic-ftp ip-address brace-expansion` confirmed those versions with no older copies. Existing brace-expansion **5.0.12** is unchanged.
- Lockfile diff: **57 changed lines, 31 insertions(+), 26 deletions(-)**. Only the six targeted package versions changed. compression 1.8.2 adds a dependency on the already-resolved destroy 1.2.0.
- Local gates all exited **0**: `pnpm typecheck`, `pnpm lint` (warnings only), `pnpm test` (**779 passed, 78 skipped; 129 files passed, 12 skipped**), `pnpm audit --prod --audit-level=high` (one moderate advisory), and `pnpm security:lint`. Local database suites skipped because Supabase was unavailable; CI supplies the database and rejects skips.
- `pnpm exec lhci --version` printed **0.15.1** and exited **0**. The basic-ftp floor is retained; no fallback was needed locally. The CI failure below happened before any steps ran, so it does not meet the basic-ftp/get-uri/ftp fallback condition.
- CI is **blocked, not green**. GitHub Actions reported: "The job was not started because recent account payments have failed or your spending limit needs to be increased. Please check the 'Billing & plans' section in your settings". The CI run completed with failure and every job had an empty steps list. All three Vercel previews passed, but they do not replace the LHCI gates.
- Customer a11y + perf job: https://github.com/Itinerant18/Urban-assist/actions/runs/37775359629/job/113304710453.
- Provider a11y + perf job: https://github.com/Itinerant18/Urban-assist/actions/runs/37775359629/job/113304710490.
- These are **blocked job links, not proof that LHCI autorun passed**. The owner must restore Actions billing/spending capacity and rerun the checks on the final PR head. Record the successful customer/provider job links before merge; apply the documented fallback only if the specified FTP-related error actually occurs.
- Dismissal commands actually run: **none**. Both exact PATCH commands in the Dismissals section above are handed to the owner, to run only after the PR is green: alert **#160**, `tolerable_risk`, for braces; alert **#164**, `tolerable_risk`, for sprintf-js. No security-scope PATCH was attempted, and no 403 was observed. Alert #159 remains on the floor path and must not be dismissed unless the fallback is triggered.
- Merge and the post-merge empty-alert check remain with the owner; allow 15 minutes for Dependabot to rescan after merge. This wave is not complete until CI passes, the two dismissals are applied, and the post-merge open-alert check is empty.
