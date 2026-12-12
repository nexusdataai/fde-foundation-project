# Red Alpha

U.S. trip disruption prototype: enter a route and date (for example New York → San Francisco, tomorrow) and get an assessment built from FAA airport status, National Weather Service forecast and alerts, and aviation weather, plus deterministic risk scoring.

Architecture: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/red-alpha-architecture.drawio](docs/red-alpha-architecture.drawio).

The Python package is named `incident_copilot` for historical reasons; each **trip** is a case with an id, chat thread, and tool trace.

## Quick start (no API keys)

```bash
cd backend
python3.12 -m venv .venv && source .venv/bin/activate
pip install -e .
export PYTHONPATH=src
uvicorn incident_copilot.app:app --port 8100

cd ../frontend && npm install && npm run dev
```

Open http://localhost:5174. Without `ANTHROPIC_API_KEY` or `OPENAI_API_KEY`, assessments use the grounded template (not a fake LLM).

## Full stack

```bash
cp .env.example .env
docker compose up --build
```

Ports: API **8100**, UI **5174**, Postgres **5433**, Redis **6380**.