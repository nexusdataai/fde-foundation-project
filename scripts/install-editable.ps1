# From repo root: forwards to backend install script.
$ErrorActionPreference = "Stop"
$repo = Split-Path -Parent $PSScriptRoot
$backendScript = Join-Path $repo "backend\scripts\install-editable.ps1"
if (-not (Test-Path $backendScript)) {
  throw "Missing $backendScript — git checkout chapter-N and run from fde-foundation-project root."
}
Write-Host "Using backend folder: $(Join-Path $repo 'backend')"
Write-Host "Tip: venv should live in backend\.venv (cd backend first)."
& $backendScript