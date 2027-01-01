# Nexus Incident Copilot

Teaching app for **Agentic AI Foundation** ([nexus-training](https://github.com/nexusdataai/nexus-training)). Cumulative chapters are frozen as Git tags `chapter-1` … `chapter-5` on this repo.

Stack: FastAPI + React/Vite, Pydantic AI orchestration (Ch3+), Pydantic Logfire (Ch4+), optional Postgres/Redis/Qdrant.

Repo layout (shared with Telco Revup): [docs/REPO_LAYOUT.md](docs/REPO_LAYOUT.md) — `backend/`, `deploy/`, `docs/`, `events/`, `frontend/`, `scripts/`, `tests/`.

Nexus Lab workspaces mount this repo at **`/workspace/fde-foundation-project`**. See [docs/CHAPTERS.md](docs/CHAPTERS.md) for checkout commands.

## Chapter matrix

| Tag | Focus |
|-----|--------|
| `chapter-1` | Dual-model SSE chat, UI |
| `chapter-2` | RAG + data layer |
| `chapter-3` | Pydantic AI agent + MCP tools |
| `chapter-4` | Guardrails, evals, Logfire + trace rail |
| `chapter-5` | Full Compose/K8s demo (same code as `main`) |

```bash
git fetch --tags origin && git checkout chapter-1   # match your module
```

## Quick start (no keys)

**Chapter 1** (no database):

```bash
git checkout chapter-1
./backend/start-backend.sh    # API on :8100 (Windows: `backend\start-backend.cmd`)
./frontend/start-frontend.sh  # Vite on :5174 (Windows: `frontend\start-frontend.cmd`)
```

**Chapter 1** — backend only (`./backend/start-backend.sh`); no Docker Compose.

**Chapter 2+** — same backend script also starts **Postgres (pgvector) + Redis** via `backend/docker-compose.yaml`, then runs FastAPI on the host. Skip deps with `FDE_SKIP_DEPS=1`. Force deps on Chapter 1 with `FDE_START_DEPS=1`.

**Frontend** — always `./frontend/start-frontend.sh` (or `frontend\start-frontend.cmd`) on the host; not started by Compose in dev.

Manual equivalent:

```bash
cd backend
python3.12 -m venv .venv && source .venv/bin/activate
python -m pip install -U pip && python -m pip install -e .
export PYTHONPATH=src
python -m uvicorn app:app --reload --host 127.0.0.1 --port 8100

cd ../frontend && npm install && npm run dev
```

**Windows:** create the venv **inside `backend/`** (not the repo root), then install:

```bat
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\activate.bat
scripts\install-editable.cmd
set PYTHONPATH=src
set UVICORN_RELOAD=1
python -m serve
```

From the **repo root** you may run `scripts\install-editable.cmd` (wrapper) only if the **same** activated venv is the one under `backend\.venv`. If `uvicorn` is not recognized, use `python -m serve` — do not `pip install uvicorn` without `requirements.txt`.

In a **browser lab** pod, run without `--reload` (or `python -m serve` after install). With reload enabled on some hosts, uvicorn can fail with `PermissionError` on signal handling.

## Full lab (Chapter 5)

```bash
cp .env.example .env
./backend/start-backend.sh    # Compose deps + API :8100
./frontend/start-frontend.sh  # Vite :5174
```

Optional Kubernetes: `./deploy/deploy.sh` (build, load images, apply). See [deploy/README.md](deploy/README.md).

Demo steps: [docs/DEMO.md](docs/DEMO.md). Stack map: [docs/STACK.md](docs/STACK.md).

## Lab guides

Step-by-step guides live in **nexus-training** `courses/Foundation/chapters/` only.