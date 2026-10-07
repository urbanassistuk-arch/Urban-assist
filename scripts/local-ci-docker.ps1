#Requires -Version 7
<#
.SYNOPSIS
  Run the full GitHub CI locally via Docker — no GitHub minutes required.

.DESCRIPTION
  Replicates .github/workflows/ci.yml + secret-scan.yml using the same
  Docker images CI uses. Jobs: static (typecheck/lint/design:lint/audit/
  security:lint), test (vitest + supabase), build (3 apps), gitleaks,
  a11y-perf, security-e2e (heavy — opt-in).

  Windows/Docker Desktop model (not bind mounts, not --network host):
    - Source lives in the named volume `ua-ci-src`, synced from `git archive HEAD`
      (git-tracked files only; e2e/.auth is copied in when present).
    - Containers join the `ua-ci-net` bridge with
      `--add-host=host.docker.internal:host-gateway`. Host Supabase is reached
      through a per-container socat loopback forwarder on 127.0.0.1:54321/54322,
      because test-support/local-supabase.ts refuses non-local Supabase hosts.
    - The Playwright browser image is derived from pnpm-lock.yaml (authoritative
      over the package.json range) and asserted before any heavy job — a stale
      image cannot launch the repo's browsers.

  Stripe: without STRIPE_SECRET_KEY + NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY the
  card-step C1 assertions skip (2 tests: mobile+desktop) — visible skip, never a
  false green. Half-config (exactly one key) is a hard error.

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

# ── container model (Windows/Docker Desktop) ────────────────────────────────
$UaNet = 'ua-ci-net'
$UaVol = 'ua-ci-src'
$NodeImage = 'node:22-bookworm'

function Write-Step($msg) { Write-Host "`n━━━ $msg ━━━" -ForegroundColor Cyan }
function Invoke-Native($cmd) {
  Write-Host "› $cmd" -ForegroundColor DarkGray
  Invoke-Expression $cmd
  if ($LASTEXITCODE -ne 0) { throw "Command failed ($LASTEXITCODE): $cmd" }
}

function Ensure-UaCiNet {
  $exists = docker network ls --format '{{.Name}}' | Select-String -Pattern "^$UaNet$"
  if (-not $exists) { Invoke-Native "docker network create $UaNet" }
}

function Sync-UaCiSrc {
  # Named-volume worktree: git-tracked files only. Gitignored runtime state
  # (apps/*/.env.local lives in the image env; e2e/.auth is copied below).
  docker volume rm -f $UaVol 2>$null | Out-Null
  Invoke-Native "docker volume create $UaVol"
  Invoke-Native "git archive --format=tar HEAD | docker run --rm -i -v ${UaVol}:/repo -w /repo $NodeImage tar -xf -"
  if (Test-Path "$repoRoot/e2e/.auth") {
    # Preserve the provider OTP-cookie cache across volume syncs (gitignored).
    Invoke-Native "docker run --rm -v ${UaVol}:/repo -v `"${repoRoot}/e2e/.auth:/in:ro`" -w /repo $NodeImage bash -lc 'mkdir -p /repo/e2e/.auth && cp -r /in/. /repo/e2e/.auth/ 2>/dev/null || true'"
  }
}

function Export-UaArtifacts($paths) {
  # Copy back out what CI uploads: playwright-report/, .lighthouseci/, vitest-report.json
  foreach ($p in $paths) {
    Invoke-Native "docker run --rm -v ${UaVol}:/repo -v `"${repoRoot}:/out`" -w /repo $NodeImage bash -lc 'mkdir -p /out/`$(dirname $p 2>/dev/null || echo .) && cp -r $p /out/$p 2>/dev/null || true'"
  }
}

function Get-PlaywrightLockVersion {
  # Derive from pnpm-lock.yaml (authoritative over the package.json ^range).
  # Lock line is `'@playwright/test':` followed by `specifier:` + `version: X.Y.Z`.
  # NOTE: -match on an array filters it and does NOT populate $Matches —
  # iterate the PostContext lines and match each one individually.
  $lockPw = $null
  foreach ($m in (Select-String -Path pnpm-lock.yaml -Pattern "'@playwright/test':\s*$" -Context 0,3)) {
    foreach ($line in $m.Context.PostContext) {
      if ($line -match 'version:\s+(\d+\.\d+\.\d+)') {
        $lockPw = $Matches[1]
        break
      }
    }
    if ($lockPw) { break }
  }
  if (-not $lockPw) { throw 'Could not resolve @playwright/test version from pnpm-lock.yaml' }
  return $lockPw
}

