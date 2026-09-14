#Requires -Version 7
<#
.SYNOPSIS
  Run the full GitHub CI locally via Docker — no GitHub minutes required.

.DESCRIPTION
  Replicates .github/workflows/ci.yml + secret-scan.yml using the same
  Docker images CI uses, mounted against the host repo. Supports Windows + WSL.

  Jobs: static (typecheck/lint/design:lint/audit/security:lint),
        test (vitest + supabase), build (3 apps), gitleaks,
        a11y-perf, security-e2e (heavy — opt-in).

  Prerequisites: Docker Desktop running, pnpm 9 available on host OR inside
  Docker, Supabase CLI 2.x on host (for DB-backed jobs).

.EXAMPLE
  ./scripts/local-ci-docker.ps1                    # static + gitleaks (fastest)
  ./scripts/local-ci-docker.ps1 -Job all           # everything (30-40min)
  ./scripts/local-ci-docker.ps1 -Job static,test,build
  ./scripts/local-ci-docker.ps1 -Job gitleaks -Verbose
  ./scripts/local-ci-docker.ps1 -Job a11y-perf     # needs build + playwright

.PARAMETER Job
  Comma-separated list: static,test,build,gitleaks,a11y-perf,security-e2e,a11y-perf-provider,all

.PARAMETER UseDockerForStatic
  When $true (default), static runs inside node:22-bookworm Docker to match CI's
  Node 22 exactly. When $false, runs on host Node (faster, but 22 vs 25 drift).

.NOTES
  Mirrors ci.yml env: SENTRY_AUTH_TOKEN='' and Node 22 (WebSocket fix for
  supabase-js). For a pixel-perfect YAML replay, see the `act` alternative
  at the bottom of this file.
#>
param(
  [ValidateSet('static','test','build','gitleaks','a11y-perf','security-e2e','a11y-perf-provider','all')]
  [string[]]$Job = @('static','gitleaks'),
  [bool]$UseDockerForStatic = $true
)

$ErrorActionPreference = 'Stop'
$repoRoot = Resolve-Path "$PSScriptRoot/.."
Set-Location $repoRoot

if ($Job -contains 'all') { $Job = @('static','test','build','gitleaks') }

function Write-Step($msg) { Write-Host "`n━━━ $msg ━━━" -ForegroundColor Cyan }
function Invoke-Native($cmd) {
  Write-Host "› $cmd" -ForegroundColor DarkGray
  Invoke-Expression $cmd
  if ($LASTEXITCODE -ne 0) { throw "Command failed ($LASTEXITCODE): $cmd" }
}
function Invoke-DockerNode($innerCmd) {
  # CI=1 suppresses pnpm's interactive "remove modules?" prompt and matches CI's env.
  $dockerCmd = "docker run --rm -v `"${repoRoot}:/repo`" -w /repo -e CI=1 -e SENTRY_AUTH_TOKEN= node:22-bookworm bash -lc `"corepack enable && corepack prepare pnpm@9.0.0 --activate && $innerCmd`""
  Invoke-Native $dockerCmd
}

# ── gitleaks ────────────────────────────────────────────────────────────────
if ($Job -contains 'gitleaks') {
  Write-Step "gitleaks (secret-scan.yml) — zricethezav/gitleaks:v8.28.0"
  $gitleaks = 'docker run --rm -v "${PWD}:/repo" -w /repo zricethezav/gitleaks:v8.28.0 detect --config=.gitleaks.toml --baseline-path=.gitleaks-baseline.json --redact --no-banner --verbose'
  # PowerShell needs explicit $PWD expansion inside string — use Invoke-Expression with literal
  Invoke-Native 'docker run --rm -v "${PWD}:/repo" -w /repo zricethezav/gitleaks:v8.28.0 detect --config=.gitleaks.toml --baseline-path=.gitleaks-baseline.json --redact --no-banner --verbose'
  Write-Host "✓ gitleaks passed" -ForegroundColor Green
  # Baseline drift warning (mirrors secret-scan.yml second step)
  $baselineChanged = git diff --name-only "origin/main...HEAD" 2>$null | Select-String -Pattern "^\.gitleaks-baseline\.json$"
  if ($baselineChanged) { Write-Warning "This branch modifies .gitleaks-baseline.json — confirm fingerprints are false positives only." }
}

