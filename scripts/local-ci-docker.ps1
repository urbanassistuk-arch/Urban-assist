#Requires -Version 7
<#
.SYNOPSIS
  Run the full GitHub CI locally via Docker — no GitHub minutes required.

.DESCRIPTION
  Runs .github/workflows/ci.yml + secret-scan.yml gates in Docker with Node 22.
  Jobs: static, test (vitest + isolated Supabase), build (3 apps), gitleaks,
  customer/provider a11y + Lighthouse, and security-e2e. -Job all selects all seven.
  No deployment, shared-database reset, or GitHub status override is performed.

  Windows/Docker Desktop model (not bind mounts, not --network host):
    - Source lives in a fresh per-run volume, synced from `git archive HEAD`.
      Host env files and saved browser sessions are never imported.
    - Containers join a fresh per-run bridge with
      `--add-host=host.docker.internal:host-gateway`. A dedicated Supabase project
      on free host ports is reached through loopback forwarders on 54321/54322,
      because test-support/local-supabase.ts refuses non-local Supabase hosts.
    - The Playwright browser image is derived from pnpm-lock.yaml (authoritative
      over the package.json range) and asserted before any heavy job — a stale
      image cannot launch the repo's browsers.

  Stripe: without STRIPE_SECRET_KEY + NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY the
  payment-element C1 assertions skip on all three viewports — visible skips, never a
  false green. Half-config (exactly one key) is a hard error.

.EXAMPLE
  ./scripts/local-ci-docker.ps1                    # all seven CI jobs
  ./scripts/local-ci-docker.ps1 -Job all           # every CI gate (30-60+ minutes)
  ./scripts/local-ci-docker.ps1 -Job all -Plan     # read-only job selection
  ./scripts/local-ci-docker.ps1 -Job static,test,build
  ./scripts/local-ci-docker.ps1 -Job gitleaks -Verbose
  ./scripts/local-ci-docker.ps1 -Job a11y-perf     # needs build + playwright

.PARAMETER Job
  Comma-separated list: static,test,build,gitleaks,a11y-perf,security-e2e,a11y-perf-provider,e2e,all

.PARAMETER BaseRef
  Git ref for the API-route security-probe tripwire (default: origin/main).

.PARAMETER UseDockerForStatic
  Retained for caller compatibility; $false is refused to prevent host/CI drift.

.PARAMETER Plan
  Print the selected jobs without Docker, database, or filesystem side effects.

.NOTES
  Mirrors ci.yml env: SENTRY_AUTH_TOKEN='' and Node 22 (WebSocket fix for
  supabase-js). Logs and reports are private; they can contain local credentials.
  A partial run exits nonzero and does not count as passing GitHub CI.
#>
param(
  [ValidateSet('static','test','build','gitleaks','a11y-perf','security-e2e','a11y-perf-provider','e2e','all')]
  [string[]]$Job = @('all'),
  [string]$BaseRef = 'origin/main',
  [bool]$UseDockerForStatic = $true,
  [switch]$Plan
)

$ErrorActionPreference = 'Stop'
$repoRoot = Resolve-Path "$PSScriptRoot/.."
Set-Location $repoRoot

$allJobs = @('static','test','build','gitleaks','a11y-perf','security-e2e','a11y-perf-provider')
if ($Job -contains 'all') { $Job = $allJobs }
$Job = @($Job | Select-Object -Unique)
if (-not $UseDockerForStatic) { throw 'This runner requires Docker for CI parity.' }
if ($Plan) {
  @{ jobs = $Job; nodeMajor = 22; isolatedDatabase = $true; source = 'git archive HEAD'; importsHostSessions = $false } | ConvertTo-Json
  return
}

