# Shared helpers for FDE backend Windows scripts (dot-source from start-backend.ps1 / start-deps.ps1).
$ErrorActionPreference = "Stop"

# Docker Desktop may be missing from PATH (terminal opened before install, per-user install).
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    foreach ($dir in @("$env:LOCALAPPDATA\Programs\DockerDesktop\resources\bin", "$env:ProgramFiles\Docker\Docker\resources\bin")) {
        if (Test-Path (Join-Path $dir "docker.exe")) { $env:PATH += ";$dir"; break }
    }
}

function Import-RepoDotEnv {
    param([string]$EnvPath)
    if (-not (Test-Path $EnvPath)) { return }
    Get-Content -LiteralPath $EnvPath | ForEach-Object {
        $line = $_.Trim()
        if (-not $line -or $line.StartsWith("#")) { return }
        $eq = $line.IndexOf("=")
        if ($eq -lt 1) { return }
        $name = $line.Substring(0, $eq).Trim()
        $value = $line.Substring($eq + 1).Trim().Trim('"').Trim("'")
        if ($name) {
            Set-Item -Path "Env:$name" -Value $value
        }
    }
}

function Get-DockerComposeCommand {
    $docker = Get-Command docker -ErrorAction SilentlyContinue
    if (-not $docker) { return $null }
    docker compose version *> $null
    if ($LASTEXITCODE -eq 0) { return @("docker", "compose") }
    $legacy = Get-Command docker-compose -ErrorAction SilentlyContinue
    if ($legacy) { return @("docker-compose") }
    return $null
}

function Invoke-Compose {
    param(
        [string[]]$ComposeCmd,
        [string]$ComposeFile,
        [string[]]$ComposeArgs,
        [switch]$AllowFailure
    )
    $argList = @("-f", $ComposeFile) + $ComposeArgs
    if ($ComposeCmd.Count -eq 1) {
        & $ComposeCmd[0] @argList | Out-Host
    } else {
        & $ComposeCmd[0] $ComposeCmd[1] @argList | Out-Host
    }
    if (-not $AllowFailure -and $LASTEXITCODE -ne 0) {
        throw "docker compose failed (exit $LASTEXITCODE)"
    }
    return $LASTEXITCODE
}

function Stop-ListenerOnPort {
    param([int]$Port, [switch]$IfEnabled)
    if (-not $IfEnabled) { return }
    $owners = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue |
        Select-Object -ExpandProperty OwningProcess -Unique
    foreach ($id in $owners) {
        $proc = Get-Process -Id $id -ErrorAction SilentlyContinue
        if (-not $proc) { continue }
        # Only stop a previous Python API. Killing e.g. Docker Desktop's port proxy would take Docker down.
        if ($proc.ProcessName -notlike "python*") {
            throw "Port $Port is in use by $($proc.ProcessName) (PID $id). Stop it, or set UVICORN_PORT to another port."
        }
        Write-Host "[start-backend] Stopping previous API (PID $id) on port $Port (set FDE_KILL_PORT=0 to skip)."
        Stop-Process -Id $id -Force -ErrorAction SilentlyContinue
    }
}

function Activate-BackendVenv {
    param([string]$BackendRoot)
    $activate = Join-Path $BackendRoot ".venv\Scripts\Activate.ps1"
    if (Test-Path $activate) {
        . $activate
        return
    }
    throw "Missing venv at $activate - re-run start-backend.ps1 to create .venv"
}