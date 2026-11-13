# Urban Assist: export everything git does NOT carry, for the Mac mini move.
#
# Run ONCE on the Windows laptop, in PowerShell 7:
#   pwsh -File scripts\mac-migration\export-from-windows.ps1
#   pwsh -File scripts\mac-migration\export-from-windows.ps1 -IncludeLarge   # also the 450 MB scratch/APK dirs
#
# Output: %USERPROFILE%\urban-assist-migration.tar.gz  (CONTAINS SECRETS: env files, .mcp.json)
# Not Desktop: Desktop is OneDrive-synced on this machine and would upload the secrets.
# Scope: web dev on the Mac. No local Supabase/Docker, no Android builds (those stay here),
# so the release keystore and android google-services.json are NOT exported.
# Move it by USB stick or local network share only. Never git, never public cloud.
# Delete it from both machines once the Mac is verified.

param(
  [string]$Repo = 'C:\workspace\urban-assist',
  # Home, not Desktop: on this machine Desktop lives under OneDrive and would upload the secrets.
  [string]$OutDir = $env:USERPROFILE,
  [switch]$IncludeLarge
)

$ErrorActionPreference = 'Stop'
Set-Location $Repo

$stamp   = Get-Date -Format 'yyyyMMdd-HHmm'
$stage   = Join-Path $env:TEMP "urban-assist-migration-$stamp"
$files   = Join-Path $stage 'files'          # mirrors repo-relative paths
$gitDir  = Join-Path $stage 'git'
$claude  = Join-Path $stage 'claude-home'
New-Item -ItemType Directory -Force $files, $gitDir, $claude | Out-Null

function Copy-Rel([string]$rel) {
  $src = Join-Path $Repo $rel
  if (-not (Test-Path $src)) { Write-Host "  skip (missing): $rel" -ForegroundColor DarkYellow; return }
  $dst = Join-Path $files $rel
  New-Item -ItemType Directory -Force (Split-Path $dst) | Out-Null
  Copy-Item $src $dst -Recurse -Force
  Write-Host "  + $rel"
}

Write-Host "`n[1/6] Secrets + env files" -ForegroundColor Cyan
# Deliberately NOT exported: the Play release keystores and android/**/google-services.json.
# APKs keep being built on this laptop, so the signing key never needs a second copy.
$secretFiles = @(
  '.env.local', '.env.sentry-build-plugin', '.env.stripe-webhook-secret.local',
  'apps/admin/.env', 'apps/admin/.env.local',
  'apps/customer/.env', 'apps/customer/.env.local',
  'apps/provider/.env', 'apps/provider/.env.local',
  'supabase/.env', '.mcp.json'
)
# Pick up any other gitignored env file added since this list was written.
# --directory collapses ignored folders (node_modules/, .next/) to one line, so this stays fast.
$secretPattern = '(^|/)\.env(\.[^/]+)?$'
git ls-files --others --ignored --exclude-standard --directory |
  Where-Object { $_ -match $secretPattern -and $_ -notmatch '\.example$' } |
  ForEach-Object { if ($secretFiles -notcontains $_) { $secretFiles += $_ } }
$secretFiles | Sort-Object -Unique | ForEach-Object { Copy-Rel $_ }

Write-Host "`n[2/6] Untracked (not ignored) work" -ForegroundColor Cyan
$large = @('scratch/', 'Urban-Company-apk-for-reverse engineering/', 'graphify-out/', 'my-project/')
git ls-files --others --exclude-standard | ForEach-Object {
  $p = $_
  $isLarge = $large | Where-Object { $p.StartsWith($_) }
  if ($isLarge -and -not $IncludeLarge) { return }
  Copy-Rel $p
}
if (-not $IncludeLarge) { Write-Host "  (skipped scratch/, APK dump, graphify-out/, my-project/ — rerun with -IncludeLarge to keep them)" -ForegroundColor DarkYellow }

