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
    # Repeat until free: when several servers share the port, Windows reports only one of them.
    for ($round = 0; $round -lt 20; $round++) {
        $owners = @(Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue |
            Select-Object -ExpandProperty OwningProcess -Unique)
        if (-not $owners) { return }
        foreach ($id in $owners) {
            $proc = Get-Process -Id $id -ErrorAction SilentlyContinue
            # Only stop a previous Python API. Killing e.g. Docker Desktop's port proxy would take Docker down.
            if ($proc -and $proc.ProcessName -notlike "python*") {
                throw "Port $Port is in use by $($proc.ProcessName) (PID $id). Stop it, or set UVICORN_PORT to another port."
            }
        }
        # uvicorn --reload serves from child processes that inherit the socket and outlive the parent
        # (Windows then still reports the dead parent as owner), so stop the whole tree.
        $python = @(Get-CimInstance Win32_Process | Where-Object { $_.Name -like "python*" })
        $targets = @($owners)
        for ($i = 0; $i -lt $targets.Count; $i++) {
            $parent = $targets[$i]
            $targets += @($python | Where-Object { $_.ParentProcessId -eq $parent -and $targets -notcontains $_.ProcessId } |
                ForEach-Object { $_.ProcessId })
        }
        Write-Host "[start-backend] Stopping previous API on port $Port (PIDs $($targets -join ', '); set FDE_KILL_PORT=0 to skip)."
        foreach ($id in $targets) { Stop-Process -Id $id -Force -ErrorAction SilentlyContinue }
        Start-Sleep -Milliseconds 500
    }
    throw "Port $Port is still in use after stopping the previous API."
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