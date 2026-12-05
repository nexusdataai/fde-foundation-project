# Foundation chapters — Git tags

Incident Copilot grows **cumulatively**. Check out the tag that matches your Foundation module.

| Tag | Module | What is in this snapshot |
|-----|--------|---------------------------|
| `chapter-1` | Basic Agent | React/Vite UI, FastAPI SSE chat, dual models (Claude/GPT), in-memory tickets |
| `chapter-2` | Knowledge Processor | + RAG runbooks, Redis memory, Postgres/Qdrant optional |
| `chapter-3` | Tools & MCP | + Pydantic AI agent and MCP-shaped tools |
| `chapter-4` | Evals, Harnessing | + Guardrails, golden evals, **Pydantic Logfire** |
| `chapter-5` | Deployment | + Hardened Docker Compose and Kubernetes manifests |

## Checkout

```bash
git fetch --tags origin
git checkout chapter-N   # N = 1 … 5
```

Guides: [nexus-training `courses/Foundation/chapters/`](https://github.com/nexusdataai/nexus-training/tree/main/courses/Foundation/chapters).

## Tagging checklist (maintainers)

After chapter *N* acceptance tests pass on `main`:

```bash
git tag -a chapter-N -m "Chapter N — <short title>"
git push origin chapter-N
```

Do not move tags; hotfix with a new commit on `main` and optional `chapter-N.1` if required.