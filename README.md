# Nexus Incident Copilot

Teaching app for **Agentic AI Foundation** ([nexus-training](https://github.com/nexusdataai/nexus-training)). Cumulative chapters are frozen as Git tags `chapter-1` … `chapter-5` on this repo.

Stack: FastAPI + React/Vite, Pydantic AI orchestration (Ch3+), Pydantic Logfire (Ch4+), optional Postgres/Redis/Qdrant.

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

```bash
cd backend
python3.12 -m venv .venv && source .venv/bin/activate
pip install -e .
export PYTHONPATH=src
uvicorn app:app --reload --port 8100   # laptop only; omit --reload in Nexus lab pods; cd backend && export PYTHONPATH=src

cd ../frontend && npm install && npm run dev
```

In a **browser lab** pod, run without `--reload` (or `incident-copilot-serve` after `pip install -e .`). With reload enabled, uvicorn can fail with `PermissionError` on signal handling.

## Full stack (Chapter 5)

```bash
cp .env.example .env
docker compose up --build
```

Demo steps: [docs/DEMO.md](docs/DEMO.md). Stack map: [docs/STACK.md](docs/STACK.md).

## Lab guides

Step-by-step guides live in **nexus-training** `courses/Foundation/chapters/` only.