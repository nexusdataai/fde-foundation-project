# Shared helpers for FDE backend Windows scripts (dot-source from start-backend.ps1 / start-deps.ps1).
$ErrorActionPreference = "Stop"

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
        [string[]]$Args,
        [switch]$AllowFailure
    )
    $argList = @("-f", $ComposeFile) + $Args
    if ($ComposeCmd.Count -eq 1) {
        & $ComposeCmd[0] @argList
    } else {
        & $ComposeCmd[0] $ComposeCmd[1] @argList
    }
    if (-not $AllowFailure -and $LASTEXITCODE -ne 0) {
        throw "docker compose failed (exit $LASTEXITCODE)"
    }
    return $LASTEXITCODE
}

function Stop-ListenerOnPort {
    param(
        [int]$Port,
        [switch]$IfEnabled
    )
    if (-not $IfEnabled) { return }
    try {
        $conns = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
        foreach ($c in $conns) {
            if ($c.OwningProcess) {
                Write-Host "[start-backend] Stopping process $($c.OwningProcess) on port $Port"
                Stop-Process -Id $c.OwningProcess -Force -ErrorAction SilentlyContinue
            }
        }
    } catch {
        Write-Host "[start-backend] Could not free port $Port (run as admin or set FDE_KILL_PORT=0)."
    }
}

function Activate-BackendVenv {
    param([string]$BackendRoot)
    $activate = Join-Path $BackendRoot ".venv\Scripts\Activate.ps1"
    if (Test-Path $activate) {
        . $activate
        return
    }
    throw "Missing venv at $activate — re-run start-backend.ps1 to create .venv"
}