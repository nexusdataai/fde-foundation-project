# Pydantic stack map

| Layer | Lab | Chapter |
|-------|-----|---------|
| RAG | **Postgres pgvector** (document indexing) · in-memory fallback | 2+ |
| Data | Postgres · Redis | 2+ |
| Orchestration | **Pydantic AI** Agent | 2 = prompt; 3+ = API/MCP tools |
| Tooling | HTTP **tools-api** · **MCP** | 3+ |
| Observability | **Pydantic Logfire** | 4+ |

`GET /v1/knowledge/index` lists indexed runbook files, chunk counts, and hashes. `POST /v1/knowledge/reindex` re-runs ingest.