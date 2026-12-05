# Pydantic stack map

**User → Frontend → Orchestration → Knowledge / Models / Tools → Data → Observability → Deployment**

| Layer | Lab (bold in diagram) | Chapter |
|-------|------------------------|---------|
| API | **Pydantic v2** · **pydantic-settings** | 1+ |
| Models | **Pydantic AI** providers (Anthropic, OpenAI, mock) | 2+ |
| RAG | In-memory runbook chunks (**no vector database**) | 2+ |
| Orchestration | **Pydantic AI** Agent | 2 = prompt only; 3+ = tools |
| Tooling | **HTTP tools-api** connector · **MCP** connector | 3+ |
| Data | Postgres · Redis | 2+ |
| Observability | **Pydantic Logfire** | 4+ |

## Environment

| Variable | Purpose |
|----------|---------|
| `ANTHROPIC_API_KEY` / `OPENAI_API_KEY` | Live models via Pydantic AI |
| `TOOLS_API_BASE` | Base URL for Chapter 3 API tool connector (default `http://127.0.0.1:8100`) |
| `LOGFIRE_TOKEN` | Pydantic Logfire (Ch4+) |