$lockPw = Get-PlaywrightLockVersion
$playwrightImage = "mcr.microsoft.com/playwright:v$lockPw-noble"

function Assert-PlaywrightVersion {
  Write-Host "Playwright lock version: $lockPw → image $playwrightImage" -ForegroundColor DarkGray
  Invoke-Native "docker pull $playwrightImage"
  & docker run --rm -e "EXPECTED_PW=$lockPw" $playwrightImage bash -lc 'pw=$(npx --yes playwright --version 2>/dev/null | grep -oE "[0-9]+\.[0-9]+\.[0-9]+"); if [ "$pw" != "$EXPECTED_PW" ]; then echo "image PW $pw != lock $EXPECTED_PW"; exit 1; fi; echo "PW OK $pw"'
  if ($LASTEXITCODE -ne 0) { throw "Playwright image assertion failed ($LASTEXITCODE)" }
}

function Invoke-DockerNode($innerCmd) {
  # CI=1 suppresses pnpm's interactive "remove modules?" prompt and matches CI's env.
  # Global env mirrors ci.yml lines 26-28:
  $envArgs = @(
    '-e', 'CI=1',
    '-e', 'SENTRY_AUTH_TOKEN=',
    '-e', 'NEXT_PUBLIC_APP_URL=http://localhost:3000',
    '-e', 'NEXT_PUBLIC_PROVIDER_APP_URL=http://localhost:3001',
    '-e', 'NEXT_PUBLIC_ADMIN_APP_URL=http://localhost:3002'
  )
  if ($env:NEXT_PUBLIC_PAYMENT_ELEMENT) {
    $envArgs += @('-e', "NEXT_PUBLIC_PAYMENT_ELEMENT=$env:NEXT_PUBLIC_PAYMENT_ELEMENT")
  }
  Write-Host "› docker run (node:22-bookworm) $innerCmd" -ForegroundColor DarkGray
  & docker run --rm --network $UaNet -v "${UaVol}:/repo" -w /repo @envArgs $NodeImage bash -lc "corepack enable && corepack prepare pnpm@9.0.0 --activate && $innerCmd"
  if ($LASTEXITCODE -ne 0) { throw "Command failed ($LASTEXITCODE): $innerCmd" }
}

function Get-SocatPreamble {
  # Host Supabase is on 127.0.0.1:54321/54322 of the Windows host; a bridge
  # container reaches it via host.docker.internal, but test-support/
  # local-supabase.ts refuses non-local Supabase hosts — so forward the
  # loopback ports inside the container instead of rewriting the URL.
  return "apt-get update -qq && apt-get install -y -qq socat >/dev/null 2>&1; (socat TCP-LISTEN:54321,fork,reuseaddr,bind=127.0.0.1 TCP:host.docker.internal:54321 & socat TCP-LISTEN:54322,fork,reuseaddr,bind=127.0.0.1 TCP:host.docker.internal:54322 &) ; sleep 1; "
}

function Ensure-ProviderAuth {
  # e2e/.auth/provider.json is gitignored and OTP-capped (5/15min per phone).
  if (-not (Test-Path "$repoRoot/e2e/.auth")) { New-Item -ItemType Directory -Path "$repoRoot/e2e/.auth" | Out-Null }
  $authFile = "$repoRoot/e2e/.auth/provider.json"
  if (-not (Test-Path $authFile)) {
    Write-Host "provider.json missing — first login will cost 1 OTP send (5/15min budget shared across customer+provider specs); avoid parallel/retry storms" -ForegroundColor Yellow
  } elseif ((New-TimeSpan -Start (Get-Item $authFile).LastWriteTime -End (Get-Date)).TotalMinutes -gt 10) {
    Write-Host "provider.json is >10min old and will be re-created (1 OTP send against the 5/15min budget)" -ForegroundColor Yellow
  }
}

Ensure-UaCiNet
Sync-UaCiSrc

