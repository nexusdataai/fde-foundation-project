#!/usr/bin/env bash
# Start Postgres (pgvector) + Redis for Chapter 2+ local labs. Idempotent.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
COMPOSE_FILE="${REPO_ROOT}/docker-compose.yaml"

POSTGRES_DSN_DEFAULT="${POSTGRES_DSN:-postgresql://copilot:copilot@127.0.0.1:5433/copilot}"
REDIS_URL_DEFAULT="${REDIS_URL:-redis://127.0.0.1:6380/0}"

if ! command -v docker >/dev/null 2>&1; then
  echo "[start-deps] docker not found — skip Postgres/Redis (RAG falls back to in-memory)."
  exit 0
fi

if [[ ! -f "$COMPOSE_FILE" ]]; then
  echo "[start-deps] missing ${COMPOSE_FILE}"
  exit 1
fi

echo "[start-deps] docker compose up -d postgres redis (from repo root)..."
docker compose -f "$COMPOSE_FILE" up -d postgres redis

echo "[start-deps] waiting for Postgres (pg_isready)..."
TRIES=0
until docker compose -f "$COMPOSE_FILE" exec -T postgres pg_isready -U copilot -q 2>/dev/null; do
  TRIES=$((TRIES + 1))
  if [[ $TRIES -ge 30 ]]; then
    echo "[start-deps] Postgres did not become ready in time."
    exit 1
  fi
  sleep 1
done

echo "[start-deps] Postgres ready on host port 5433, Redis on 6380."
export POSTGRES_DSN="${POSTGRES_DSN:-$POSTGRES_DSN_DEFAULT}"
export REDIS_URL="${REDIS_URL:-$REDIS_URL_DEFAULT}"