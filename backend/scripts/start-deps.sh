#!/usr/bin/env bash
# Start Postgres (pgvector) + Redis for Chapter 2+ local labs. Idempotent.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
REPO_ROOT="$(cd "${BACKEND_ROOT}/.." && pwd)"
COMPOSE_FILE="${BACKEND_ROOT}/docker-compose.yaml"

POSTGRES_DSN_DEFAULT="postgresql://copilot:copilot@127.0.0.1:5433/copilot"
REDIS_URL_DEFAULT="redis://127.0.0.1:6380/0"

if ! command -v docker >/dev/null 2>&1; then
  echo "[start-deps] docker not found — skip Postgres/Redis (RAG falls back to in-memory)."
  exit 0
fi

if [[ ! -f "$COMPOSE_FILE" ]]; then
  echo "[start-deps] missing ${COMPOSE_FILE}"
  exit 1
fi

# Repo .env may hold POSTGRES_DSN / REDIS_URL for the host-run API.
if [[ ! -f "${REPO_ROOT}/.env" ]]; then
  if [[ -f "${REPO_ROOT}/.env.example" ]]; then
    echo "[start-deps] Creating ${REPO_ROOT}/.env from .env.example (add API keys when needed)."
    cp "${REPO_ROOT}/.env.example" "${REPO_ROOT}/.env"
  else
    touch "${REPO_ROOT}/.env"
  fi
fi

# Docker Compose v2 plugin (`docker compose`) or standalone `docker-compose`.
compose() {
  if docker compose version >/dev/null 2>&1; then
    docker compose "$@"
    return
  fi
  if command -v docker-compose >/dev/null 2>&1; then
    docker-compose "$@"
    return
  fi
  echo "[start-deps] Neither 'docker compose' nor 'docker-compose' is available."
  echo "[start-deps] Install Compose, e.g. Ubuntu: sudo apt install docker-compose-v2"
  echo "[start-deps] Skipping Postgres/Redis — RAG will use in-memory indexing until DSN is set."
  exit 0
}

echo "[start-deps] compose up -d --wait postgres redis (${COMPOSE_FILE})..."
if ! compose -f "$COMPOSE_FILE" up -d --wait --wait-timeout 120 postgres redis; then
  echo "[start-deps] compose --wait failed; polling pg_isready..."
  TRIES=0
  until compose -f "$COMPOSE_FILE" exec -T postgres pg_isready -U copilot >/dev/null 2>&1; do
    TRIES=$((TRIES + 1))
    if [[ $TRIES -ge 90 ]]; then
      echo "[start-deps] Postgres did not become ready in time."
      compose -f "$COMPOSE_FILE" ps postgres 2>&1 || true
      exit 1
    fi
    sleep 1
  done
fi

echo "[start-deps] Postgres ready on host port 5433, Redis on 6380."
export POSTGRES_DSN="${POSTGRES_DSN:-$POSTGRES_DSN_DEFAULT}"
export REDIS_URL="${REDIS_URL:-$REDIS_URL_DEFAULT}"