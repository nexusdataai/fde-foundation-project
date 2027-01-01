# Vite dev server for Incident Copilot UI.
# Run: .\frontend\start-frontend.ps1   or   frontend\start-frontend.cmd
$ErrorActionPreference = "Stop"

$FrontendRoot = $PSScriptRoot
Set-Location $FrontendRoot

if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
    throw "npm is not on PATH. Install Node.js 18+ and retry."
}

$needInstall = ($env:FDE_INSTALL_DEPS -eq "1") -or -not (Test-Path (Join-Path $FrontendRoot "node_modules\.bin\vite.cmd"))
if ($needInstall) {
    Write-Host "[start-frontend] Installing npm dependencies..."
    if (Test-Path "package-lock.json") {
        npm ci --no-audit --no-fund
    } else {
        npm install --no-audit --no-fund
    }
} else {
    Write-Host "[start-frontend] Using existing node_modules (set FDE_INSTALL_DEPS=1 to reinstall)."
}

if (-not $env:VITE_API_BASE) { $env:VITE_API_BASE = "http://127.0.0.1:8100" }
$hostName = if ($env:VITE_DEV_HOST) { $env:VITE_DEV_HOST } else { "0.0.0.0" }
$port = if ($env:VITE_DEV_PORT) { $env:VITE_DEV_PORT } else { "5174" }

Write-Host "[start-frontend] VITE_API_BASE=$($env:VITE_API_BASE) - open http://localhost:${port}"
npm run dev -- --host $hostName --port $port