# ── static ────────────────────────────────────────────────────────────────
if ($Job -contains 'static') {
  Write-Step "static — typecheck / lint / design:lint / audit / security:lint"
  if ($UseDockerForStatic) {
    Write-Host "Running inside node:22-bookworm Docker (matches CI Node 22)..." -ForegroundColor DarkGray
    Invoke-DockerNode "pnpm install --frozen-lockfile && pnpm -r typecheck && pnpm -r lint && pnpm design:lint && pnpm audit --prod --audit-level=high && pnpm security:lint"
  } else {
    Invoke-Native "pnpm install --frozen-lockfile"
    Invoke-Native "pnpm -r typecheck"
    Invoke-Native "pnpm -r lint"
    Invoke-Native "pnpm design:lint"
    Invoke-Native "pnpm audit --prod --audit-level=high"
    Invoke-Native "pnpm security:lint"
  }
  Write-Host "✓ static passed" -ForegroundColor Green
}

# ── test (vitest + supabase) ────────────────────────────────────────────
if ($Job -contains 'test') {
  Write-Step "test — vitest with local Supabase (requires supabase CLI + Docker)"
  # Ensure Supabase is running (idempotent)
  $supaStatus = supabase status 2>&1 | Out-String
  if ($supaStatus -match "Stopped services" -or $supaStatus -match "not running") {
    Write-Host "Starting Supabase local stack..." -ForegroundColor DarkGray
    supabase start | Out-Host
  } else { Write-Host "Supabase already running." -ForegroundColor DarkGray }

  # Export credentials exactly like CI does
  $envOut = supabase status -o env 2>&1 | Out-String
  $apiUrl = ($envOut | Select-String -Pattern 'API_URL="([^"]+)"').Matches[0].Groups[1].Value
  $anonKey = ($envOut | Select-String -Pattern 'ANON_KEY="([^"]+)"').Matches[0].Groups[1].Value
  $svcKey  = ($envOut | Select-String -Pattern 'SERVICE_ROLE_KEY="([^"]+)"').Matches[0].Groups[1].Value
  $env:NEXT_PUBLIC_SUPABASE_URL = $apiUrl.Trim('"')
  $env:NEXT_PUBLIC_SUPABASE_ANON_KEY = $anonKey.Trim('"')
  $env:SUPABASE_SERVICE_ROLE_KEY = $svcKey.Trim('"')
  $env:NEXT_PUBLIC_SENTRY_DSN = "https://examplepublickey@o0.ingest.de.sentry.io/0"

  Write-Host "API_URL=$env:NEXT_PUBLIC_SUPABASE_URL" -ForegroundColor DarkGray
  # Use Docker Node 22 for the actual test run to match CI's WS fix
  Invoke-DockerNode "pnpm vitest run --reporter=default --reporter=json --outputFile=vitest-report.json"
  # Fail on skipped tests (mirrors ci.yml Fail if any test was skipped)
  Invoke-Native 'node -e "const r=require(\"./vitest-report.json\");const s=(r.testResults??[]).flatMap(f=>f.assertionResults??[]).filter(t=>t.status===\"pending\"||t.status===\"skipped\");if(s.length){console.error(s.length+\" test(s) skipped:\");s.slice(0,20).forEach(t=>console.error(\"  - \"+t.fullName));process.exit(1)}console.log(\"no skipped tests\")"'
  Write-Host "✓ test passed (no skipped suites)" -ForegroundColor Green
  # supabase stop is `if: always()` in CI — leave running locally for a11y-perf reuse
}

# ── build (3 apps) ──────────────────────────────────────────────────────
if ($Job -contains 'build') {
  Write-Step "build — matrix: customer, provider, admin + source-map guard"
  foreach ($app in @('customer','provider','admin')) {
    Write-Host "`n— building @urban-assist/$app" -ForegroundColor Yellow
    if ($UseDockerForStatic) {
      Invoke-DockerNode "pnpm --filter @urban-assist/$app build"
      Invoke-DockerNode "found=`$(find apps/$app/.next/static -name '*.js.map' 2>/dev/null | wc -l); echo `"client source maps: `$found`"; test `$found` -eq 0"
    } else {
      Invoke-Native "pnpm --filter @urban-assist/$app build"
      $maps = (Get-ChildItem "apps/$app/.next/static" -Recurse -Filter "*.js.map" -ErrorAction SilentlyContinue | Measure-Object).Count
      Write-Host "client source maps: $maps"
      if ($maps -ne 0) { throw "Source maps shipped for $app — withSentryConfig hidden-source-map broken" }
    }
  }
  Write-Host "✓ build passed (3 apps, no source maps)" -ForegroundColor Green
}

