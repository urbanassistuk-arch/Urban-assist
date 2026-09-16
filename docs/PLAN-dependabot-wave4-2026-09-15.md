<!--
  Execution brief for the Codex agent. Written 2026-09-15 from a live triage of the
  Dependabot "Security & quality" tab (7 open alerts, #141-#147). Source of truth for
  the two PRs and one post-merge step below; Claude reviews each PR against the
  acceptance criteria written here.

  How to run it with Codex — ONE PR AT A TIME, in order:
    "Read docs/PLAN-dependabot-wave4-2026-09-15.md. Execute PR<n> exactly as
     written: respect the 'Repo gotchas' and 'Decisions already taken' sections,
     branch from main, make CI green, open the PR with the acceptance evidence
     in the body, and stop. Do not start PR<n+1>."
  After each PR, Claude reviews before the next one starts.
-->

# Plan: close all 7 Dependabot alerts (wave 4) — Codex execution brief

## Context

`main` @ `1db1a63` carries **7 open Dependabot alerts** (4 high, 2 medium, 1 low), all
`scope: development`, all in `pnpm-lock.yaml`, none imported by app source, none in a
Next.js bundle or a Supabase function. `pnpm audit` agrees (same 7, plus `uuid`, which
Dependabot already has dismissed as `not_used` — leave `uuid` alone, see
`package.json` `"//"`).

Four packages, two entry points:

| Alert | Sev | Package (locked) | Chain from root `devDependencies` | Patched |
|---|---|---|---|---|
| #147 | high | `js-yaml` 4.3.1 | `eslint` 8.57.1 → `@eslint/eslintrc` 2.1.4 → js-yaml; also `eslint` → js-yaml direct | 4.3.2 |
| #146, #143 | high | `extract-zip` 2.0.1 | `@lhci/cli` 0.15.1 → `lighthouse` 12.6.1 → `puppeteer-core` 24.43.1 → `@puppeteer/browsers` 2.13.2 → extract-zip | **none** (`first_patched_version: null` on both) |
| #145, #144 | medium | `qs` 6.15.3 | `@lhci/cli` → `express` 4.22.2 (pin `~6.15.1`) and → `body-parser` 1.20.6 (pin `~6.15.1`) | 6.16.0 |
| #142 (high), #141 (low) | | `tmp` 0.0.33 and 0.1.0 | `@lhci/cli` → `inquirer` 6.5.2 → `external-editor` 3.1.0 (pin `^0.0.33`) → tmp 0.0.33; `@lhci/cli` direct (pin `^0.1.0`) → tmp 0.1.0 | 0.2.6 (latest 0.2.7) |

A second `js-yaml` 3.15.2 exists under `@lhci/utils`; it is already patched for the 3.x
line and is not an alert. Do not touch it.

What each CVE actually is (so the PR body can say why the fix is safe, not just that
the number went down):

- **js-yaml GHSA-2883-xcg3-v3hh** — CPU exhaustion: `maxTotalMergeKeys` does not count
  empty mappings, so a ~500 KB document of repeated `<<: *arr` merges runs ~13 s. Needs
  attacker-supplied YAML. Here js-yaml only parses our own eslint config.
- **extract-zip GHSA-7pqw-9j4j-h8q3 / GHSA-jmr9-qjv8-65gv** — symlink path traversal
  while extracting a malicious zip (a planted symlink entry, then a file written through
  it). Needs an attacker-supplied archive. Here extract-zip runs only if
  `@puppeteer/browsers` downloads a browser, and CI never does that: every Lighthouse
  job exports `CHROME_PATH` from the Playwright Chromium (`.github/workflows/ci.yml:258`,
  `:389`), so lighthouse connects to an existing binary.
- **qs GHSA-x5fp-wj9c-mxmx / GHSA-4mjr-xmp4-gh2g** — `arrayLimit` bypass via
  `a[]=1,2,3…` with `comma: true`, and an uncaught `TypeError` from a
  `parse → stringify` round-trip under `plainObjects`. Needs an attacker-controlled query
  string reaching an express server. The only express here is LHCI's local collection
  server on the CI runner; nothing external can reach it.
- **tmp GHSA-ph9p-34f9-6g65 / GHSA-52f5-9888-hmc6** — path traversal when a caller
  passes `prefix` / `postfix` / `dir` containing `../` or a symlink. Needs user-controlled
  options. Both callers pass constants: `external-editor` calls `tmpNameSync({})` (inquirer's
  editor prompt passes no `fileOptions`), `@lhci/cli` calls `fileSync({postfix: '.html'})`
  in `src/open/open.js:47`.

**Verdict used by this plan:** all 7 are real CVEs, none reachable in this repo. Six can
still be closed properly by version floors (PR1). extract-zip has no fixed version in any
release, so it is closed by removing the package from the tree (PR2) with a recorded
`not_used` dismissal as the fallback if PR2's gate fails.

## Decisions already taken by the owner (do not re-open)

1. **Fix by `pnpm.overrides` floors, not by upgrading the parents.** `@lhci/cli` 0.15.1 is
   already the latest release and still pins `tmp ^0.1.0`, `inquirer ^6`, `express ^4`,
   `lighthouse 12.6.1`. `eslint` 8 → 9/10 is a flat-config migration, out of scope.
   `lighthouse` 13 requires `puppeteer-core ^25.3.0`, which `@lhci/cli` does not accept.
   The repo already uses the floor pattern for js-yaml, brace-expansion, postcss, sharp.
2. **Do not force `uuid`.** Already dismissed on Dependabot (#122) with the reason in the
   `package.json` `"//"` comment. Leave the comment and the package alone.
3. **Do not add packages, do not remove `@lhci/cli` or eslint.** The Lighthouse gates from
   PR7 of `docs/PLAN-impeccable-5of5-2026-09-05.md` stay exactly as they are.
4. **No Dependabot `ignore` entries for any of these four.** They are transitive and must
   stay visible if a floor ever regresses.
5. **Commit and PR hygiene:** no Claude-Session / session links in commit messages or PR
   bodies (standing owner rule). Commits are normal prose.

## Repo gotchas

- **CI installs with `pnpm install --frozen-lockfile`** (six jobs). An override change
  without the regenerated `pnpm-lock.yaml` fails every job at install. Always run
  `pnpm install` (not frozen) locally after editing overrides and commit the lock.
- **Local pnpm is 9.0.0.** Range-keyed override syntax (`"qs@<6.16.0": "6.16.0"`) is
  what the file already uses; keep that form. Do not use `"-"` removal syntax or
  `overrides` under a nested selector.
- **Never patch `package.json` with a Python `read_text/write_text` script** — it has
  corrupted encoding in this repo before (typecheck passes, `next build` fails). Edit it
  with the normal editor / `sed` / Node `fs`.
- **Mixed line endings exist in the tree.** Do not let the editor reformat
  `pnpm-lock.yaml`; the diff must show only the override block and the four packages.
- **Local `next build` OOMs on a cold cache** (needs a 6 GB heap); the Lighthouse jobs
  are CI-only in practice. Build apps sequentially if you must build locally
  (`pnpm --filter @urban-assist/customer build`, then provider, then admin).
- **The lockfile has a top-level `overrides:` block** (`pnpm-lock.yaml:7-12`) that mirrors
  `package.json`. `pnpm install` rewrites it; do not hand-edit.
- `gh` is authenticated on the owner's machine as `Itinerant18`; the dismissal calls in
  Step 3 use it. Run them only after the corresponding PR is merged.

---

## PR1 — floor js-yaml, qs, tmp (closes #147, #145, #144, #142, #141)

Branch: `chore/dependabot-wave4-floors` from `main`.

### Steps

1. In root `package.json`, edit `pnpm.overrides`:

   ```json
   "overrides": {
     "js-yaml@>=4.0.0 <4.3.2": "4.3.2",
     "qs@<6.16.0": "6.16.0",
     "tmp@<0.2.6": "0.2.7",
     "brace-expansion@1": "1.1.18",
     "brace-expansion@2": "2.1.4",
     "postcss@<8.5.23": "8.5.23",
     "sharp@<0.35.4": "0.35.4"
   }
   ```

   - `js-yaml`: **replace** the existing `>=4.0.0 <4.3.1 → 4.3.1` key; do not add a
     second js-yaml key. The 3.x copy under `@lhci/utils` is outside the range on purpose.
   - `qs`: express and body-parser pin `~6.15.1`; 6.16.0 is a minor bump, no API change
     in the parse/stringify surface those two use.
   - `tmp`: floor is 0.2.6 (fixes #142); 0.2.7 is latest on the same line. Both callers
     survive 0.2.x: `tmpNameSync(options)` and `fileSync({postfix})` exist unchanged, and
     0.2.x's rule that `dir`/`name`/`template` must be relative to tmpdir is never
     violated because neither caller passes them. Engine floor `>=14.14` is fine.

2. Append to the `"//"` comment in `package.json`, keeping it one string:

   > `qs <6.16.0 (GHSA-x5fp-wj9c-mxmx arrayLimit bypass, GHSA-4mjr-xmp4-gh2g isBuffer TypeError) and tmp <0.2.6 (GHSA-ph9p-34f9-6g65 prefix/dir traversal, GHSA-52f5-9888-hmc6 symlink dir) are floored 2026-09-15; both reach us only through @lhci/cli (express, inquirer/external-editor) on the CI runner. js-yaml floor raised 4.3.1→4.3.2 for GHSA-2883-xcg3-v3hh (empty-merge CPU).`

3. Regenerate the lock: `pnpm install` (no `--frozen-lockfile`). Do not run
   `pnpm update`.

4. Verify the diff is surgical:

   ```bash
   git diff --stat                      # exactly package.json + pnpm-lock.yaml
   git diff pnpm-lock.yaml | grep -E '^[+-]' | grep -vE '^(\+\+\+|---)' \
     | grep -vE 'js-yaml|qs@|qs:|tmp@|tmp:|overrides|^[+-]\s*$' \
     | grep -vE '^[+-]\s+(resolution|integrity|dependencies|argparse|engines|node|version)' || true
   ```

   The last command must print nothing meaningful (only lines that belong to the four
   packages' entries). If any unrelated package moved, the lock was regenerated with a
   different pnpm version or `pnpm update` ran — reset and redo.

5. Prove the floors landed and the vulnerable versions are gone:

   ```bash
   pnpm why -r js-yaml    # only 4.3.2 and 3.15.2
   pnpm why -r qs         # only 6.16.0
   pnpm why -r tmp        # only 0.2.7
   grep -nE '^  (js-yaml|qs|tmp)@' pnpm-lock.yaml
   pnpm audit --json | node -e "let d=JSON.parse(require('fs').readFileSync(0,'utf8'));for(const a of Object.values(d.advisories))console.log(a.severity,a.module_name,a.github_advisory_id)"
   ```

   Expected `pnpm audit` output: exactly three lines — `extract-zip` ×2 (PR2) and
   `uuid` ×1 (deliberately kept).

6. Exercise the consumers locally (fast, no browser needed):

   ```bash
   pnpm lint                              # eslint loads config via js-yaml 4.3.2
   pnpm exec lhci --version               # @lhci/cli boots with tmp 0.2.7 + qs 6.16.0
   node -e "require('tmp').fileSync({postfix:'.html'})"        # the open.js call shape
   node -e "require('tmp').tmpNameSync({})"                    # the external-editor call shape
   node -e "const qs=require('qs');console.log(qs.parse('a[]=1,2,3,4',{comma:true,arrayLimit:3}).a[0].length)"  # prints 1 or throws RangeError with throwOnLimitExceeded — NOT 4
   ```

7. Run the fast local gates that CI's `static` and `test` jobs run: `pnpm typecheck`,
   `pnpm test`, `pnpm design:lint`, `pnpm security:lint`.

8. Commit (two files), push, open the PR. Let CI run **all** jobs; the `a11y-perf` and
   `a11y-perf-provider` jobs are the real proof for the tmp/qs floors because they run
   `lhci autorun` four times against real builds.

9. Post-merge (Step 3 below) is where the Dependabot alerts auto-close; they close on
   their own once `main`'s lockfile no longer contains a vulnerable version. Do **not**
   dismiss #141, #142, #144, #145, #147 by hand — if they do not auto-close within an
   hour of merge, the floor did not land and something is wrong.

### Acceptance criteria

- [ ] Diff is exactly `package.json` and `pnpm-lock.yaml`; lock changes are confined to
      the `overrides:` block and the `js-yaml`, `qs`, `tmp` entries (plus their
      resolution/integrity lines).
- [ ] `pnpm why -r` output for the three packages pasted in the PR body showing only
      patched versions.
- [ ] `pnpm audit` output pasted showing only `extract-zip` ×2 and `uuid` ×1 remain.
- [ ] The five one-liners from step 6 pasted with their output.
- [ ] All CI jobs green on the PR head (`static`, `test`, `build`, `a11y-perf`,
      `security-e2e`, `a11y-perf-provider`). A green run on an older commit does not count.
- [ ] No Dependabot `ignore` entry added, `uuid` untouched, `"//"` comment extended not
      replaced.

---

## PR2 — remove extract-zip from the tree (closes #146, #143) — gated experiment

`extract-zip` has **no patched release**; the only version-level fix is to stop depending
on it. `@puppeteer/browsers` 3.x dropped extract-zip for `modern-tar` (3.0.2 onward; 2.13.2
still depends on it). `puppeteer-core` 24.43.1 pins `@puppeteer/browsers` at exactly
`2.13.2`, so this is a **major override under an exact pin**. It is worth one attempt
because CI never exercises the download path (see Context), but it is an experiment with a
hard gate, not a certainty. If the gate fails, do the fallback and stop.

Branch: `chore/dependabot-wave4-extract-zip` from `main` **after PR1 is merged**.

### Steps

1. Add one override (keep everything from PR1):

   ```json
   "@puppeteer/browsers@<3.0.0": "3.2.2"
   ```

2. `pnpm install`, then prove the package is gone and nothing else moved:

   ```bash
   pnpm why -r extract-zip          # must print nothing / "no dependencies"
   pnpm why -r @puppeteer/browsers  # 3.2.2 only, under puppeteer-core 24.43.1
   grep -c 'extract-zip' pnpm-lock.yaml   # 0
   git diff --stat                  # package.json + pnpm-lock.yaml only
   ```

   Expect `@puppeteer/browsers` 3.2.2 to pull `modern-tar` and drop `extract-zip`,
   `get-stream`, `yauzl`, `tar-fs` etc. Those removals are fine; any *addition* other than
   `modern-tar` / a `yargs` 18 line needs a reason in the PR body.

3. **Smoke the import surface** — this is the part most likely to break, and it breaks
   at `require` time, which is cheap to check:

   ```bash
   node -e "const p=require('puppeteer-core');console.log(typeof p.connect, typeof p.launch)"
   node -e "import('lighthouse').then(m=>console.log(Object.keys(m).length))"
   pnpm exec lhci --version
   pnpm exec lighthouse --version
   ```

   All four must succeed. If `puppeteer-core` throws on a missing export from
   `@puppeteer/browsers` (e.g. `Cache`, `resolveBuildId`, `computeExecutablePath`), **stop
   here** — the gate has failed; go to Fallback.

4. **Run one real Lighthouse collection locally** against a built customer app, with a
   real browser path exactly as CI does it:

   ```bash
   pnpm --filter @urban-assist/customer build
   export CHROME_PATH="$(node -e "console.log(require('@playwright/test').chromium.executablePath())")"
   pnpm exec lhci collect --config=lighthouserc.json --numberOfRuns=1
   ```

   Must produce a report without a puppeteer/browsers error in the log. If the local
   build OOMs, skip this step and let CI's `a11y-perf` job be the run — but then the CI
   result is the gate, and one red Lighthouse job means Fallback, not a retry.

5. Push, open the PR, wait for all six CI jobs. `a11y-perf` and `a11y-perf-provider`
   green is the acceptance proof.

### Acceptance criteria

- [ ] `extract-zip` absent from `pnpm-lock.yaml`; `pnpm why` proof pasted.
- [ ] Only `@puppeteer/browsers`, `modern-tar`, `yargs@18` (and extract-zip's now-orphaned
      subtree) changed in the lock — everything else identical.
- [ ] Step 3 outputs pasted; step 4 output (or the explicit "CI is the gate" note) pasted.
- [ ] `a11y-perf` and `a11y-perf-provider` green on the PR head, with the same Lighthouse
      scores as `main` (no category dropped — the pinned Chromium path is unchanged, so a
      score change means puppeteer changed behaviour and the PR is not mergeable).
- [ ] `pnpm audit` shows only `uuid` remaining.

### Fallback if the gate fails (do this instead of merging PR2)

Close the branch without merging, then record the dismissal so the alerts stop
counting against the repo and the reason is durable:

```bash
for n in 143 146; do
  gh api --method PATCH "repos/Itinerant18/Urban-assist/dependabot/alerts/$n" \
    -f state=dismissed -f dismissed_reason=not_used \
    -f dismissed_comment="extract-zip has no patched release. It is reached only via @lhci/cli -> lighthouse -> puppeteer-core -> @puppeteer/browsers, whose browser-download path never runs here: every Lighthouse CI job sets CHROME_PATH to the Playwright Chromium (ci.yml a11y-perf / a11y-perf-provider) and lighthouse connects to it. An override to @puppeteer/browsers 3.x (which drops extract-zip) was tried on <date> and failed <reason>. Re-evaluate when @lhci/cli moves to lighthouse 13 / puppeteer-core 25."
done
```

Fill in `<date>` and `<reason>` from the failed step. Also append one sentence to the
`package.json` `"//"` comment saying extract-zip is dismissed and why, so the next person
reading the overrides sees the decision without opening GitHub.

---

## Step 3 — post-merge verification (owner or Claude, not a PR)

Run once after PR1 merges and again after PR2 (or its fallback):

```bash
gh api "repos/Itinerant18/Urban-assist/dependabot/alerts?state=open&per_page=100" \
  --jq '.[] | [.number, .security_advisory.severity, .dependency.package.name] | @tsv'
```

- After PR1: exactly two lines, both `extract-zip`.
- After PR2 or fallback: empty. The Security tab should read **0 open alerts** with
  `uuid` (#122) and, if fallback ran, #143/#146 under *Dismissed*.

If a PR1 alert is still open after an hour, run `pnpm why -r <pkg>` on `main` — the
vulnerable version is still in the lock somewhere the override key does not match (most
likely a range typo), and PR1 needs a follow-up.

## Out of scope (deliberately)

- **A `pnpm audit` gate in CI.** Would have caught this wave a week earlier, but it also
  goes red on every unfixable transitive like extract-zip and needs an allowlist to be
  useful. Worth its own small PR once wave 4 is closed; not bundled here so this plan
  stays two small, reviewable diffs.
- **eslint 8 → 9/10**, **lighthouse 12 → 13**, **express 4 → 5**. Each is a migration,
  not a security fix, and none is required to close an alert.
- **Deno / esm.sh imports in `supabase/functions/*`.** None of these four packages
  appear there (checked); the standing rule that Dependabot cannot see those imports
  still applies to future waves.
