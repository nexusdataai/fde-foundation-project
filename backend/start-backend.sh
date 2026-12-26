#!/usr/bin/env bash
# One-shot local API: venv → editable install → uvicorn (see serve.py).
# Run from anywhere:  /path/to/fde-foundation-project/backend/start-backend.sh
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

PY="${PYTHON:-python3.12}"
if ! command -v "$PY" >/dev/null 2>&1; then
  PY=python3
fi

if [[ ! -x "${ROOT}/.venv/bin/python" ]]; then
  echo "[start-backend] Creating .venv with ${PY}..."
  "$PY" -m venv .venv
fi

# shellcheck source=/dev/null
source "${ROOT}/.venv/bin/activate"

need_install() {
  [[ "${FDE_INSTALL_DEPS:-}" == "1" ]] && return 0
  [[ ! -x "${ROOT}/.venv/bin/uvicorn" ]] && return 0
  return 1
}

if need_install; then
  echo "[start-backend] Installing dependencies (set FDE_INSTALL_DEPS=0 to skip when already installed)..."
  bash "${ROOT}/scripts/install-editable.sh"
else
  echo "[start-backend] Using existing .venv (export FDE_INSTALL_DEPS=1 to reinstall)."
fi

export PYTHONPATH=src
export UVICORN_RELOAD="${UVICORN_RELOAD:-1}"

echo "[start-backend] PYTHONPATH=src UVICORN_RELOAD=${UVICORN_RELOAD} — http://0.0.0.0:8100"
exec python -m serve