# ── gitleaks ────────────────────────────────────────────────────────────────
if ($Job -contains 'gitleaks') {
  Write-Step "gitleaks (secret-scan.yml) — zricethezav/gitleaks:v8.28.0"
  # History scan needs .git, which `git archive` does not carry — read-only
  # bind of the host repo is the one intentional exception to the volume model.
  Invoke-Native 'docker run --rm -v "${PWD}:/repo:ro" -w /repo zricethezav/gitleaks:v8.28.0 detect --config=.gitleaks.toml --baseline-path=.gitleaks-baseline.json --redact --no-banner --verbose'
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

function Ensure-SupabaseEnv {
  $supaStatus = supabase status 2>&1 | Out-String
  if ($supaStatus -match "Stopped services" -or $supaStatus -match "not running") {
    Write-Host "Starting Supabase local stack..." -ForegroundColor DarkGray
    supabase start | Out-Host
  } else { Write-Host "Supabase already running." -ForegroundColor DarkGray }

  $envOut = supabase status -o env 2>&1 | Out-String
  $apiUrl = ($envOut | Select-String -Pattern 'API_URL="([^"]+)"').Matches[0].Groups[1].Value
  $anonKey = ($envOut | Select-String -Pattern 'ANON_KEY="([^"]+)"').Matches[0].Groups[1].Value
  $svcKey  = ($envOut | Select-String -Pattern 'SERVICE_ROLE_KEY="([^"]+)"').Matches[0].Groups[1].Value
  $env:NEXT_PUBLIC_SUPABASE_URL = $apiUrl.Trim('"')
  $env:NEXT_PUBLIC_SUPABASE_ANON_KEY = $anonKey.Trim('"')
  $env:SUPABASE_SERVICE_ROLE_KEY = $svcKey.Trim('"')
  $env:NEXT_PUBLIC_SENTRY_DSN = "https://examplepublickey@o0.ingest.de.sentry.io/0"
  Write-Host "API_URL=$env:NEXT_PUBLIC_SUPABASE_URL" -ForegroundColor DarkGray
}

# ── test (vitest + supabase) ────────────────────────────────────────────
if ($Job -contains 'test') {
  Write-Step "test — vitest with local Supabase (requires supabase CLI + Docker)"
  Ensure-SupabaseEnv
  $preamble = Get-SocatPreamble
  $socaCmd = "docker run --rm --network $UaNet --add-host=host.docker.internal:host-gateway --shm-size=2g -v ${UaVol}:/repo -w /repo -e CI=1 -e SENTRY_AUTH_TOKEN= -e NEXT_PUBLIC_SUPABASE_URL=$env:NEXT_PUBLIC_SUPABASE_URL -e NEXT_PUBLIC_SUPABASE_ANON_KEY=$env:NEXT_PUBLIC_SUPABASE_ANON_KEY -e SUPABASE_SERVICE_ROLE_KEY=$env:SUPABASE_SERVICE_ROLE_KEY -e NEXT_PUBLIC_SENTRY_DSN=$env:NEXT_PUBLIC_SENTRY_DSN $NodeImage bash -lc `"$preamble corepack enable && corepack prepare pnpm@9.0.0 --activate && pnpm install --frozen-lockfile && pnpm vitest run --reporter=default --reporter=json --outputFile=vitest-report.json`""
  Invoke-Native $socaCmd
  Export-UaArtifacts @('vitest-report.json')
  # Fail on skipped tests (mirrors ci.yml Fail if any test was skipped)
  $report = Get-Content "$repoRoot/vitest-report.json" -Raw | ConvertFrom-Json
  $skipped = @()
  if ($report.testResults) {
    foreach ($f in $report.testResults) {
      if ($f.assertionResults) {
        foreach ($t in $f.assertionResults) {
          if ($t.status -eq 'pending' -or $t.status -eq 'skipped') {
            $skipped += [PSCustomObject]@{ file = $f.name; name = $t.fullName }
          }
        }
      }
    }
  }
  if ($skipped.Count -gt 0) {
    Write-Error "$($skipped.Count) test(s) skipped:"
    $skipped | Select-Object -First 20 | ForEach-Object { Write-Error "  - $($_.file): $($_.name)" }
    throw "Failing because tests were skipped"
  }
  Write-Host "no skipped tests"
  Write-Host "✓ test passed (no skipped suites)" -ForegroundColor Green
  # supabase stop is `if: always()` in CI — leave running locally for a11y-perf reuse
}

# ── build (3 apps) ──────────────────────────────────────────────────────
if ($Job -contains 'build') {
  Write-Step "build — matrix: customer, provider, admin + source-map guard"
  if ($UseDockerForStatic) {
    Invoke-DockerNode "pnpm install --frozen-lockfile"
  }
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
  Assert-PlaywrightVersion

  # Stripe half-config breaks the Pay-now radio without producing a skip —
  # fail fast on exactly-one-key. Both keys missing = documented skip (2 tests).
  $stripeSecret = $env:STRIPE_SECRET_KEY
  $stripePublishable = $env:NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
  Write-Host "STRIPE_SECRET_KEY: $(if ($stripeSecret) {'set'} else {'unset'})  NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: $(if ($stripePublishable) {'set'} else {'unset'})" -ForegroundColor DarkGray
  if ([bool]$stripeSecret -xor [bool]$stripePublishable) {
    throw "Half-configured Stripe: set BOTH STRIPE_SECRET_KEY and NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY, or neither (neither = 2 documented card-step skips)."
  }
  $stripeEnv = ''
  if ($stripeSecret) {
    $stripeEnv = "-e STRIPE_SECRET_KEY=$stripeSecret -e NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=$stripePublishable "
    # Payment Element rollout flag: inlined at build time, so it must reach the
    # container's build AND test run or the job silently proves the Card Element
    # fallback instead (payment-element C1 skips, card-step C1 runs).
    if ($env:NEXT_PUBLIC_PAYMENT_ELEMENT) {
      $stripeEnv += "-e NEXT_PUBLIC_PAYMENT_ELEMENT=$env:NEXT_PUBLIC_PAYMENT_ELEMENT "
      Write-Host "NEXT_PUBLIC_PAYMENT_ELEMENT=$env:NEXT_PUBLIC_PAYMENT_ELEMENT (payment-element C1 runs, card-step C1 skips)" -ForegroundColor DarkGray
    }
  } else {
    Write-Warning "card-step C1 will skip (2 tests: mobile+desktop). All other quality assertions (axe, viewport, postcode, links, height) still run."
  }

  Ensure-SupabaseEnv
  $preamble = Get-SocatPreamble
  $supaEnv = "-e NEXT_PUBLIC_SUPABASE_URL=$env:NEXT_PUBLIC_SUPABASE_URL -e NEXT_PUBLIC_SUPABASE_ANON_KEY=$env:NEXT_PUBLIC_SUPABASE_ANON_KEY -e SUPABASE_SERVICE_ROLE_KEY=$env:SUPABASE_SERVICE_ROLE_KEY "
  $globalOrigins = "-e NEXT_PUBLIC_APP_URL=http://localhost:3000 -e NEXT_PUBLIC_PROVIDER_APP_URL=http://localhost:3001 -e NEXT_PUBLIC_ADMIN_APP_URL=http://localhost:3002 "
  # The quality spec expects NEXT_PUBLIC_COVERAGE_GATE=on + seeded catalogue + built customer
  Invoke-Native "docker run --rm --network $UaNet --add-host=host.docker.internal:host-gateway --shm-size=2g -v ${UaVol}:/repo -w /repo -e NEXT_PUBLIC_COVERAGE_GATE=on ${globalOrigins}${supaEnv}${stripeEnv}$playwrightImage bash -lc '$preamble corepack enable && corepack prepare pnpm@9.0.0 --activate && pnpm install --frozen-lockfile && node scripts/seed-service-skus.mjs && node scripts/seed-service-skus.mjs --check --allow-orphans && pnpm exec playwright install --with-deps chromium && pnpm --filter @urban-assist/customer build && pnpm exec playwright test --config e2e/playwright.quality.config.ts'"
  # Lighthouse desktop+mobile (CHROME_PATH resolved inside the same container —
  # the old outer `docker run` probe ran without the repo's node_modules)
  Invoke-Native "docker run --rm --network $UaNet --add-host=host.docker.internal:host-gateway --shm-size=2g -v ${UaVol}:/repo -w /repo ${globalOrigins}${supaEnv}$playwrightImage bash -lc '$preamble corepack enable && corepack prepare pnpm@9.0.0 --activate && export CHROME_PATH=`$(find /ms-playwright -name chrome -type f | head -1) && pnpm exec lhci autorun --config=lighthouserc.json && pnpm exec lhci autorun --config=lighthouserc.mobile.json'"
  Export-UaArtifacts @('playwright-report/', '.lighthouseci/')
  Write-Host "✓ a11y-perf passed" -ForegroundColor Green
}

# ── security-e2e / a11y-perf-provider — heavy, opt-in ────────────────────
if ($Job -contains 'security-e2e') {
  Write-Step "security-e2e — attack harness (all 3 apps)"
  Write-Host "Replicates ci.yml security-e2e: build all 3 apps → pnpm attack (playwright.security.config.ts)" -ForegroundColor DarkGray
  Assert-PlaywrightVersion
  Ensure-SupabaseEnv
  $preamble = Get-SocatPreamble
  $supaEnv = "-e NEXT_PUBLIC_SUPABASE_URL=$env:NEXT_PUBLIC_SUPABASE_URL -e NEXT_PUBLIC_SUPABASE_ANON_KEY=$env:NEXT_PUBLIC_SUPABASE_ANON_KEY -e SUPABASE_SERVICE_ROLE_KEY=$env:SUPABASE_SERVICE_ROLE_KEY "
  $globalOrigins = "-e NEXT_PUBLIC_APP_URL=http://localhost:3000 -e NEXT_PUBLIC_PROVIDER_APP_URL=http://localhost:3001 -e NEXT_PUBLIC_ADMIN_APP_URL=http://localhost:3002 "
  Invoke-Native "docker run --rm --network $UaNet --add-host=host.docker.internal:host-gateway --shm-size=2g -v ${UaVol}:/repo -w /repo -e CI=1 ${globalOrigins}${supaEnv}$playwrightImage bash -lc '$preamble corepack enable && corepack prepare pnpm@9.0.0 --activate && pnpm install --frozen-lockfile && pnpm exec playwright install --with-deps chromium && pnpm --filter @urban-assist/customer build && pnpm --filter @urban-assist/provider build && pnpm --filter @urban-assist/admin build && pnpm attack'"
  Export-UaArtifacts @('playwright-report/', 'test-results/')
}

if ($Job -contains 'a11y-perf-provider') {
  Write-Step "a11y-perf-provider — Playwright + Lighthouse for provider"
  Assert-PlaywrightVersion
  Ensure-ProviderAuth
  Sync-UaCiSrc  # re-sync so the just-refreshed auth cache is in the volume
  Ensure-SupabaseEnv
  $preamble = Get-SocatPreamble
  $supaEnv = "-e NEXT_PUBLIC_SUPABASE_URL=$env:NEXT_PUBLIC_SUPABASE_URL -e NEXT_PUBLIC_SUPABASE_ANON_KEY=$env:NEXT_PUBLIC_SUPABASE_ANON_KEY -e SUPABASE_SERVICE_ROLE_KEY=$env:SUPABASE_SERVICE_ROLE_KEY "
  $globalOrigins = "-e NEXT_PUBLIC_APP_URL=http://localhost:3000 -e NEXT_PUBLIC_PROVIDER_APP_URL=http://localhost:3001 -e NEXT_PUBLIC_ADMIN_APP_URL=http://localhost:3002 "
  Invoke-Native "docker run --rm --network $UaNet --add-host=host.docker.internal:host-gateway --shm-size=2g -v ${UaVol}:/repo -w /repo ${globalOrigins}${supaEnv}$playwrightImage bash -lc '$preamble corepack enable && corepack prepare pnpm@9.0.0 --activate && pnpm install --frozen-lockfile && pnpm exec playwright install --with-deps chromium && pnpm --filter @urban-assist/provider build && pnpm exec playwright test --config e2e/playwright.quality.provider.config.ts && export CHROME_PATH=`$(find /ms-playwright -name chrome -type f | head -1) && pnpm exec lhci autorun --config=lighthouserc.provider.json && pnpm exec lhci autorun --config=lighthouserc.provider.mobile.json'"
  Export-UaArtifacts @('playwright-report-provider/', '.lighthouseci/')
}

Write-Host "`n✅ Local CI finished for jobs: $($Job -join ', ')" -ForegroundColor Green
Write-Host @"
Next:
  • `act` replay (exact YAML): docker run --rm -v /var/run/docker.sock:/var/run/docker.sock -v `${repoRoot}:/repo` -w /repo catthehacker/ubuntu:act-latest -W .github/workflows/ci.yml --container-architecture linux/amd64 -P ubuntu-latest=catthehacker/ubuntu:full-latest
  • Fast host-only (no Docker): pnpm install --frozen-lockfile; pnpm -r typecheck; pnpm -r lint; pnpm design:lint; pnpm security:lint
  • Supabase: supabase status / supabase stop (leave running between test + a11y jobs)
"@ -ForegroundColor DarkGray
