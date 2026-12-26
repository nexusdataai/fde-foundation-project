#!/usr/bin/env bash
# One-shot Vite dev server for Incident Copilot UI.
# Run: /opt/mycode/nexus/fde-foundation-project/frontend/start-frontend.sh
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

if ! command -v npm >/dev/null 2>&1; then
  echo "ERROR: npm is not on PATH. Install Node.js 18+ and retry." >&2
  exit 1
fi

need_install() {
  [[ "${FDE_INSTALL_DEPS:-}" == "1" ]] && return 0
  [[ ! -x "${ROOT}/node_modules/.bin/vite" ]] && return 0
  return 1
}

if need_install; then
  echo "[start-frontend] Installing npm dependencies (FDE_INSTALL_DEPS=0 to skip when node_modules exists)..."
  if [[ -f package-lock.json ]]; then
    npm ci --no-audit --no-fund
  else
    npm install --no-audit --no-fund
  fi
else
  echo "[start-frontend] Using existing node_modules (export FDE_INSTALL_DEPS=1 to reinstall)."
fi

export VITE_API_BASE="${VITE_API_BASE:-http://127.0.0.1:8100}"
HOST="${VITE_DEV_HOST:-0.0.0.0}"
PORT="${VITE_DEV_PORT:-5174}"

echo "[start-frontend] VITE_API_BASE=${VITE_API_BASE} — http://${HOST}:${PORT}"
exec npm run dev -- --host "${HOST}" --port "${PORT}"