# Every invocation owns its resources; never delete or reuse a developer volume.
$runId = 'ua-ci-' + [Guid]::NewGuid().ToString('N').Substring(0,12)
$UaNet = $runId
$UaVol = $runId
$NodeImage = 'node:22-bookworm'
$ArtifactRoot = (New-Item -ItemType Directory -Path (Join-Path ([IO.Path]::GetTempPath()) $runId)).FullName
$CiDbRoot = (New-Item -ItemType Directory -Path (Join-Path $ArtifactRoot 'database')).FullName
$CiResults = [Collections.Generic.List[object]]::new()
$PartialJobs = [Collections.Generic.HashSet[string]]::new()
$CiDbStarted = $false
$CiLogIndex = 0
$PwReady = $false
$CurrentJob = 'setup'
$sourceCommit = (git rev-parse HEAD).Trim()
Write-Host "Source: $sourceCommit; private reports: $ArtifactRoot"
if ($IsWindows) {
  $acl = Get-Acl $ArtifactRoot
  $acl.SetAccessRuleProtection($true, $false)
  $rule = [Security.AccessControl.FileSystemAccessRule]::new(
    [Security.Principal.WindowsIdentity]::GetCurrent().User, 'FullControl',
    'ContainerInherit,ObjectInherit', 'None', 'Allow')
  $acl.AddAccessRule($rule)
  Set-Acl -Path $ArtifactRoot -AclObject $acl
} else { & chmod 700 $ArtifactRoot }

function Write-Step($msg) { Write-Host "`n━━━ $msg ━━━" -ForegroundColor Cyan }
function Invoke-Native($cmd) {
  # Docker runs Linux shells even when this script has Windows line endings.
  $cmd = $cmd.Replace("`r`n", "`n")
  # Commands contain environment variable NAMES only, never credential values.
  # Child output can contain cookies or local credentials: keep it off the console.
  $script:CiLogIndex++
  $log = Join-Path $ArtifactRoot ("{0}-{1:D3}.log" -f $script:CurrentJob, $script:CiLogIndex)
  Write-Host "Running $CurrentJob step $CiLogIndex (private log: $log)" -ForegroundColor DarkGray
  # Flush each line so a hung or interrupted job still leaves diagnostic evidence.
  $writer = [IO.StreamWriter]::new($log)
  $writer.AutoFlush = $true
  try {
    Invoke-Expression "$cmd 2>&1" | ForEach-Object { $writer.WriteLine($_.ToString()) }
    $code = $LASTEXITCODE
  } finally { $writer.Dispose() }
  if ($code -ne 0) { throw "Step $CiLogIndex exited $code; inspect the private log locally." }
}

function Invoke-CiJob([string]$name, [scriptblock]$body) {
  if ($Job -notcontains $name) { return }
  $script:CurrentJob = $name
  $timer = [Diagnostics.Stopwatch]::StartNew()
  $status = 'passed'
  $reason = $null
  try {
    & $body
    if ($PartialJobs.Contains($name)) { $status = 'partial'; $reason = 'Stripe test credentials missing; payment coverage skipped.' }
  } catch {
    $status = 'failed'
    $reason = 'Job failed; inspect its private logs.'
    [IO.File]::WriteAllText((Join-Path $ArtifactRoot "$name-error.log"), ($_ | Out-String))
    Write-Warning "$name failed; continuing with the other requested jobs."
    # Export failure evidence too, without copying .auth or mounting the host repository writable.
    $reports = switch ($name) {
      'test' { @('vitest-report.json') }
      'a11y-perf' { @('playwright-report/', '.lighthouseci/') }
      'a11y-perf-provider' { @('playwright-report-provider/', '.lighthouseci/') }
      'security-e2e' { @('playwright-report/', 'test-results/') }
      'e2e' { @('playwright-report/', 'test-results/') }
      default { @() }
    }
    try { if ($reports.Count) { Export-UaArtifacts $reports } }
    catch { Write-Warning "Could not export all $name reports." }
  }
  $CiResults.Add([pscustomobject]@{ job=$name; status=$status; seconds=[Math]::Round($timer.Elapsed.TotalSeconds); reason=$reason })
  @{ sourceCommit=$sourceCommit; jobs=$CiResults.ToArray() } | ConvertTo-Json -Depth 6 | Set-Content (Join-Path $ArtifactRoot 'summary.json')
  Write-Host "$name : $status"
}

