"""Foundation Incident Copilot — cumulative chapters via git tags (chapter_gate)."""

from __future__ import annotations

import json
import os
from typing import Any, Literal

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

import campaigns
import llm, store
import operations_summary
import workspace_search
from agents import prompts
from agents.incident import run_rag_agent, run_tool_agent
from chapter_gate import at_least, chapter
from config import settings
from data.memory import recall, remember
from data import pgvector as pgvector_store
from knowledge import (
    compare_custom_variants,
    compare_presets_for_query,
    context_builder,
    indexing_status,
    ingest,
    knowledge_query_lab,
    list_chunks_for_source,
    pgvector_search_lab,
    pgvector_store_lab,
    preview_retrieval,
    read_runbook_document,
)
from knowledge.retrieve import assembled_context
from knowledge.retrieve import chunk_count
import rag_settings
from business import rules as business_rules
from observability import evals, guardrails, traces
from observability.logfire_setup import setup_logfire
import llm_settings, prompt_settings
from store import Message
from tools.api_router import router as tools_api_router
from tools.adapters import adapter_diagnostics, adapter_health, adapter_test
from tools.connector_catalog import catalog_detail, catalog_list, registry_connectors
from tools.connectivity_config import connector_by_id, load_connectors, save_connectors
from tools.core import catalog, catalog_enriched
from tools.mcp_server import get_mcp_server
from version import git_ref

