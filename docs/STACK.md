# Pydantic stack map

| Layer | Lab | Chapter |
|-------|-----|---------|
| RAG | **Postgres pgvector** (document indexing) · in-memory fallback | 2+ |
| Data | **PostgreSQL** (`pgvector/pgvector:pg16`) · **Redis** (`redis:7-alpine`) | 2+ |
| Orchestration | **Pydantic AI** Agent | 2 = prompt; 3+ = API/MCP tools |
| Tooling | HTTP **tools-api** · **MCP** | 3+ |
| Observability | **Pydantic Logfire** | 4+ |

**Dev:** Compose runs **only** under `backend/` (data stores). API and UI run on the host via `start-backend.*` / `start-frontend.*`.

**Telco Revup** uses the same data-plane images; Revup keeps `docker-compose.yaml` at repo root for its layout.

`GET /v1/knowledge/index` lists indexed runbook files, chunk counts, avg/max char len, and active `rag_settings`.  
`GET/PUT /v1/knowledge/settings` and `POST /v1/knowledge/settings/preset/{fine|balanced|coarse|paragraph}` control chunk size (see `knowledge/chunking.py`).  
`GET /v1/knowledge/retrieve-preview` returns top-k chunk hits with scores (tutorial, no LLM).  
`POST /v1/knowledge/reindex` re-runs ingest after settings change.