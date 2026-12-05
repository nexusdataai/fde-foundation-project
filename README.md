# Nexus Incident Copilot

Teaching app for **Agentic AI Foundation** ([nexus-training](https://github.com/nexusdataai/nexus-training) course content). One product grows across five chapters: chat UI → RAG → LangGraph-style tools → evals/guardrails → containers.

Inspired by the AgentCore IT incident sample; portable stack (FastAPI + Vite React + Postgres/Redis/Qdrant optional). Layout follows Nexus-SRE (`backend/` + `frontend/` + `deploy/`).

Nexus Lab workspaces mount this repo at **`/workspace/fde-foundation-project`**.

## Quick start (no keys)

```bash
cd backend
python3.12 -m venv .venv && source .venv/bin/activate
pip install -e .
PYTHONPATH=src uvicorn incident_copilot.app:app --reload --port 8100

# other terminal
cd ../frontend && npm install && npm run dev
```

Open http://localhost:5174. Models run in **mock** mode until you set `ANTHROPIC_API_KEY` / `OPENAI_API_KEY`.

## Full stack

```bash
cp .env.example .env
docker compose up --build
```

## Lab guides (nexus-training)

Step-by-step chapter guides live only in **[nexus-training](https://github.com/nexusdataai/nexus-training)** under `courses/Foundation/chapters/` (served on the Foundation portal and via the content API). This repo is **application source** — backend, frontend, data, and deploy — not curriculum markdown.

| Chapter | Guide |
|---------|--------|
| 1 | [chapter1.md](https://github.com/nexusdataai/nexus-training/blob/main/courses/Foundation/chapters/chapter1.md) |
| 2 | [chapter2.md](https://github.com/nexusdataai/nexus-training/blob/main/courses/Foundation/chapters/chapter2.md) |
| 3 | [chapter3.md](https://github.com/nexusdataai/nexus-training/blob/main/courses/Foundation/chapters/chapter3.md) |
| 4 | [chapter4.md](https://github.com/nexusdataai/nexus-training/blob/main/courses/Foundation/chapters/chapter4.md) |
| 5 | [chapter5.md](https://github.com/nexusdataai/nexus-training/blob/main/courses/Foundation/chapters/chapter5.md) |
