# One-shot local API: optional deps (Ch2+) -> venv -> editable install -> uvicorn (see serve.py).
# Run: .\backend\start-backend.ps1   or   backend\start-backend.cmd
$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "scripts\_windows.ps1")

$BackendRoot = $PSScriptRoot
$RepoRoot = (Resolve-Path (Join-Path $BackendRoot "..")).Path
Set-Location $BackendRoot

Import-RepoDotEnv (Join-Path $RepoRoot ".env")

function Get-FoundationChapter {
    if ($env:INCIDENT_COPILOT_CHAPTER -match '^\d+$') {
        return [int]$env:INCIDENT_COPILOT_CHAPTER
    }
    if ($env:FOUNDATION_LAB_GIT_REF -match 'chapter-(\d+)') {
        return [int]$Matches[1]
    }
    if (Get-Command git -ErrorAction SilentlyContinue) {
        # `git describe` reports the nearest tag (e.g. chapter-1-13-gXXXX on main), so pick the
        # highest chapter-N tag that is an ancestor of HEAD instead.
        $best = 0
        $ErrorActionPreference = "Continue"  # function scope: git errors outside a repo are not fatal
        foreach ($tag in (git -C $RepoRoot tag --list "chapter-*" 2>$null)) {
            if ($tag -notmatch '^chapter-(\d+)$') { continue }
            git -C $RepoRoot merge-base --is-ancestor $tag HEAD 2>$null
            if ($LASTEXITCODE -eq 0 -and [int]$Matches[1] -gt $best) { $best = [int]$Matches[1] }
        }
        if ($best -gt 0) { return $best }
    }
    return 5
}

$chapter = Get-FoundationChapter
$env:INCIDENT_COPILOT_CHAPTER = "$chapter"
if (-not $env:FOUNDATION_LAB_GIT_REF) {
    $env:FOUNDATION_LAB_GIT_REF = "chapter-$chapter"
}

$depsWanted = $false
if ($env:FDE_START_DEPS -eq "1" -or $chapter -ge 2) { $depsWanted = $true }
if ($env:FDE_SKIP_DEPS -eq "1") { $depsWanted = $false }

if (-not $depsWanted) {
    Write-Host "[start-backend] Chapter $chapter - FastAPI only (no Docker Compose)."
}
if ($depsWanted) {
    Write-Host "[start-backend] Chapter $chapter - Postgres (pgvector) + Redis via backend\docker-compose.yaml (set FDE_SKIP_DEPS=1 to skip)..."
    . (Join-Path $BackendRoot "scripts\start-deps.ps1")
    if (-not $env:POSTGRES_DSN) { $env:POSTGRES_DSN = "postgresql://copilot:copilot@127.0.0.1:5433/copilot" }
    if (-not $env:REDIS_URL) { $env:REDIS_URL = "redis://127.0.0.1:6380/0" }
    Write-Host "[start-backend] POSTGRES_DSN configured; REDIS_URL=$($env:REDIS_URL)"
}

$py = $env:PYTHON
if (-not $py) {
    foreach ($candidate in @("py -3.12", "python3.12", "python")) {
        $exe = $candidate.Split(" ")[0]
        if (Get-Command $exe -ErrorAction SilentlyContinue) {
            if ($candidate -eq "py -3.12") { $py = "py -3.12" } else { $py = $candidate }
            break
        }
    }
}
if (-not $py) { throw "Python not found. Install Python 3.10+ or set `$env:PYTHON." }

$venvPython = Join-Path $BackendRoot ".venv\Scripts\python.exe"
if (-not (Test-Path $venvPython)) {
    Write-Host "[start-backend] Creating .venv with $py..."
    if ($py -eq "py -3.12") {
        & py -3.12 -m venv .venv
    } else {
        & $py -m venv .venv
    }
}

Activate-BackendVenv -BackendRoot $BackendRoot

$needInstall = ($env:FDE_INSTALL_DEPS -eq "1") -or -not (Test-Path (Join-Path $BackendRoot ".venv\Scripts\uvicorn.exe"))
if ($needInstall) {
    Write-Host "[start-backend] Installing dependencies..."
    & (Join-Path $BackendRoot "scripts\install-editable.ps1")
} else {
    Write-Host "[start-backend] Using existing .venv (set FDE_INSTALL_DEPS=1 to reinstall)."
}

$env:PYTHONPATH = "src"
if (-not $env:UVICORN_RELOAD) { $env:UVICORN_RELOAD = "1" }
$apiPort = if ($env:UVICORN_PORT) { [int]$env:UVICORN_PORT } else { 8100 }
$killPort = $env:FDE_KILL_PORT -ne "0"
Stop-ListenerOnPort -Port $apiPort -IfEnabled:$killPort

Write-Host "[start-backend] chapter=$chapter PYTHONPATH=src - http://127.0.0.1:${apiPort}"
python -m serve