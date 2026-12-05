# Pydantic stack map

Vertical flow (see nexus-training `foundation-stack-architecture` media):

**User → Frontend → Orchestration → Knowledge / Models / Tools → Data → Observability → Deployment**

| Layer | Packages (by tag) | Libraries |
|-------|-------------------|-----------|
| API | `incident_copilot.app` | FastAPI, Pydantic v2 |
| Config | `incident_copilot.config` | pydantic-settings |
| Models | `incident_copilot.llm` → `models/` | Pydantic AI (`chapter-1`+) |
| Knowledge | `incident_copilot.knowledge` | `chapter-2`+ |
| Data | `store`, `incident_copilot.data` | Postgres, Redis, Qdrant `chapter-2`+ |
| Orchestration | `incident_copilot.agents` | Pydantic AI Agent `chapter-3`+ |
| Tools | `incident_copilot.tools` | `chapter-3`+ |
| Observability | `traces`, `guardrails`, `evals`, `observability/logfire_setup` | **Logfire** `chapter-4`+ |
| Frontend | `frontend/` | React, Vite |
| Deploy | `deploy/`, `docker-compose.yaml` | `chapter-5` |

## Environment

| Variable | Chapter | Purpose |
|----------|---------|---------|
| `ANTHROPIC_API_KEY` | 1+ | Live Claude |
| `OPENAI_API_KEY` | 1+ | Live GPT |
| `POSTGRES_DSN` | 2+ | Ticket persistence |
| `REDIS_URL` | 2+ | Session memory |
| `QDRANT_URL` | 2+ | Vector store |
| `LOGFIRE_TOKEN` | 4+ | Pydantic Logfire |

See `.env.example` on each tag.