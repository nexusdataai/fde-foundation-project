# Foundation chapters — Git tags

Incident Copilot grows **cumulatively**. Check out the tag that matches your Foundation module. Runtime behavior follows the tag via `git describe` (see `foundation_chapter()` in `version.py`).

| Tag | Module | What is in this snapshot |
|-----|--------|---------------------------|
| `chapter-1` | Basic Agent | Nexus workspace shell, incidents/copilot, dual-model SSE chat, Ch1 prompt editor |
| `chapter-2` | Knowledge Processor | Chapter 1 + **Knowledge/RAG** UI, **Postgres pgvector** indexing, **Pydantic AI RAG agent** (`backend/start-backend.sh` runs `backend/docker-compose.yaml` for Postgres + Redis) |
| `chapter-3` | Tools & MCP | + **Connectors** nav (**connector catalogue** with Reads/Writes + API diagnostics, HTTP, MCP, registry, activity); **HTTP tools-api** vs **MCP**; runbooks stay **Chapter 2 RAG only** (no `query_runbooks` tool) |
| `chapter-4` | Evals, Harnessing | + Guardrails, golden evals, **Pydantic Logfire** |
| `chapter-5` | Deployment | + `deploy/` images/Kubernetes; dev still uses host API + frontend scripts |

## Checkout

```bash
git fetch --tags origin
git checkout chapter-N   # N = 1 … 5
```

## Tagging checklist (maintainers)

After chapter *N* acceptance tests pass on `main`:

```bash
git tag -a chapter-N -m "Chapter N — <short title>"
git push origin chapter-N
```