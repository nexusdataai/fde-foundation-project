# Repository layout (unified with Telco Revup)

Both **fde-foundation-project** and **nexus-telco-revup** use the same top-level shape:

```text
<repo>/
  backend/            # FastAPI + backend/docker-compose.yaml (Ch2+ deps only)
  data/               # Lab fixtures (YAML/JSON/MD — see data/README.md)
  deploy/             # Dockerfile.*, deploy.sh, k8s/
  docs/               # Documentation
  events/             # Event schemas
  frontend/           # React / Vite UI (start-frontend.sh / start-frontend.cmd)
  scripts/            # Repo-level helpers
  tests/              # Repo-root pytest
  .env.example
```

## FDE extras

| Path | Notes |
|------|--------|
| `evals/` | Golden eval sets (`evals/golden.json`) |
| `data/runbooks/` | RAG corpus (Markdown) |
| `data/tickets.json` | Incident lab tickets |

## Local data plane (uniform with Telco Revup)

| Service | Image | FDE host port |
|---------|--------|---------------|
| `postgres` | `pgvector/pgvector:pg16` | 5433 |
| `redis` | `redis:7-alpine` | 6380 |

Set `POSTGRES_DSN` and `REDIS_URL` in `.env` (see `.env.example`). Details: `docs/STACK.md`.

## Dev startup

| Chapter | Backend | Frontend |
|---------|---------|----------|
| 1 | `backend/start-backend.sh` — FastAPI only | `frontend/start-frontend.sh` |
| 2+ | Backend script + `backend/docker-compose.yaml` (Postgres pgvector, Redis) | Same frontend script (host Vite) |

```bash
# Chapter 2+ manual deps (optional — start-backend runs this automatically):
cd backend && docker compose up -d --wait postgres redis
```

Backend image copies `data/` into the container (`deploy/Dockerfile.backend`).