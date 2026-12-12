# Red Alpha

U.S. trip disruption prototype. Enter a route and date — for example **New York → San Francisco, tomorrow** — and get an assessment built from FAA airport status, National Weather Service forecast and alerts, and aviation weather. Risk is scored in code. The model (when a key is set) only writes those facts up.

Each **trip** is a case (`TRP-xxxx`) with a chat thread, tool trace, and evidence snapshot. Python package: `red_alpha`.

![Red Alpha console](docs/red-alpha-ui.png)

## Table of contents

- [How it works](#how-it-works)
- [Requirements](#requirements)
- [Installation](#installation)
  - [Local development](#local-development)
  - [Environment variables](#environment-variables)
  - [Tests](#tests)
- [User guide](#user-guide)
- [Architecture](#architecture)
- [Deployment](#deployment)
  - [Docker Compose](#docker-compose)
  - [Kubernetes](#kubernetes)
- [API](#api)
- [Project layout](#project-layout)
- [Limits](#limits)
- [Further reading](#further-reading)

---

## How it works

1. You submit origin, destination, and when (`today`, `tomorrow`, a weekday, `in 3 days`, or `YYYY-MM-DD`).
2. The UI creates a trip (`POST /v1/tickets`) and asks the API to assess it (`POST /v1/chat`, Server-Sent Events).
3. The server **gathers** public feeds in parallel: FAA NAS events, NWS forecast and alerts, aviation METAR flight category, disruption playbooks, and a bundled city → airport table.
4. A **deterministic scorer** (`business/risk.py`) sets **low**, **moderate**, **high**, or **pending**. The model is not allowed to change this score.
5. **Narration:** if `ANTHROPIC_API_KEY` or `OPENAI_API_KEY` is set, Pydantic AI writes the assessment from those facts. If not, a fixed template still lists every source that returned data and names any gap. There is no fake “mock LLM” in the UI.
6. The center thread and right-hand evidence rail show the same facts. Follow-up questions stay on that trip and run the same pipeline again.

**Risk rules (summary)**

| Level | Typical drivers |
|--------|-----------------|
| High | Airport closure, ground stop, or an NWS **warning** that covers the travel date |
| Moderate | Ground delay, arrival/departure delay, IFR/LIFR, or an NWS watch/advisory |
| Low | No matching FAA event, VFR or MVFR, no relevant alert |
| Pending | Not assessed yet, or FAA, alerts, and aviation weather all failed |

A cleaner **alternate on the same end** of the trip may be named (Oakland if SFO is worse). JFK is not offered as an alternate for an SFO problem.

There is **no** airline or flight-number inventory. The check is the city pair and date.

---

## Requirements

| Piece | Version / notes |
|--------|------------------|
| Python | 3.12+ |
| Node.js | 18+ (22 used in the frontend image) |
| Optional | Docker and Docker Compose for the full stack |
| Optional API keys | Anthropic and/or OpenAI for LLM narration (feeds need no keys) |

---

## Installation

### Local development

From the repository root:

```bash
cd backend
python3.12 -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -e ".[dev]"
export PYTHONPATH=src
uvicorn red_alpha.app:app --port 8100
```

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open **http://localhost:5174**. Vite proxies `/v1` and `/health` to the API on port **8100**.

After `pip install -e .` you can also run `red-alpha-serve` instead of uvicorn.

**Note:** omit `--reload` in restricted pods; uvicorn can fail with `PermissionError` on signal handling.

### Environment variables

Copy [`.env.example`](.env.example) to `.env` in the repo root (Compose reads it; local uvicorn uses the same names if you `export` them or keep a `.env` next to the process).

| Variable | Purpose |
|----------|---------|
| `ANTHROPIC_API_KEY` | Live Claude narration (`claude-3-5-haiku-latest`) |
| `OPENAI_API_KEY` | Live GPT narration (`gpt-4o-mini`) |
| `POSTGRES_DSN` | Optional pgvector store for playbooks (Compose sets this) |
| `REDIS_URL` | Optional session memory (Compose sets this) |
| `TOOLS_API_BASE` | HTTP tools connector (default `http://127.0.0.1:8100`) |
| `LOGFIRE_TOKEN` | Optional Pydantic Logfire |
| `CORS_ORIGINS` | Default `http://localhost:5174` |
| `RUNBOOKS_DIR` | Override playbook directory (images set `/app/data/runbooks`) |

Local development works **without** Postgres, Redis, or LLM keys. Playbooks fall back to an in-memory index; trips stay in process memory until the API restarts.

### Tests

```bash
cd backend
source .venv/bin/activate
export PYTHONPATH=src
python -m pytest ../tests/test_travel.py -q
```

---

## User guide

Full walkthrough with the screenshot: **[docs/USER_GUIDE.md](docs/USER_GUIDE.md)**.

1. Fill **Origin**, **Destination**, and **When**.
2. Click **Check trip**.
3. Read the **risk banner**, the assessment in the center, and **Evidence** on the right (FAA, forecast, alerts, flight category, playbooks).
4. Ask a follow-up in the composer (“What if I use Newark instead?”). It stays on the same trip.

Cities must be in the bundled U.S. metro table (New York, San Francisco, Chicago, Denver, Los Angeles, Boston, and similar). Unknown cities (for example Paris) return an error. NWS forecasts cover about **seven days**; beyond that, the forecast is marked unavailable and scoring uses current airport status.

The left rail includes two sample trips. Click one and use **Assess trip** if it is still pending.

---

## Architecture

Full layer map, API table, and code index: **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**. Editable diagram: [docs/red-alpha-architecture.drawio](docs/red-alpha-architecture.drawio) · PNG: [docs/red-alpha-architecture.png](docs/red-alpha-architecture.png).

```text
Browser (React + Vite)
    → FastAPI  POST /v1/tickets, POST /v1/chat (SSE)
         → assess.answer_trip
              → gather (FAA, NWS, METAR, playbooks, resolve_route)
              → score_trip
              → Pydantic AI  or  template narrator
    ← trip thread + evidence
```

| Layer | What Red Alpha uses |
|--------|---------------------|
| Entry | React UI, FastAPI, Pydantic |
| Agent core | Python gather → score → narrate (not LangGraph) |
| Models | Direct **httpx** to Anthropic / OpenAI (not LiteLLM) |
| Data | In-memory trips; optional Postgres pgvector + Redis; FAA / NWS / Aviation Weather |
| Quality | pytest, golden evals, optional guardrails and Logfire |
| Ship | Dockerfiles + Compose |
| Deploy | Sample Kubernetes manifest |

Implementation: `backend/src/red_alpha/`. UI: `frontend/src/App.tsx`.

---

## Deployment

### Docker Compose

Builds the API image (`deploy/Dockerfile.backend`) and the nginx UI (`deploy/Dockerfile.frontend`, proxies `/v1` and `/health` to the API). Also starts Postgres (pgvector) and Redis.

```bash
cp .env.example .env
# Optional: add ANTHROPIC_API_KEY / OPENAI_API_KEY in .env
docker compose up --build
```

| Service | Host port |
|---------|-----------|
| Web UI | **5174** → container 80 |
| API | **8100** |
| Postgres | **5433** |
| Redis | **6380** |

Open http://localhost:5174.

### Kubernetes

Sample manifest: [deploy/k8s/deployment.yaml](deploy/k8s/deployment.yaml) (namespace `red-alpha`, image `red-alpha-api:latest`).

```bash
docker build -f deploy/Dockerfile.backend -t red-alpha-api:latest .
kubectl apply -f deploy/k8s/deployment.yaml
```

Load the image into your cluster (kind, k3s, or a registry) before the Deployment can run. The same images can be pushed to **ECS Fargate** or **Cloud Run**; those targets are not wired in this repo.

---

## API

| Method | Path | Purpose |
|--------|------|---------|
| `GET` | `/health` | Liveness |
| `GET` | `/v1/tickets` | Trip list |
| `POST` | `/v1/tickets` | `{ origin, destination, when }` |
| `GET` | `/v1/tickets/{id}/messages` | Chat thread |
| `POST` | `/v1/chat` | `{ ticket_id, message, model }` → SSE |
| `GET` | `/v1/models` | Claude / GPT, `live` if a key is set |

Travel tools are also on `/v1/tools-api/*`.

---

## Project layout

```text
fde-foundation-project/
├── backend/src/red_alpha/   # FastAPI app, assess pipeline, tools, risk
├── frontend/                # Vite + React console
├── data/runbooks/           # Disruption playbooks
├── docs/                    # Architecture, user guide, diagrams
├── tests/test_travel.py
├── evals/golden.json
├── deploy/                  # Dockerfiles, nginx, k8s
└── docker-compose.yaml
```

---

## Limits

- U.S. air metros in `data/metros.py` only; no driving or rail  
- No flight numbers or seats  
- Trips are in-memory unless you add your own store  
- FAA and weather snapshots can be empty on a quiet day; that is a real empty feed, not a crash  

---

## Further reading

| Doc | Contents |
|-----|----------|
| [docs/USER_GUIDE.md](docs/USER_GUIDE.md) | Console walkthrough and screenshot |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Layers, data sources, code index |
| [docs/red-alpha-architecture.drawio](docs/red-alpha-architecture.drawio) | Stack diagram (draw.io) |