app = FastAPI(title="Nexus Incident Copilot", version="0.1.0")
origins = [o.strip() for o in settings.cors_origins.split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins or ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

_tools_api_mounted = False
_rag_index_on_startup = False


class ChatIn(BaseModel):
    ticket_id: str
    message: str
    model: str = "claude"
    compare: bool = False
    use_agent: bool = True
    tool_connection: Literal["api", "mcp"] = "api"


class ModelCompareIn(BaseModel):
    ticket_id: str
    message: str


def _dual_model_answers(ticket_id: str, text: str) -> tuple[dict[str, Any], dict[str, Any]]:
    """Run the same incident prompt through Claude and GPT (mock or live)."""

    def complete(model: str) -> dict[str, Any]:
        ticket = store.get_ticket(ticket_id) or {"id": ticket_id}
        ch = chapter()
        if ch >= 2:
            prompt, citations = context_builder(ticket, text, recall(ticket_id))
            sys_msg = "You are Nexus Incident Copilot."
        else:
            prompt = prompts.ch1_user_prompt(ticket, text)
            citations = []
            sys_msg = prompts.ch1_system_prompt()
        ans = llm.complete(model, prompt, sys_msg)
        return {"answer": ans, "citations": citations, "tools": []}

    return complete("claude"), complete("gpt")


class CampaignIn(BaseModel):
    template: str
    title: str = ""
    summary: str = ""
    severity: str | None = None
    scope_ids: list[str] = []
    cluster_ids: list[str] = []
    dry_run: bool = False
    create_approvals: bool = True


class ApprovalDecisionIn(BaseModel):
    reason: str = ""


@app.on_event("startup")
def _startup() -> None:
    global _tools_api_mounted, _rag_index_on_startup
    if settings.startup_ingest:
        n = ingest()
        _rag_index_on_startup = True
        print(f"[startup] RAG ingest complete — {n} chunks indexed", flush=True)
    else:
        print(
            "[startup] RAG ingest skipped (INCIDENT_COPILOT_STARTUP_INGEST=0) — "
            "runbooks stay empty until reindex",
            flush=True,
        )
    if at_least(3) and not _tools_api_mounted:
        app.include_router(tools_api_router)
        _tools_api_mounted = True
    if at_least(4):
        setup_logfire(app)
    n_search = workspace_search.rebuild_index(chapter=chapter())
    print(f"[startup] Workspace search index — {n_search} documents", flush=True)


@app.get("/health")
def health() -> dict[str, Any]:
    ch = chapter()
    body: dict[str, Any] = {
        "ok": True,
        "chapter": ch,
        "git_ref": git_ref(),
        "models": llm.list_models(),
        "runbooks": chunk_count(),
        "postgres": store.postgres_ready(),
        "redis": bool(settings.redis_url),
        "rag_store": indexing_status().get("store", "unknown"),
        "pgvector": pgvector_store.ready(),
        "orchestration": "pydantic-ai" if ch >= 2 else "direct-llm",
        "startup_ingest": settings.startup_ingest,
        "rag_index_on_startup": _rag_index_on_startup,
    }
    if ch >= 3:
        body["tool_connectors"] = ["api", "mcp"]
    if ch >= 4:
        body["logfire"] = bool(settings.logfire_token)
    return body


@app.get("/v1/operations/sla-summary")
def operations_sla_summary(window: Literal["1h", "24h"] = "1h") -> dict[str, Any]:
    return operations_summary.sla_summary(window=window)


@app.get("/v1/operations/sla-timeline")
def operations_sla_timeline(points: int = 24) -> dict[str, Any]:
    n = max(8, min(points, 48))
    return operations_summary.sla_timeline(points=n)


@app.get("/v1/operations/resources")
def operations_resources() -> dict[str, Any]:
    return operations_summary.lab_resources()


@app.get("/v1/tickets")
def tickets() -> list[dict[str, Any]]:
    return store.list_tickets()


@app.get("/v1/search")
def workspace_search_query(q: str = "", limit: int = 20) -> dict[str, Any]:
    lim = max(1, min(limit, 40))
    hits = workspace_search.search(q, chapter=chapter(), limit=lim)
    return {"query": q, "hits": hits, **workspace_search.index_status()}


@app.post("/v1/search/reindex")
def workspace_search_reindex() -> dict[str, Any]:
    count = workspace_search.rebuild_index(chapter=chapter())
    return {"ok": True, "count": count, **workspace_search.index_status()}


@app.post("/v1/tickets/reload")
def tickets_reload() -> dict[str, Any]:
    """Reload ticket corpus from data/tickets.json (includes campaign-generated incidents)."""
    count = store.reload_tickets_from_disk()
    return {"ok": True, "count": count}


@app.get("/v1/tickets/{ticket_id}/messages")
def messages(ticket_id: str) -> list[dict[str, Any]]:
    return [store.message_dict(m) for m in store.thread(ticket_id)]


@app.get("/v1/tickets/{ticket_id}/activity")
def ticket_activity(ticket_id: str) -> list[dict[str, Any]]:
    if not store.get_ticket(ticket_id):
        return []
    return store.ticket_activity(ticket_id)


@app.get("/v1/models")
def models() -> list[dict[str, Any]]:
    return llm.list_models()


@app.get("/v1/prompt/template")
def prompt_template(
    ticket_id: str = "INC-1042",
    message: str = "What should I check in the first five minutes?",
) -> dict[str, Any]:
    """Chapter 1 teaching prompt — Role, Context, Domain, Few-shot, Behavior."""
    if chapter() < 1:
        return {"error": "prompt template unavailable"}
    ticket = store.get_ticket(ticket_id) or {"id": ticket_id}
    if chapter() >= 2:
        return prompts.ch2_prompt_preview(ticket, message)
    return prompts.ch1_prompt_preview(ticket, message)


class PromptSettingsIn(BaseModel):
    role: str | None = None
    context: str | None = None
    domain_knowledge: str | None = None
    few_shot: str | None = None
    behavior: str | None = None


class PromptResetIn(BaseModel):
    fields: list[str] | None = None


class LlmSettingsIn(BaseModel):
    anthropic_api_key: str | None = None
    openai_api_key: str | None = None
    anthropic_model: str | None = None
    openai_model: str | None = None


def _ch1_ticket(ticket_id: str | None) -> dict[str, Any]:
    tid = (ticket_id or "").strip() or "INC-1042"
    return store.get_ticket(tid) or {"id": tid}


@app.get("/v1/prompt/settings")
def get_prompt_settings(
    ticket_id: str | None = None,
    message: str | None = None,
) -> dict[str, Any]:
    if chapter() < 1:
        return {"error": "prompt settings unavailable"}
    ticket = _ch1_ticket(ticket_id)
    payload = prompt_settings.get_settings_payload(ticket)
    if message is not None:
        payload["operator_question"] = message.strip()
    return payload


@app.put("/v1/prompt/settings")
def put_prompt_settings(
    body: PromptSettingsIn,
    ticket_id: str | None = None,
) -> dict[str, Any]:
    if chapter() < 1:
        return {"error": "prompt settings unavailable"}
    try:
        ticket = _ch1_ticket(ticket_id)
        return prompt_settings.save_overrides(body.model_dump(exclude_unset=True), ticket=ticket)
    except ValueError as exc:
        from fastapi import HTTPException

        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/v1/llm/settings")
def get_llm_settings() -> dict[str, Any]:
    return llm_settings.get_settings_payload()


@app.put("/v1/llm/settings")
def put_llm_settings(body: LlmSettingsIn) -> dict[str, Any]:
    return llm_settings.save_settings(body.model_dump(exclude_unset=True))


@app.post("/v1/llm/settings/reset")
def reset_llm_settings() -> dict[str, Any]:
    return llm_settings.clear_file_overrides()


@app.post("/v1/prompt/settings/reset")
def reset_prompt_settings(
    body: PromptResetIn | None = None,
    ticket_id: str | None = None,
) -> dict[str, Any]:
    if chapter() < 1:
        return {"error": "prompt settings unavailable"}
    fields = body.fields if body else None
    ticket = _ch1_ticket(ticket_id)
    return prompt_settings.clear_overrides(fields, ticket=ticket)


@app.get("/v1/guarantees/summary")
def guarantees_summary() -> dict[str, Any]:
    if chapter() < 4:
        return {"error": "code guarantees from chapter-4 tag"}
    return {
        "prompt": {
            "chapter": 1,
            "path": "agents/prompts.py",
            "elements": ["role", "context", "domain_knowledge", "few_shot_examples", "behavior"],
        },
        "code_guarantees": {
            "safety": {
                "modules": ["observability/guardrails.py", "tools/safety.py"],
                "covers": [
                    "prompt-injection and PII on user text",
                    "tool allow-lists and actor scopes",
                    "rate limits",
                    "human approval on risky changes",
                ],
            },
            "schema": {
                "module": "observability/schemas.py",
                "covers": ["Pydantic tool args", "one repair pass", "fail closed"],
            },
            "determinism": {
                "module": "business/rules.py",
                "covers": ["escalation targets", "change cost table", "approve permissions"],
            },
        },
    }


@app.get("/v1/business/change-policy")
def change_policy(ticket_id: str, summary: str = "rollback api-gateway") -> dict[str, Any]:
    if chapter() < 4:
        return {"error": "change policy from chapter-4 tag"}
    return business_rules.change_policy(ticket_id, summary)


@app.get("/v1/knowledge/index")
def knowledge_index() -> dict[str, Any]:
    if chapter() < 2:
        return {"store": "n/a", "documents": [], "total_chunks": 0}
    return indexing_status()


@app.post("/v1/knowledge/reindex")
def knowledge_reindex() -> dict[str, Any]:
    if chapter() < 2:
        return {"error": "knowledge indexing from chapter-2 tag"}
    n = ingest()
    return {"indexed_chunks": n, **indexing_status()}


class RagSettingsIn(BaseModel):
    chunk_max_chars: int | None = None
    chunk_overlap_chars: int | None = None
    retrieve_top_k: int | None = None


@app.get("/v1/knowledge/settings")
def knowledge_settings() -> dict[str, Any]:
    if chapter() < 2:
        return {"error": "knowledge settings from chapter-2 tag"}
    return rag_settings.get_payload()


@app.put("/v1/knowledge/settings")
def knowledge_settings_put(body: RagSettingsIn) -> dict[str, Any]:
    if chapter() < 2:
        return {"error": "knowledge settings from chapter-2 tag"}
    eff = rag_settings.save(body.model_dump(exclude_none=True))
    return {"effective": eff, **rag_settings.get_payload()}


@app.post("/v1/knowledge/settings/preset/{name}")
def knowledge_settings_preset(name: str) -> dict[str, Any]:
    if chapter() < 2:
        return {"error": "knowledge settings from chapter-2 tag"}
    eff = rag_settings.apply_preset(name)
    return {"effective": eff, **rag_settings.get_payload()}


@app.post("/v1/knowledge/settings/reset")
def knowledge_settings_reset() -> dict[str, Any]:
    if chapter() < 2:
        return {"error": "knowledge settings from chapter-2 tag"}
    rag_settings.reset()
    return rag_settings.get_payload()


class KnowledgeQueryIn(BaseModel):
    ticket_id: str = "INC-1042"
    message: str
    model: str = "claude"


class ChunkVariantIn(BaseModel):
    label: str = "variant"
    chunk_max_chars: int
    chunk_overlap_chars: int = 0
    retrieve_top_k: int = 3


class KnowledgeCompareIn(BaseModel):
    ticket_id: str = "INC-1042"
    message: str
    presets: list[str] | None = None
    variants: list[ChunkVariantIn] | None = None


@app.get("/v1/knowledge/documents/{source}")
def knowledge_document_source(source: str) -> dict[str, Any]:
    if chapter() < 2:
        return {"error": "knowledge documents from chapter-2 tag"}
    return read_runbook_document(source)


@app.post("/v1/knowledge/query")
def knowledge_query(body: KnowledgeQueryIn) -> dict[str, Any]:
    if chapter() < 2:
        return {"error": "knowledge query from chapter-2 tag"}
    return knowledge_query_lab(body.ticket_id, body.message.strip(), model=body.model)


@app.post("/v1/knowledge/compare-presets")
def knowledge_compare_presets(body: KnowledgeCompareIn) -> dict[str, Any]:
    if chapter() < 2:
        return {"error": "compare presets from chapter-2 tag"}
    msg = body.message.strip()
    if body.variants:
        specs = [v.model_dump() for v in body.variants]
        return compare_custom_variants(body.ticket_id, msg, specs)
    presets = body.presets or ["fine", "coarse"]
    return compare_presets_for_query(body.ticket_id, msg, presets)


@app.get("/v1/knowledge/retrieve-preview")
def knowledge_retrieve_preview(
    ticket_id: str = "INC-1042",
    message: str = "What should I check in the first five minutes?",
    k: int | None = None,
) -> dict[str, Any]:
    if chapter() < 2:
        return {"error": "retrieve preview from chapter-2 tag"}
    return preview_retrieval(ticket_id, message, k=k)


@app.get("/v1/knowledge/chunks/{source}")
def knowledge_chunks(source: str, limit: int = 40) -> dict[str, Any]:
    if chapter() < 2:
        return {"error": "knowledge chunks from chapter-2 tag"}
    return {"source": source, "chunks": list_chunks_for_source(source, limit=limit)}


@app.get("/v1/knowledge/assembled-context")
def knowledge_assembled_context(
    ticket_id: str = "INC-1042",
    message: str = "What should I check in the first five minutes?",
) -> dict[str, Any]:
    if chapter() < 2:
        return {"error": "assembled context from chapter-2 tag"}
    return assembled_context(ticket_id, message)


@app.get("/v1/knowledge/pgvector")
def knowledge_pgvector_store() -> dict[str, Any]:
    if chapter() < 2:
        return {"error": "pgvector store from chapter-2 tag"}
    return pgvector_store_lab()


class PgVectorSearchIn(BaseModel):
    query: str
    top_k: int | None = None


@app.post("/v1/knowledge/pgvector/search")
def knowledge_pgvector_search(body: PgVectorSearchIn) -> dict[str, Any]:
    if chapter() < 2:
        return {"error": "pgvector search from chapter-2 tag"}
    return pgvector_search_lab(body.query.strip(), k=body.top_k)


@app.get("/v1/agent/policy")
def agent_policy() -> dict[str, Any]:
    ch = chapter()
    if ch < 2:
        return {"error": "agent policy from chapter-2 tag", "chapter": ch}
    if ch == 2:
        return {
            "chapter": ch,
            "system_prompt": prompts.ch2_rag_system_prompt(),
            "notes": "Chapter 2: retrieval is pre-injected into the user message; no MCP/HTTP tools.",
        }
    if ch >= 3:
        return {
            "chapter": ch,
            "system_prompts": {
                "api": prompts.ch3_api_system_prompt(),
                "mcp": prompts.ch3_mcp_system_prompt(),
            },
            "notes": "Chapter 3+: external tools via HTTP or MCP; runbooks stay in Chapter 2 RAG user message.",
        }
    return {"chapter": ch}


@app.get("/v1/tools")
def tools() -> list[dict[str, str]]:
    if chapter() < 3:
        return []
    return catalog()


@app.get("/v1/tools/catalog")
def tools_catalog() -> dict[str, Any]:
    if chapter() < 3:
        return {"tools": [], "error": "tools from chapter-3 tag"}
    return {"tools": catalog_enriched(), "count": len(catalog_enriched())}


@app.get("/v1/tools/connectors/catalog")
def tools_connectors_catalog() -> dict[str, Any]:
    ch = chapter()
    if ch < 3:
        return {
            "connectors": catalog_list(preview=True),
            "preview": True,
            "message": "Connector catalogue preview — configure and diagnostics from Chapter 3.",
        }
    return {"connectors": catalog_list(preview=False), "preview": False}


@app.get("/v1/tools/connectors/{connector_id}")
def tools_connector_detail(connector_id: str) -> dict[str, Any]:
    if chapter() < 3:
        row = next((c for c in catalog_list(preview=True) if c.get("id") == connector_id), None)
        if not row:
            return {"error": "not_found", "connector_id": connector_id}
        return {"connector": row, "preview": True}
    row = catalog_detail(connector_id)
    if not row:
        return {"error": "not_found", "connector_id": connector_id}
    return {"connector": row, "preview": False}


class ConnectorDiagnosticsIn(BaseModel):
    probes: list[str] | None = None


@app.post("/v1/tools/connectors/{connector_id}/diagnostics")
def tools_connector_diagnostics(connector_id: str, body: ConnectorDiagnosticsIn | None = None) -> dict[str, Any]:
    if chapter() < 3:
        return {"error": "diagnostics from chapter-3 tag"}
    row = catalog_detail(connector_id)
    if not row:
        return {"error": "not_found", "connector_id": connector_id}
    if row.get("catalog_status") != "available":
        return {"error": "coming_soon", "connector_id": connector_id}
    probes = body.probes if body else None
    return adapter_diagnostics(connector_id, probes=probes)


@app.get("/v1/tools/connectivity")
def tools_connectivity() -> dict[str, Any]:
    if chapter() < 3:
        return {"error": "connectivity from chapter-3 tag", "connectors": []}
    connectors = []
    for c in registry_connectors():
        cid = str(c.get("id"))
        connectors.append({**c, "health": adapter_health(cid)})
    return {
        "connectors": connectors,
        "tools_api_base": os.environ.get("TOOLS_API_BASE", "http://127.0.0.1:8100"),
        "runbook_note": "Runbooks are Chapter 2 RAG only — no query_runbooks tool in Chapter 3+.",
    }


class ConnectorPatchIn(BaseModel):
    mode: Literal["mock", "live"] | None = None
    label: str | None = None


@app.put("/v1/tools/connectivity/{connector_id}")
def tools_connectivity_put(connector_id: str, body: ConnectorPatchIn) -> dict[str, Any]:
    if chapter() < 3:
        return {"error": "connectivity from chapter-3 tag"}
    rows = load_connectors()
    found = False
    for i, row in enumerate(rows):
        if row.get("id") == connector_id:
            if body.mode is not None:
                rows[i]["mode"] = body.mode
            if body.label is not None:
                rows[i]["label"] = body.label
            found = True
            break
    if not found:
        return {"error": "not_found", "connector_id": connector_id}
    saved = save_connectors(rows)
    c = connector_by_id(connector_id) or {}
    return {"connector": {**c, "health": adapter_health(connector_id)}}


@app.post("/v1/tools/connectivity/{connector_id}/test")
def tools_connectivity_test(connector_id: str) -> dict[str, Any]:
    if chapter() < 3:
        return {"error": "connectivity from chapter-3 tag"}
    if not connector_by_id(connector_id):
        return {"error": "not_found"}
    return adapter_test(connector_id)


@app.get("/v1/tools/mcp/status")
def tools_mcp_status() -> dict[str, Any]:
    if chapter() < 3:
        return {"error": "mcp from chapter-3 tag"}
    try:
        mcp = get_mcp_server()
        tools_list = []
        if hasattr(mcp, "list_tools"):
            tools_list = mcp.list_tools()
        return {"name": "incident-copilot-tools", "transport": "in-process", "tool_count": len(catalog())}
    except Exception as exc:
        return {"error": str(exc)}


@app.get("/v1/tools/invocations")
def tools_invocations(ticket_id: str = "INC-1042") -> dict[str, Any]:
    if chapter() < 3:
        return {"error": "invocations from chapter-3 tag", "invocations": []}
    return {"ticket_id": ticket_id, "invocations": store.tool_invocations(ticket_id)}


@app.post("/v1/tools/model-compare")
def model_compare_tool(body: ModelCompareIn) -> dict[str, Any]:
    """Side-by-side model answers for the Tools lab (does not append to Copilot thread)."""
    ch = chapter()
    scan: dict[str, Any] = {"flags": [], "blocked": False, "redacted": body.message, "hitl": False}
    if ch >= 4:
        scan = guardrails.scan(body.message)
        if scan["blocked"]:
            return {
                "error": "blocked",
                "detail": "Blocked by prompt-injection guardrail.",
                "guardrails": scan,
            }
    text = str(scan["redacted"])
    a, b = _dual_model_answers(body.ticket_id, text)
    out: dict[str, Any] = {"question": text, "ticket_id": body.ticket_id, "claude": a, "gpt": b}
    if ch >= 4:
        out["guardrails"] = scan
        traces.record("tools.model_compare", {"ticket_id": body.ticket_id})
    return out


@app.get("/v1/traces")
def get_traces() -> list[dict[str, Any]]:
    if chapter() < 4:
        return []
    return traces.list_spans()


@app.get("/v1/changes")
def changes() -> list[dict[str, Any]]:
    return store.change_requests()


@app.get("/v1/campaigns/templates")
def campaign_templates() -> list[dict[str, Any]]:
    return campaigns.list_templates()


@app.get("/v1/campaigns/scopes")
def campaign_scopes() -> list[dict[str, Any]]:
    return campaigns.list_impact_scopes()


@app.get("/v1/campaigns/clusters")
def campaign_clusters() -> list[dict[str, Any]]:
    return campaigns.list_clusters()


@app.get("/v1/campaigns")
def campaign_list() -> list[dict[str, Any]]:
    return campaigns.list_campaigns()


@app.get("/v1/campaigns/{campaign_id}")
def campaign_detail(campaign_id: str) -> dict[str, Any]:
    c = campaigns.get_campaign(campaign_id)
    if not c:
        return {"error": "not_found"}
    tickets = [store.get_ticket(tid) for tid in c.get("ticket_ids", [])]
    c["tickets"] = [t for t in tickets if t]
    return c


@app.post("/v1/campaigns")
def campaign_create(body: CampaignIn) -> dict[str, Any]:
    return campaigns.create_campaign(
        template_id=body.template,
        title=body.title,
        summary=body.summary,
        severity=body.severity,
        scope_ids=body.scope_ids,
        cluster_ids=body.cluster_ids,
        dry_run=body.dry_run,
        create_approvals=body.create_approvals,
    )


@app.get("/v1/approvals")
def approval_list(status: str = "pending") -> list[dict[str, Any]]:
    return store.list_approvals(status=status)


@app.get("/v1/approvals/{approval_id}")
def approval_detail(approval_id: str) -> dict[str, Any]:
    ap = store.get_approval(approval_id)
    if not ap:
        return {"error": "not_found"}
    ticket = store.get_ticket(str(ap.get("ticket_id", "")))
    ap["ticket"] = ticket
    return ap


@app.post("/v1/approvals/{approval_id}/grant")
def approval_grant(approval_id: str, body: ApprovalDecisionIn) -> dict[str, Any]:
    ap = store.decide_approval(approval_id, granted=True, reason=body.reason)
    if not ap:
        return {"error": "not_pending"}
    return ap


@app.post("/v1/approvals/{approval_id}/deny")
def approval_deny(approval_id: str, body: ApprovalDecisionIn) -> dict[str, Any]:
    ap = store.decide_approval(approval_id, granted=False, reason=body.reason)
    if not ap:
        return {"error": "not_pending"}
    return ap


@app.post("/v1/evals/run")
def run_evals(model: str = "claude") -> dict[str, Any]:
    if chapter() < 4:
        return {"error": "evals available from chapter-4 tag"}
    report = evals.run_suite(model)
    traces.record("eval_suite", report)
    return report


def _plain_stream(model: str, ticket_id: str, text: str, scan: dict) -> Any:
    ticket = store.get_ticket(ticket_id) or {"id": ticket_id}
    if chapter() >= 2:
        prompt, citations = context_builder(ticket, text, recall(ticket_id))
        system = "You are Nexus Incident Copilot. Answer from the ticket and runbooks."
    else:
        prompt = prompts.ch1_user_prompt(ticket, text)
        citations = []
        system = prompts.ch1_system_prompt()
    acc: list[str] = []
    for chunk in llm.stream_complete(model, prompt, system):
        acc.append(chunk)
        payload: dict[str, Any] = {"delta": chunk, "citations": citations}
        if chapter() >= 4:
            payload["guardrails"] = scan
        yield "data: " + json.dumps(payload) + "\n\n"
    answer = "".join(acc)
    store.append_message(
        ticket_id,
        Message(role="assistant", content=answer, model=model, citations=citations),
    )
    if chapter() >= 2:
        remember(ticket_id, f"A: {answer[:400]}")
    if chapter() >= 4:
        traces.record("chat", {"ticket_id": ticket_id, "model": model})


def _run_agent(ticket_id: str, text: str, model: str, connection: str) -> dict[str, Any]:
    ch = chapter()
    if ch == 2:
        return run_rag_agent(ticket_id, text, model)
    if ch >= 3:
        return run_tool_agent(ticket_id, text, model, "mcp" if connection == "mcp" else "api")
    return {"answer": "", "citations": [], "tools": []}


@app.post("/v1/chat")
def chat(body: ChatIn) -> StreamingResponse:
    ch = chapter()
    scan = {"flags": [], "blocked": False, "redacted": body.message, "hitl": False}
    if ch >= 4:
        scan = guardrails.scan(body.message)
        if scan["blocked"]:
            def blocked():
                yield "data: " + json.dumps({"error": "Blocked by prompt-injection guardrail.", "guardrails": scan}) + "\n\n"
                yield "data: [DONE]\n\n"

            return StreamingResponse(blocked(), media_type="text/event-stream")

    text = scan["redacted"]
    store.append_message(body.ticket_id, Message(role="user", content=text, model=body.model))
    if ch >= 2:
        remember(body.ticket_id, f"user: {text}")

    def gen():
        if body.compare:
            if body.use_agent and ch >= 2:
                a = _run_agent(body.ticket_id, text, "claude", body.tool_connection)
                b = _run_agent(body.ticket_id, text, "gpt", body.tool_connection)
            else:
                a, b = _dual_model_answers(body.ticket_id, text)
            payload: dict[str, Any] = {"compare": True, "claude": a, "gpt": b}
            if ch >= 4:
                payload["guardrails"] = scan
                traces.record("compare", {"ticket_id": body.ticket_id})
            store.append_message(
                body.ticket_id,
                Message(role="assistant", content=a["answer"] + "\n\n---\n\n" + b["answer"], model="compare"),
            )
            yield "data: " + json.dumps(payload) + "\n\n"
            yield "data: [DONE]\n\n"
            return

        if body.use_agent and ch >= 2:
            out = _run_agent(body.ticket_id, text, body.model, body.tool_connection)
            if ch >= 4:
                out["guardrails"] = scan
                out["hitl"] = guardrails.needs_human(out["answer"]) or scan["hitl"]
                traces.record(
                    "agent",
                    {
                        "ticket_id": body.ticket_id,
                        "model": body.model,
                        "tools": out.get("tools"),
                        "tool_connection": out.get("tool_connection"),
                    },
                )
            store.append_message(
                body.ticket_id,
                Message(
                    role="assistant",
                    content=out["answer"],
                    model=body.model,
                    citations=out.get("citations"),
                    tools=out.get("tools"),
                ),
            )
            yield "data: " + json.dumps(out) + "\n\n"
            yield "data: [DONE]\n\n"
            return

        yield from _plain_stream(body.model, body.ticket_id, text, scan)
        yield "data: [DONE]\n\n"

    return StreamingResponse(gen(), media_type="text/event-stream")