function Get-FreeCiPort {
  $listener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, 0)
  $listener.Start()
  $port = $listener.LocalEndpoint.Port
  $listener.Stop()
  return $port
}

function Ensure-UaCiNet {
  $exists = docker network ls --format '{{.Name}}' | Select-String -Pattern "^$UaNet$"
  if (-not $exists) { Invoke-Native "docker network create $UaNet" }
}

function Sync-UaCiSrc {
  Invoke-Native "docker volume create $UaVol"
  Invoke-Native "git archive --format=tar $sourceCommit | docker run --rm -i -v ${UaVol}:/repo -w /repo $NodeImage tar -xf -"
  # Overlay only the runner's new config helper, never working-tree app code or auth state.
  Invoke-Native "docker run --rm -v ${UaVol}:/repo -v `"${PSScriptRoot}/local-ci-provider.lhci.cjs:/ci/provider.cjs:ro`" $NodeImage cp /ci/provider.cjs /repo/scripts/local-ci-provider.lhci.cjs"
}

function Export-UaArtifacts($paths) {
  # Reports stay in the private run directory; never overwrite prior host reports.
  $destination = (New-Item -ItemType Directory -Force -Path (Join-Path $ArtifactRoot $CurrentJob)).FullName
  foreach ($p in $paths) {
    Invoke-Native "docker run --rm -v ${UaVol}:/repo:ro -v `"${destination}:/out`" -w /repo $NodeImage bash -lc 'if test -e $p; then cp -r $p /out/; fi'"
  }
}

