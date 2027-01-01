#!/usr/bin/env bash
# One-shot local API: optional deps (Ch2+) → venv → editable install → uvicorn (see serve.py).
# Run from anywhere:  /path/to/fde-foundation-project/backend/start-backend.sh
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${ROOT}/.." && pwd)"
cd "$ROOT"

# Repo .env (POSTGRES_DSN, REDIS_URL, API keys) — does not override vars already exported.
if [[ -f "${REPO_ROOT}/.env" ]]; then
  set -a
  # shellcheck source=/dev/null
  source "${REPO_ROOT}/.env"
  set +a
fi

foundation_chapter_detect() {
  if [[ -n "${INCIDENT_COPILOT_CHAPTER:-}" ]] && [[ "${INCIDENT_COPILOT_CHAPTER}" =~ ^[0-9]+$ ]]; then
    echo "${INCIDENT_COPILOT_CHAPTER}"
    return
  fi
  if [[ -n "${FOUNDATION_LAB_GIT_REF:-}" ]] && [[ "${FOUNDATION_LAB_GIT_REF}" =~ chapter-([0-9]+) ]]; then
    echo "${BASH_REMATCH[1]}"
    return
  fi
  local ref=""
  if command -v git >/dev/null 2>&1; then
    ref="$(git -C "${REPO_ROOT}" describe --tags --always 2>/dev/null || true)"
  fi
  if [[ "$ref" =~ chapter-([0-9]+) ]]; then
    echo "${BASH_REMATCH[1]}"
    return
  fi
  echo "5"
}

LAB_CHAPTER="$(foundation_chapter_detect)"
export FOUNDATION_LAB_GIT_REF="${FOUNDATION_LAB_GIT_REF:-chapter-${LAB_CHAPTER}}"

DEPS_WANTED=0
if [[ "${FDE_START_DEPS:-}" == "1" ]] || [[ "${LAB_CHAPTER}" -ge 2 ]]; then
  DEPS_WANTED=1
fi
if [[ "${FDE_SKIP_DEPS:-}" == "1" ]]; then
  DEPS_WANTED=0
fi

if [[ "$DEPS_WANTED" -eq 0 ]]; then
  echo "[start-backend] Chapter ${LAB_CHAPTER} — FastAPI only (no Docker Compose)."
else
  echo "[start-backend] Chapter ${LAB_CHAPTER} — starting Postgres (pgvector) + Redis via backend/docker-compose.yaml (FDE_SKIP_DEPS=1 to skip)..."
fi

if [[ "$DEPS_WANTED" -eq 1 ]]; then
  # shellcheck source=/dev/null
  source "${ROOT}/scripts/start-deps.sh"
  export POSTGRES_DSN="${POSTGRES_DSN:-postgresql://copilot:copilot@127.0.0.1:5433/copilot}"
  export REDIS_URL="${REDIS_URL:-redis://127.0.0.1:6380/0}"
  echo "[start-backend] POSTGRES_DSN=${POSTGRES_DSN%%@*}@***"
  echo "[start-backend] REDIS_URL=${REDIS_URL}"
fi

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
API_PORT="${UVICORN_PORT:-8100}"

free_api_port_if_busy() {
  if [[ "${FDE_KILL_PORT:-1}" != "1" ]]; then
    return 0
  fi
  if ! command -v fuser >/dev/null 2>&1; then
    return 0
  fi
  if ! fuser "${API_PORT}/tcp" >/dev/null 2>&1; then
    return 0
  fi
  echo "[start-backend] Port ${API_PORT} is in use — stopping previous listener (set FDE_KILL_PORT=0 to fail instead)."
  fuser -k "${API_PORT}/tcp" >/dev/null 2>&1 || true
  sleep 1
}

free_api_port_if_busy

echo "[start-backend] chapter=${LAB_CHAPTER} PYTHONPATH=src UVICORN_RELOAD=${UVICORN_RELOAD} — http://0.0.0.0:${API_PORT}"
exec python -m serve