Write-Host "`n[3/6] Git state: uncommitted changes, stashes, local branches" -ForegroundColor Cyan
# --output: git writes the bytes itself. Piping through PowerShell splits the patch
# into lines and Set-Content -NoNewline re-joined them with NO newlines (corrupt patches).
$patch = Join-Path $gitDir 'uncommitted.patch'
git diff HEAD --binary "--output=$patch"
git rev-parse HEAD | Set-Content (Join-Path $gitDir 'uncommitted.base')
git branch --show-current | Set-Content (Join-Path $gitDir 'current-branch')
$stashes = @(git stash list --format='%gd|%s')
for ($i = 0; $i -lt $stashes.Count; $i++) {
  $patch = Join-Path $gitDir "stash-$i.patch"
  git stash show -p --binary --include-untracked "stash@{$i}" "--output=$patch"
  git rev-parse "stash@{$i}^1" | Set-Content (Join-Path $gitDir "stash-$i.base")   # commit the patch applies to
}
$stashes | Set-Content (Join-Path $gitDir 'stash-list.txt')
git bundle create (Join-Path $gitDir 'branches.bundle') --branches 2>&1 | Out-Null
git for-each-ref --format='%(refname:short) %(upstream:short) %(upstream:track)' refs/heads |
  Set-Content (Join-Path $gitDir 'branches.txt')
Write-Host "  + uncommitted.patch, $($stashes.Count) stash patch(es), branches.bundle"

Write-Host "`n[4/6] Claude Code: project memory + global config" -ForegroundColor Cyan
$claudeHome = Join-Path $env:USERPROFILE '.claude'
$memory = Join-Path $claudeHome 'projects\C--workspace-urban-assist\memory'
Copy-Item $memory (Join-Path $claude 'project-memory') -Recurse -Force
foreach ($item in 'CLAUDE.md', 'settings.json', 'settings.local.json', 'skills', 'agents', 'commands', 'hooks') {
  $src = Join-Path $claudeHome $item
  if (Test-Path $src) { Copy-Item $src (Join-Path $claude $item) -Recurse -Force; Write-Host "  + ~/.claude/$item" }
}
Write-Host "  + project memory ($((Get-ChildItem $memory -File).Count) files)"

Write-Host "`n[5/6] Runbook, restore script, manifest" -ForegroundColor Cyan
Copy-Item (Join-Path $Repo 'scripts\mac-migration\MAC_SETUP.md') $stage
# Force LF: the Windows checkout can carry CRLF, and bash on the Mac chokes on \r.
$sh = [IO.File]::ReadAllText((Join-Path $Repo 'scripts\mac-migration\restore-on-mac.sh')) -replace "`r`n", "`n"
[IO.File]::WriteAllText((Join-Path $stage 'restore-on-mac.sh'), $sh, [Text.UTF8Encoding]::new($false))
@"
exported_at: $(Get-Date -Format o)
source_repo: $Repo
head: $(git rev-parse HEAD)
branch: $(git branch --show-current)
node_on_windows: $(node -v)
include_large: $IncludeLarge
not_exported: release keystores + android google-services.json (APK builds stay on the laptop)
"@ | Set-Content (Join-Path $stage 'MANIFEST.txt')

Write-Host "`n[6/6] Packing" -ForegroundColor Cyan
$out = Join-Path $OutDir 'urban-assist-migration.tar.gz'
if (Test-Path $out) { Remove-Item $out -Force }
tar -czf $out -C $stage .
Remove-Item $stage -Recurse -Force

$size = [math]::Round((Get-Item $out).Length / 1MB, 1)
Write-Host "`nDONE: $out ($size MB)" -ForegroundColor Green
Write-Host "Contains secrets (env files, .mcp.json). Move it by USB stick or local share only." -ForegroundColor Yellow
Write-Host "Keep this laptop: it stays the APK build machine and holds the only Play release keystore. Back that keystore up OUTSIDE this laptop too." -ForegroundColor Yellow
Write-Host "Optional before you go: push any local branches you still want (see git/branches.txt in the archive)."
