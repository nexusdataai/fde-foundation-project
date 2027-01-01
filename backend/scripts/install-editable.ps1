# Install Incident Copilot backend into the active venv (run from backend/ after Activate.ps1).
$ErrorActionPreference = "Stop"
Set-Location (Join-Path $PSScriptRoot "..")
python -m pip install -U pip setuptools wheel
python -m pip install -r requirements.txt
if ($LASTEXITCODE -ne 0) { throw "pip install failed (exit $LASTEXITCODE)" }
python -m pip install -e . --no-deps
Write-Host ""
Write-Host "Installed. Start API:"
Write-Host '  $env:PYTHONPATH = "src"'
Write-Host '  $env:UVICORN_RELOAD = "1"'
Write-Host '  $env:UVICORN_HOST = "127.0.0.1"'
Write-Host "  python -m serve"