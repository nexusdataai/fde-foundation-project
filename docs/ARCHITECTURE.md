# Red Alpha architecture

**Red Alpha** is a trip-disruption prototype: a traveler enters a U.S. origin, destination, and date, and the app returns a grounded assessment (risk level, source facts, and follow-up chat on the same trip).

The layout follows the usual Python agent stack layers: **Entry → Agent core → Data & runtime → Quality → Ship → Deploy**.

Visual diagram: [red-alpha-architecture.png](./red-alpha-architecture.png) (export of [red-alpha-architecture.drawio](./red-alpha-architecture.drawio); edit in [diagrams.net](https://app.diagrams.net/) or the Draw.io VS Code extension).

Implementation lives under `backend/src/incident_copilot/` (historical Python package name). The product surface is the Red Alpha UI and the trip APIs below.

---

## Layer map

| Layer | Components | Role |
|--------|------------|------|
| **Entry** | React + Vite (`frontend/`), FastAPI (`app.py`), Pydantic models | Trip form, trip rail, assessment thread, evidence rail. `POST /v1/tickets` creates a trip; `POST /v1/chat` returns Server-Sent Events with the full assessment payload. |
| **Agent core** | `agents/assess.py`, travel tools, `business/risk.py`, optional Pydantic AI, `business/narrative.py` | **Gather** public feeds in parallel → **score** in deterministic code → **narrate** with an LLM or a fixed template. |
| **Data** | `store.py`, optional Postgres + pgvector, optional Redis, external HTTP APIs | Trips and message threads in memory; disruption playbooks indexed for retrieval; live FAA and weather data fetched per assessment. |
| **Runtime** | Python 3.12, uvicorn, httpx | ASGI on port 8100; outbound calls to feeds and to Anthropic/OpenAI when keys are set. |
| **Quality** | `tests/test_travel.py`, `evals/golden.json`, optional Logfire and guardrails on chat input | Offline tests for metros, risk rules, and template output; keyword golden eval when run via API. |
| **Ship** | `deploy/Dockerfile.backend`, `deploy/Dockerfile.frontend`, `docker-compose.yaml` | Containerized API, static web (nginx), Postgres, Redis. |
| **Deploy** | `deploy/k8s/deployment.yaml` | Example Kubernetes deployment for the API image; same images can run on ECS Fargate or Cloud Run. |

---

## End-to-end flow

```text
Traveler (browser)
    → Red Alpha UI: origin, destination, when
    → POST /v1/tickets  →  TRP-xxxx in store
    → POST /v1/chat (SSE)  “Assess disruptions for this trip”
         → guardrails.scan (optional, when configured)
         → answer_trip(ticket_id, message, model)
              → gather(): FAA, NWS forecast/alerts, METAR, playbooks, resolve_route
              → score_trip(evidence)  →  low | moderate | high | pending
              → narrate: Pydantic AI + Claude/GPT  OR  narrative template
              → set_assessment on trip; append assistant message
    ← UI reloads thread + evidence rail
```

Follow-up questions use the same `POST /v1/chat` on the selected `TRP-xxxx` id.

---

## Agent core (no graph framework)

Red Alpha does **not** use LangGraph or a multi-node workflow library. Orchestration is explicit Python in `answer_trip`:

1. **Gather** (`gather` in `assess.py`) — `ThreadPoolExecutor` runs `faa_airport_events`, per-airport `nws_forecast` / `nws_alerts`, `aviation_weather`, `query_playbooks`, and `resolve_route`. Each tool records a trace entry; one failed feed does not block the others.
2. **Score** (`business/risk.py`) — Rules over FAA event types, NWS alert severity for the travel date, and IFR/LIFR. Worst primary airport wins; a cleaner **alternate on the same end** of the trip may be named (e.g. OAK when SFO is worse, not JFK when only SFO is worse).
3. **Narrate** — If `ANTHROPIC_API_KEY` or `OPENAI_API_KEY` is set, Pydantic AI produces prose from a JSON facts bundle that **includes the fixed risk score** (the model must not change it). Without a key, `render_assessment` in `narrative.py` formats the same JSON; the UI never shows a placeholder “mock LLM” reply.

Model calls use **httpx** in `llm.py` (Anthropic `claude-3-5-haiku-latest`, OpenAI `gpt-4o-mini`), not LiteLLM.

---

## Data

### Trips (cases)

| Field | Meaning |
|--------|---------|
| `id` | `TRP-1001`, … |
| `origin`, `destination`, `when_text`, `travel_date` | Resolved via `data/metros.py` |
| `airports` | Primary and alternate IATA codes per metro |
| `risk`, `summary`, `evidence` | Set after each assessment |
| Thread | User/assistant messages per trip id (same pattern as a support case rail + chat) |

### Playbooks

Markdown under `data/runbooks/` (ground stop, winter storm, convective weather, low ceiling, alternate airport). `knowledge/retrieve.py` chunks and embeds them; with `POSTGRES_DSN` uses **pgvector**, otherwise in-memory cosine search.

### External feeds (no API keys)

| Source | Endpoint / module | Used for |
|--------|-------------------|----------|
| FAA NAS | `nasstatus.faa.gov/api/airport-events` | Ground stops, delays, closures |
| NWS | `api.weather.gov` points, forecast, active alerts | Forecast for travel date (~7 days), alerts |
| Aviation Weather | `aviationweather.gov` METAR JSON | VFR / MVFR / IFR / LIFR |
| Metro table | `data/metros.py` | City aliases → airports; unknown cities error |

Responses are cached in-process for about **90 seconds** (`tools/sources.py`).

There is **no** airline or flight-number inventory in this prototype.

### Optional persistence

| Store | Env | Purpose |
|-------|-----|---------|
| Postgres + pgvector | `POSTGRES_DSN` | Playbook vector index |
| Redis | `REDIS_URL` | Per-trip memory notes (used when narrating with keys) |

Compose sets both; local dev works with neither (in-memory trips and playbook index).

---

## Entry API (Red Alpha paths)

| Method | Path | Behavior |
|--------|------|----------|
| `GET` | `/health` | Liveness; reports model key presence, playbook chunk count |
| `GET` | `/v1/tickets` | Trip list for the rail |
| `POST` | `/v1/tickets` | Body: `{ origin, destination, when }` |
| `GET` | `/v1/tickets/{id}/messages` | Chat thread |
| `POST` | `/v1/chat` | Body: `{ ticket_id, message, model }` → SSE: assessment object, then `[DONE]` |
| `GET` | `/v1/models` | Claude / GPT with `live` flag |

Travel tools are also exposed under `/v1/tools-api/*` for the same implementations in `tools/core.py`.

---

## Quality

- **pytest** — `tests/test_travel.py`: metro resolution, risk scoring, template content, mocked gather path.
- **Golden evals** — `evals/golden.json` + `POST /v1/evals/run` (keyword judge on assessment text).
- **Guardrails** — `observability/guardrails.py` can block obvious prompt injection on chat input when that middleware path is enabled in `app.py`.
- **Logfire** — Optional via `LOGFIRE_TOKEN`; instruments FastAPI and Pydantic AI when configured.

---

## Ship and deploy

```bash
# Local dev
cd backend && pip install -e . && export PYTHONPATH=src
uvicorn incident_copilot.app:app --port 8100

cd frontend && npm install && npm run dev   # :5174, proxies /v1 → :8100

# Full stack
cp .env.example .env
docker compose up --build
```

| Service | Port (host) |
|---------|-------------|
| API | 8100 |
| Web | 5174 |
| Postgres | 5433 |
| Redis | 6380 |

Images: `deploy/Dockerfile.backend`, `deploy/Dockerfile.frontend`. Kubernetes sample: `deploy/k8s/deployment.yaml` (namespace `incident-copilot` in manifest; rename for production).

---

## Comparison to a generic “LangGraph + LiteLLM” diagram

| Generic pattern | Red Alpha |
|-----------------|-----------|
| LangGraph | Linear **assess** pipeline in Python |
| LiteLLM | Direct **httpx** to Anthropic / OpenAI |
| Langfuse | Optional **Pydantic Logfire** + in-memory trace list |
| Human-in-the-loop node | Not in the travel UI; traveler reads assessment and asks follow-ups in chat |

---

## Code index

| Concern | Path |
|---------|------|
| HTTP + SSE | `backend/src/incident_copilot/app.py` |
| Trips | `backend/src/incident_copilot/store.py` |
| Assessment | `backend/src/incident_copilot/agents/assess.py` |
| Feeds | `backend/src/incident_copilot/tools/sources.py` |
| Tools | `backend/src/incident_copilot/tools/core.py` |
| Metros | `backend/src/incident_copilot/data/metros.py` |
| Risk / copy | `backend/src/incident_copilot/business/risk.py`, `business/narrative.py` |
| Playbooks | `backend/src/incident_copilot/knowledge/retrieve.py`, `data/runbooks/` |
| UI | `frontend/src/App.tsx` |