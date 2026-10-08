$ErrorActionPreference = "Stop"

$sw = [System.Diagnostics.Stopwatch]::StartNew()
Write-Host "Running local-ci-docker.ps1 for static,test,build,gitleaks..."

try {
    ./scripts/local-ci-docker.ps1 -Job static,test,build,gitleaks
    $sw.Stop()
    Write-Host "SUCCESS: static,test,build,gitleaks completed in $($sw.Elapsed.TotalSeconds)s ($($sw.Elapsed.ToString()))" -ForegroundColor Green
} catch {
    $sw.Stop()
    Write-Host "FAILED after $($sw.Elapsed.TotalSeconds)s: $_" -ForegroundColor Red
    exit 1
}