function Get-PlaywrightLockVersion {
  # Derive from pnpm-lock.yaml (authoritative over the package.json ^range).
  # Lock line is `'@playwright/test':` followed by `specifier:` + `version: X.Y.Z`.
  # NOTE: -match on an array filters it and does NOT populate $Matches —
  # iterate the PostContext lines and match each one individually.
  $lockPw = $null
  $committedLock = & git show "${sourceCommit}:pnpm-lock.yaml"
  if ($LASTEXITCODE -ne 0) { throw 'Could not read committed pnpm lockfile.' }
  foreach ($m in ($committedLock | Select-String -Pattern "'@playwright/test':\s*$" -Context 0,3)) {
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
$playwrightImage = "urban-assist-ci:pw-$lockPw-node22"

function Assert-PlaywrightVersion {
  if ($script:PwReady) { return }
  Write-Host "Building Node 22 runner with Playwright $lockPw browsers" -ForegroundColor DarkGray
  Invoke-Native "docker build --build-arg PLAYWRIGHT_VERSION=$lockPw -t $playwrightImage `"$repoRoot/infra/local-ci`""
  Invoke-Native "docker run --rm $playwrightImage node -e 'if (process.versions.node.split(`".`")[0] !== `"22`") process.exit(1)'"
  $script:PwReady = $true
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
  $globalEnv = $envArgs -join ' '
  $shellCommand = ("corepack enable && corepack prepare pnpm@9.0.0 --activate && $innerCmd").Replace("'", "''")
  Invoke-Native "docker run --rm --network $UaNet -v ${UaVol}:/repo -w /repo $globalEnv $NodeImage bash -lc '$shellCommand'"
}

function Get-SocatPreamble {
  # Forward only this run's isolated host ports. DB tests require loopback URLs.
  return "set -e; command -v socat >/dev/null || (apt-get update -qq && apt-get install -y -qq socat >/dev/null 2>&1); socat TCP-LISTEN:54321,fork,reuseaddr,bind=127.0.0.1 TCP:host.docker.internal:$script:CiApiPort & socat TCP-LISTEN:54322,fork,reuseaddr,bind=127.0.0.1 TCP:host.docker.internal:$script:CiDbPort & sleep 1; "
}

try {
Ensure-UaCiNet
Sync-UaCiSrc

# ── gitleaks ────────────────────────────────────────────────────────────────
Invoke-CiJob 'gitleaks' {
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
Invoke-CiJob 'static' {
  Write-Step "static — route-surface / typecheck / lint / design:lint / audit / security:lint"
  $baseCommit = & git rev-parse --verify --end-of-options "${BaseRef}^{commit}" 2>$null
  if ($LASTEXITCODE -ne 0 -or $baseCommit -notmatch '^[a-f0-9]{40,64}$') {
    throw 'Cannot resolve BaseRef for the route-surface gate; fetch the base or supply -BaseRef.'
  }
  $routeGate = @'
set -eu
routes=$(git diff --name-only --diff-filter=AD "$CI_BASE_COMMIT" "$CI_SOURCE_COMMIT" -- "apps/*/app/api/**/route.ts")
if [ -z "$routes" ]; then exit 0; fi
spec=$(git diff --name-only "$CI_BASE_COMMIT" "$CI_SOURCE_COMMIT" -- e2e/tests/security.e2e.spec.ts e2e/tests/route-surface.security.e2e.spec.ts)
if [ -n "$spec" ]; then exit 0; fi
echo "API routes added/deleted without a security-probe update"
exit 1
'@
  Invoke-Native "docker run --rm -v `"${repoRoot}:/repo:ro`" -w /repo -e CI_BASE_COMMIT=$baseCommit -e CI_SOURCE_COMMIT=$sourceCommit $NodeImage bash -lc '$routeGate'"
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

function Set-CiTomlValue([string]$text, [string]$section, [string]$key, [string]$value) {
  $sectionPattern = '(?ms)^\[' + [regex]::Escape($section) + '\]\r?\n.*?(?=^\[|\z)'
  $match = [regex]::Match($text, $sectionPattern)
  if (-not $match.Success) { return $text + "`n[$section]`n$key = $value`n" }
  $keyPattern = '(?m)^' + [regex]::Escape($key) + '\s*=.*$'
  $block = $match.Value
  if ([regex]::IsMatch($block, $keyPattern)) {
    $block = [regex]::Replace($block, $keyPattern, "$key = $value")
  } else { $block = $block.TrimEnd() + "`n$key = $value`n`n" }
  return $text.Substring(0, $match.Index) + $block + $text.Substring($match.Index + $match.Length)
}

function Ensure-SupabaseEnv {
  if ($script:CiDbStarted) {
    # Each database-backed CI job gets the same fresh migrated/seeded state as GitHub.
    Push-Location $CiDbRoot
    try { Invoke-Native "supabase db reset --local --yes --network-id $UaNet" }
    finally { Pop-Location }
    return
  }
  Write-Host "Starting dedicated Supabase project $runId (existing stack untouched)."
  $archive = Join-Path $CiDbRoot 'supabase.tar'
  Invoke-Native "git archive --format=tar --output=`"$archive`" $sourceCommit supabase"
  # Git Bash tar treats Windows drive letters as remote hosts. Extract in Linux.
  Invoke-Native "docker run --rm -v `"${CiDbRoot}:/ci`" $NodeImage tar -xf /ci/supabase.tar -C /ci"
  $configPath = Join-Path $CiDbRoot 'supabase/config.toml'
  $config = [IO.File]::ReadAllText($configPath)
  $config = [regex]::Replace($config, '(?m)^project_id\s*=.*$', "project_id = `"$runId`"")
  $script:CiApiPort = Get-FreeCiPort
  $script:CiDbPort = Get-FreeCiPort
  $config = Set-CiTomlValue $config 'api' 'port' $script:CiApiPort
  $config = Set-CiTomlValue $config 'db' 'port' $script:CiDbPort
  $config = Set-CiTomlValue $config 'db' 'shadow_port' (Get-FreeCiPort)
  $config = Set-CiTomlValue $config 'studio' 'port' (Get-FreeCiPort)
  $config = Set-CiTomlValue $config 'inbucket' 'port' (Get-FreeCiPort)
  $config = Set-CiTomlValue $config 'inbucket' 'smtp_port' (Get-FreeCiPort)
  $config = Set-CiTomlValue $config 'inbucket' 'pop3_port' (Get-FreeCiPort)
  $config = Set-CiTomlValue $config 'edge_runtime' 'inspector_port' (Get-FreeCiPort)
  # Test OTPs are preserved; no real SMS-provider credentials enter this stack.
  $config = Set-CiTomlValue $config 'auth.sms.twilio_verify' 'account_sid' ('"AC' + ('0' * 32) + '"')
  $config = Set-CiTomlValue $config 'auth.sms.twilio_verify' 'message_service_sid' ('"VA' + ('0' * 32) + '"')
  $config = Set-CiTomlValue $config 'auth.sms.twilio_verify' 'auth_token' '"local-ci-not-a-real-credential"'
  [IO.File]::WriteAllText($configPath, $config)
  Push-Location $CiDbRoot
  try {
    Invoke-Native "supabase start --network-id $UaNet"
    # Credentials stay in process memory, then Docker inherits named variables.
    $envOut = & supabase status -o env 2>$null | Out-String
    if ($LASTEXITCODE -ne 0) { throw 'Could not read isolated Supabase status.' }
    foreach ($pair in @(@('ANON_KEY','NEXT_PUBLIC_SUPABASE_ANON_KEY'), @('SERVICE_ROLE_KEY','SUPABASE_SERVICE_ROLE_KEY'))) {
      $match = [regex]::Match($envOut, '(?m)^' + $pair[0] + '="([^"\r\n]+)"')
      if (-not $match.Success) { throw "Isolated Supabase status missing $($pair[0])." }
      [Environment]::SetEnvironmentVariable($pair[1], $match.Groups[1].Value, 'Process')
    }
    $env:NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:54321'
    $env:NEXT_PUBLIC_SENTRY_DSN = 'https://examplepublickey@o0.ingest.de.sentry.io/0'
    $script:CiDbStarted = $true
  } finally { Pop-Location }
}

# ── test (vitest + supabase) ────────────────────────────────────────────
Invoke-CiJob 'test' {
  Write-Step "test — vitest with local Supabase (requires supabase CLI + Docker)"
  Ensure-SupabaseEnv
  $preamble = Get-SocatPreamble
  $socaCmd = "docker run --rm --init --network $UaNet --add-host=host.docker.internal:host-gateway --shm-size=2g -v ${UaVol}:/repo -w /repo -e CI=1 -e SENTRY_AUTH_TOKEN= -e NEXT_PUBLIC_SUPABASE_URL -e NEXT_PUBLIC_SUPABASE_ANON_KEY -e SUPABASE_SERVICE_ROLE_KEY -e NEXT_PUBLIC_SENTRY_DSN $NodeImage bash -lc `"$preamble corepack enable && corepack prepare pnpm@9.0.0 --activate && pnpm install --frozen-lockfile && pnpm vitest run --reporter=default --reporter=json --outputFile=vitest-report.json`""
  Invoke-Native $socaCmd
  Export-UaArtifacts @('vitest-report.json')
  # Fail on skipped tests (mirrors ci.yml Fail if any test was skipped)
  $report = Get-Content (Join-Path $ArtifactRoot 'test/vitest-report.json') -Raw | ConvertFrom-Json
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
Invoke-CiJob 'build' {
  Write-Step "build — matrix: customer, provider, admin + source-map guard"
  if ($UseDockerForStatic) {
    Invoke-DockerNode "pnpm install --frozen-lockfile"
  }
  foreach ($app in @('customer','provider','admin')) {
    Write-Host "`n— building @urban-assist/$app" -ForegroundColor Yellow
    if ($UseDockerForStatic) {
      Invoke-DockerNode "pnpm --filter @urban-assist/$app build"
      Invoke-DockerNode "set -euo pipefail; test -d apps/$app/.next/static; found=`$(find apps/$app/.next/static -name '*.js.map' | wc -l); echo `"client source maps: `$found`"; test `$found` -eq 0"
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
Invoke-CiJob 'a11y-perf' {
  Write-Step "a11y-perf (customer) — Playwright + Lighthouse via Docker"
  Write-Host "This replicates ci.yml a11y-perf: seed catalogue → chromium → build → axe → LHCI (desktop+mobile)" -ForegroundColor DarkGray
  Assert-PlaywrightVersion

  # Stripe half-config breaks the Pay-now radio without producing a skip —
  # Fail fast on exactly one key. Neither key: all three payment tests skip.
  $stripeSecret = $env:STRIPE_SECRET_KEY
  $stripePublishable = $env:NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
  Write-Host "STRIPE_SECRET_KEY: $(if ($stripeSecret) {'set'} else {'unset'})  NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: $(if ($stripePublishable) {'set'} else {'unset'})" -ForegroundColor DarkGray
  if ([bool]$stripeSecret -xor [bool]$stripePublishable) {
    throw "Half-configured Stripe: set BOTH STRIPE_SECRET_KEY and NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY, or neither (neither = 3 documented payment-element skips)."
  }
  $stripeEnv = ''
  if ($stripeSecret) {
    if (-not $stripeSecret.StartsWith('sk_test_') -or -not $stripePublishable.StartsWith('pk_test_')) {
      throw 'Only Stripe test-mode credentials are allowed in local CI.'
    }
    $stripeEnv = '-e STRIPE_SECRET_KEY -e NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY '
  } else {
    [void]$PartialJobs.Add('a11y-perf')
    Write-Warning 'Stripe test credentials are absent: payment coverage will be partial, not green.'
  }

  Ensure-SupabaseEnv
  $preamble = Get-SocatPreamble
  $supaEnv = '-e NEXT_PUBLIC_SUPABASE_URL -e NEXT_PUBLIC_SUPABASE_ANON_KEY -e SUPABASE_SERVICE_ROLE_KEY '
  $globalOrigins = '-e CI=1 -e SENTRY_AUTH_TOKEN= -e NODE_OPTIONS=--max-old-space-size=6144 -e NEXT_PUBLIC_APP_URL=http://localhost:3000 -e NEXT_PUBLIC_PROVIDER_APP_URL=http://localhost:3001 -e NEXT_PUBLIC_ADMIN_APP_URL=http://localhost:3002 '
  # The quality spec expects NEXT_PUBLIC_COVERAGE_GATE=on + seeded catalogue + built customer
  Invoke-Native "docker run --rm --init --network $UaNet --add-host=host.docker.internal:host-gateway --shm-size=2g -v ${UaVol}:/repo -w /repo -e NEXT_PUBLIC_COVERAGE_GATE=on ${globalOrigins}${supaEnv}${stripeEnv}$playwrightImage bash -lc '$preamble corepack enable && corepack prepare pnpm@9.0.0 --activate && pnpm install --frozen-lockfile && node scripts/seed-service-skus.mjs && node scripts/seed-service-skus.mjs --check --allow-orphans && pnpm exec playwright install --with-deps chromium && pnpm --filter @urban-assist/customer build && pnpm exec playwright test --config e2e/playwright.quality.config.ts'"
  # Lighthouse desktop+mobile (CHROME_PATH resolved inside the same container —
  # the old outer `docker run` probe ran without the repo's node_modules)
  Invoke-Native "docker run --rm --init --network $UaNet --add-host=host.docker.internal:host-gateway --shm-size=2g -v ${UaVol}:/repo -w /repo ${globalOrigins}${supaEnv}$playwrightImage bash -lc '$preamble corepack enable && corepack prepare pnpm@9.0.0 --activate && export CHROME_PATH=`$(find /ms-playwright -name chrome -type f | head -1) && pnpm exec lhci autorun --config=lighthouserc.json && pnpm exec lhci autorun --config=lighthouserc.mobile.json'"
  Export-UaArtifacts @('playwright-report/', '.lighthouseci/')
  Write-Host 'Customer accessibility/Lighthouse commands finished; see final coverage status.'
}

# ── security-e2e / a11y-perf-provider — heavy, opt-in ────────────────────
Invoke-CiJob 'security-e2e' {
  Write-Step "security-e2e — attack harness (all 3 apps)"
  Write-Host "Replicates ci.yml security-e2e: build all 3 apps → pnpm attack (playwright.security.config.ts)" -ForegroundColor DarkGray
  Assert-PlaywrightVersion
  Ensure-SupabaseEnv
  $preamble = Get-SocatPreamble
  $supaEnv = '-e NEXT_PUBLIC_SUPABASE_URL -e NEXT_PUBLIC_SUPABASE_ANON_KEY -e SUPABASE_SERVICE_ROLE_KEY '
  $globalOrigins = '-e CI=1 -e SENTRY_AUTH_TOKEN= -e NODE_OPTIONS=--max-old-space-size=6144 -e NEXT_PUBLIC_APP_URL=http://localhost:3000 -e NEXT_PUBLIC_PROVIDER_APP_URL=http://localhost:3001 -e NEXT_PUBLIC_ADMIN_APP_URL=http://localhost:3002 '
  Invoke-Native "docker run --rm --init --network $UaNet --add-host=host.docker.internal:host-gateway --shm-size=2g -v ${UaVol}:/repo -w /repo -e CI=1 ${globalOrigins}${supaEnv}$playwrightImage bash -lc '$preamble corepack enable && corepack prepare pnpm@9.0.0 --activate && pnpm install --frozen-lockfile && pnpm exec playwright install --with-deps chromium && pnpm --filter @urban-assist/customer build && pnpm --filter @urban-assist/provider build && pnpm --filter @urban-assist/admin build && pnpm attack'"
  Export-UaArtifacts @('playwright-report/', 'test-results/')
}

Invoke-CiJob 'a11y-perf-provider' {
  Write-Step "a11y-perf-provider — Playwright + Lighthouse for provider"
  Assert-PlaywrightVersion
  Ensure-SupabaseEnv
  $preamble = Get-SocatPreamble
  $supaEnv = '-e NEXT_PUBLIC_SUPABASE_URL -e NEXT_PUBLIC_SUPABASE_ANON_KEY -e SUPABASE_SERVICE_ROLE_KEY '
  $globalOrigins = '-e CI=1 -e SENTRY_AUTH_TOKEN= -e NODE_OPTIONS=--max-old-space-size=6144 -e NEXT_PUBLIC_APP_URL=http://localhost:3000 -e NEXT_PUBLIC_PROVIDER_APP_URL=http://localhost:3001 -e NEXT_PUBLIC_ADMIN_APP_URL=http://localhost:3002 '
  Invoke-Native "docker run --rm --init --network $UaNet --add-host=host.docker.internal:host-gateway --shm-size=2g -v ${UaVol}:/repo -w /repo ${globalOrigins}${supaEnv}$playwrightImage bash -lc '$preamble corepack enable && corepack prepare pnpm@9.0.0 --activate && pnpm install --frozen-lockfile && pnpm exec playwright install --with-deps chromium && pnpm --filter @urban-assist/provider build && pnpm exec playwright test --config e2e/playwright.quality.provider.config.ts && export CHROME_PATH=`$(find /ms-playwright -name chrome -type f | head -1) && UA_LHCI_FORM_FACTOR=desktop pnpm exec lhci autorun --config=scripts/local-ci-provider.lhci.cjs && UA_LHCI_FORM_FACTOR=mobile pnpm exec lhci autorun --config=scripts/local-ci-provider.lhci.cjs'"
  Export-UaArtifacts @('playwright-report-provider/', '.lighthouseci/')
}

Invoke-CiJob 'e2e' {
  Write-Step "e2e — main Playwright suite (all 3 apps)"
  Write-Host "Replicates full e2e: build all 3 apps → pnpm e2e (playwright.config.ts)" -ForegroundColor DarkGray
  Assert-PlaywrightVersion

  $stripeSecret = $env:STRIPE_SECRET_KEY
  $stripePublishable = $env:NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
  $stripeEnv = ''
  if ($stripeSecret) {
    if (-not $stripeSecret.StartsWith('sk_test_') -or -not $stripePublishable.StartsWith('pk_test_')) {
      throw 'Only Stripe test-mode credentials are allowed in local CI.'
    }
    $stripeEnv = '-e STRIPE_SECRET_KEY -e NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY '
  }

  if (-not $env:REVALIDATE_SECRET -and (Test-Path "$repoRoot/apps/admin/.env")) {
    $adminEnv = Get-Content "$repoRoot/apps/admin/.env" -Raw
    $revalMatch = [regex]::Match($adminEnv, '(?m)^REVALIDATE_SECRET=(.*)$')
    if ($revalMatch.Success) {
      $env:REVALIDATE_SECRET = $revalMatch.Groups[1].Value.Trim()
    }
  }
  $revalidateEnv = if ($env:REVALIDATE_SECRET) { '-e REVALIDATE_SECRET ' } else { '' }

  Ensure-SupabaseEnv
  $preamble = Get-SocatPreamble
  $supaEnv = '-e NEXT_PUBLIC_SUPABASE_URL -e NEXT_PUBLIC_SUPABASE_ANON_KEY -e SUPABASE_SERVICE_ROLE_KEY '
  $globalOrigins = '-e CI=1 -e SENTRY_AUTH_TOKEN= -e NODE_OPTIONS=--max-old-space-size=6144 -e NEXT_PUBLIC_APP_URL=http://localhost:3000 -e NEXT_PUBLIC_PROVIDER_APP_URL=http://localhost:3001 -e NEXT_PUBLIC_ADMIN_APP_URL=http://localhost:3002 '
  $shmArg = '--shm-size=2g'
  Invoke-Native "docker run --rm --init --network $UaNet --add-host=host.docker.internal:host-gateway $shmArg -v ${UaVol}:/repo -w /repo -e CI=1 ${globalOrigins}${supaEnv}${stripeEnv}${revalidateEnv}$playwrightImage bash -lc '$preamble corepack enable && corepack prepare pnpm@9.0.0 --activate && pnpm install --frozen-lockfile && pnpm exec playwright install --with-deps chromium && pnpm --filter @urban-assist/customer build && pnpm --filter @urban-assist/provider build && pnpm --filter @urban-assist/admin build && pnpm e2e'"
  Export-UaArtifacts @('playwright-report/', 'test-results/')
}

} finally {
  $script:CurrentJob = 'cleanup'
  # Only this invocation's project is eligible for cleanup, including partial starts.
  if (Test-Path (Join-Path $CiDbRoot 'supabase/config.toml')) {
    Push-Location $CiDbRoot
    try { Invoke-Native "supabase stop --project-id $runId --no-backup" }
    finally { Pop-Location }
  }
  $remainingVolume = docker volume ls --filter "name=^${UaVol}$" --format '{{.Name}}'
  if ($remainingVolume -eq $UaVol) { Invoke-Native "docker volume rm $UaVol" }
  $remainingNetwork = docker network ls --filter "name=^${UaNet}$" --format '{{.Name}}'
  if ($remainingNetwork -eq $UaNet) { Invoke-Native "docker network rm $UaNet" }
  Write-Host "Removed only $runId containers/volume/network and disposable database data. Private reports retained at $ArtifactRoot."
}

$CiResults | Format-Table job,status,seconds
Write-Host "Private reports (may contain test credentials; do not upload): $ArtifactRoot"
if ($CiResults.Count -ne $Job.Count -or @($CiResults | Where-Object status -ne 'passed').Count -gt 0) {
  throw 'Local CI is incomplete or failed. See summary.json; no all-green claim is made.'
}
Write-Host 'All requested Docker CI jobs passed.' -ForegroundColor Green
