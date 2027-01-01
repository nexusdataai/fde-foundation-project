# Start Postgres (pgvector) + Redis for Chapter 2+ local labs. Idempotent.
$ErrorActionPreference = "Stop"
. "$PSScriptRoot\_windows.ps1"

$BackendRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$RepoRoot = (Resolve-Path (Join-Path $BackendRoot "..")).Path
$ComposeFile = Join-Path $BackendRoot "docker-compose.yaml"
$PostgresDsnDefault = "postgresql://copilot:copilot@127.0.0.1:5433/copilot"
$RedisUrlDefault = "redis://127.0.0.1:6380/0"

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    Write-Host "[start-deps] docker not found - skip Postgres/Redis (RAG falls back to in-memory)."
    exit 0
}
if (-not (Test-Path $ComposeFile)) {
    throw "Missing $ComposeFile"
}

$envExample = Join-Path $RepoRoot ".env.example"
$envFile = Join-Path $RepoRoot ".env"
if (-not (Test-Path $envFile) -and (Test-Path $envExample)) {
    Write-Host "[start-deps] Creating .env from .env.example"
    Copy-Item $envExample $envFile
}

$compose = Get-DockerComposeCommand
if (-not $compose) {
    Write-Host "[start-deps] docker compose not available - skipping Postgres/Redis."
    exit 0
}

Write-Host "[start-deps] compose up -d --wait postgres redis ($ComposeFile)..."
try {
    $null = Invoke-Compose -ComposeCmd $compose -ComposeFile $ComposeFile -ComposeArgs @("up", "-d", "--wait", "--wait-timeout", "120", "postgres", "redis")
} catch {
    Write-Host "[start-deps] compose --wait failed; polling pg_isready..."
    $tries = 0
    $ready = $false
    while (-not $ready -and $tries -lt 90) {
        $code = Invoke-Compose -ComposeCmd $compose -ComposeFile $ComposeFile -AllowFailure -ComposeArgs @(
            "exec", "-T", "postgres", "pg_isready", "-U", "copilot"
        )
        if ($code -eq 0) { $ready = $true; break }
        Start-Sleep -Seconds 1
        $tries++
    }
    if (-not $ready) {
        $null = Invoke-Compose -ComposeCmd $compose -ComposeFile $ComposeFile -ComposeArgs @("ps", "postgres")
        throw "Postgres did not become ready in time."
    }
}

Write-Host "[start-deps] Postgres ready on host port 5433, Redis on 6380."
if (-not $env:POSTGRES_DSN) { $env:POSTGRES_DSN = $PostgresDsnDefault }
if (-not $env:REDIS_URL) { $env:REDIS_URL = $RedisUrlDefault }