# ── a11y-perf (customer) — heavy, opt-in ───────────────────────────────
if ($Job -contains 'a11y-perf') {
  Write-Step "a11y-perf (customer) — Playwright + Lighthouse via Docker"
  Write-Host "This replicates ci.yml a11y-perf: seed catalogue → chromium → build → axe → LHCI (desktop+mobile)" -ForegroundColor DarkGray
  Write-Host "Tip: run supabase start before this, and set NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY / STRIPE_SECRET_KEY if you want the Stripe gates to pass." -ForegroundColor DarkGray
  # Lightest faithful path: reuse host supabase + run inside node:22 + playwright image
  # For full Docker fidelity, use mcr.microsoft.com/playwright:v1.62.1-noble below.
  $playwrightImage = "mcr.microsoft.com/playwright:v1.62.1-noble"
  Write-Host "Pulling $playwrightImage (first run ~1GB) ..." -ForegroundColor DarkGray
  Invoke-Native "docker pull $playwrightImage"
  # The quality spec expects NEXT_PUBLIC_COVERAGE_GATE=on + seeded catalogue + built customer
  Invoke-Native "docker run --rm --network host -v `"${repoRoot}:/repo`" -w /repo -e NEXT_PUBLIC_COVERAGE_GATE=on -e NEXT_PUBLIC_SUPABASE_URL=$env:NEXT_PUBLIC_SUPABASE_URL -e NEXT_PUBLIC_SUPABASE_ANON_KEY=$env:NEXT_PUBLIC_SUPABASE_ANON_KEY -e SUPABASE_SERVICE_ROLE_KEY=$env:SUPABASE_SERVICE_ROLE_KEY $playwrightImage bash -lc 'corepack enable && corepack prepare pnpm@9.0.0 --activate && pnpm install --frozen-lockfile && node scripts/seed-service-skus.mjs && node scripts/seed-service-skus.mjs --check --allow-orphans && pnpm exec playwright install --with-deps chromium && pnpm --filter @urban-assist/customer build && pnpm exec playwright test --config e2e/playwright.quality.config.ts'"
  # Lighthouse desktop+mobile (needs CHROME_PATH from Playwright)
  Invoke-Native "docker run --rm --network host -v `"${repoRoot}:/repo`" -w /repo -e CHROME_PATH=`$(docker run --rm $playwrightImage node -e `"console.log(require('@playwright/test').chromium.executablePath())`") $playwrightImage bash -lc 'pnpm exec lhci autorun --config=lighthouserc.json && pnpm exec lhci autorun --config=lighthouserc.mobile.json'"
  Write-Host "✓ a11y-perf passed" -ForegroundColor Green
}

# ── security-e2e / a11y-perf-provider — heavy, opt-in stubs ────────────
if ($Job -contains 'security-e2e') {
  Write-Step "security-e2e — attack harness (all 3 apps)"
  Write-Host "Replicates ci.yml security-e2e: build all 3 apps → pnpm attack (playwright.security.config.ts)" -ForegroundColor DarkGray
  Invoke-Native "docker run --rm --network host -v `"${repoRoot}:/repo`" -w /repo mcr.microsoft.com/playwright:v1.62.1-noble bash -lc 'corepack enable && corepack prepare pnpm@9.0.0 --activate && pnpm install --frozen-lockfile && pnpm --filter @urban-assist/customer build && pnpm --filter @urban-assist/provider build && pnpm --filter @urban-assist/admin build && pnpm attack'"
}
if ($Job -contains 'a11y-perf-provider') {
  Write-Step "a11y-perf-provider — Playwright + Lighthouse for provider"
  Invoke-Native "docker run --rm --network host -v `"${repoRoot}:/repo`" -w /repo mcr.microsoft.com/playwright:v1.62.1-noble bash -lc 'corepack enable && corepack prepare pnpm@9.0.0 --activate && pnpm install --frozen-lockfile && pnpm exec playwright install --with-deps chromium && pnpm --filter @urban-assist/provider build && pnpm exec playwright test --config e2e/playwright.quality.provider.config.ts && export CHROME_PATH=$(node -e \"console.log(require(''@playwright/test'').chromium.executablePath())\") && pnpm exec lhci autorun --config=lighthouserc.provider.json && pnpm exec lhci autorun --config=lighthouserc.provider.mobile.json'"
}

Write-Host "`n✅ Local CI finished for jobs: $($Job -join ', ')" -ForegroundColor Green
Write-Host @"
Next:
  • `act` replay (exact YAML): docker run --rm -v /var/run/docker.sock:/var/run/docker.sock -v `${repoRoot}:/repo` -w /repo catthehacker/ubuntu:act-latest -W .github/workflows/ci.yml --container-architecture linux/amd64 -P ubuntu-latest=catthehacker/ubuntu:full-latest
  • Fast host-only (no Docker): pnpm install --frozen-lockfile; pnpm -r typecheck; pnpm -r lint; pnpm design:lint; pnpm security:lint
  • Supabase: supabase status / supabase stop (leave running between test + a11y jobs)
"@ -ForegroundColor DarkGray
