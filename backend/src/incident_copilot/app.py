"""Foundation Incident Copilot — cumulative chapters via git tags (chapter_gate)."""

from __future__ import annotations

import json
from typing import Any, Literal

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from incident_copilot import llm, store
from incident_copilot.agents import prompts
from incident_copilot.agents.assess import answer_trip
from incident_copilot.chapter_gate import at_least, chapter
from incident_copilot.config import settings
from incident_copilot.data import pgvector as pgvector_store
from incident_copilot.knowledge import indexing_status, ingest
from incident_copilot.knowledge.retrieve import chunk_count
from incident_copilot.business import rules as business_rules
from incident_copilot.observability import evals, guardrails, traces
from incident_copilot.observability.logfire_setup import setup_logfire
from incident_copilot import prompt_settings
from incident_copilot.store import Message
from incident_copilot.tools.api_router import router as tools_api_router
from incident_copilot.tools.core import catalog
from incident_copilot.version import git_ref

app = FastAPI(title="Red Alpha", version="0.1.0")
origins = [o.strip() for o in settings.cors_origins.split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins or ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

_tools_api_mounted = False


class TripIn(BaseModel):
    origin: str
    destination: str
    when: str


class ChatIn(BaseModel):
    ticket_id: str
    message: str
    model: str = "claude"
    compare: bool = False
    use_agent: bool = True
    tool_connection: Literal["api", "mcp"] = "api"


@app.on_event("startup")
def _startup() -> None:
    global _tools_api_mounted
    ingest()
    if not _tools_api_mounted:
        app.include_router(tools_api_router)
        _tools_api_mounted = True
    if at_least(4):
        setup_logfire(app)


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
    }
    if ch >= 3:
        body["tool_connectors"] = ["api", "mcp"]
    if ch >= 4:
        body["logfire"] = bool(settings.logfire_token)
    return body


@app.get("/v1/tickets")
def tickets() -> list[dict[str, Any]]:
    return store.list_tickets()


@app.post("/v1/tickets")
def create_ticket(body: TripIn) -> dict[str, Any]:
    try:
        return store.create_trip(body.origin, body.destination, body.when)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/v1/tickets/{ticket_id}/messages")
def messages(ticket_id: str) -> list[dict[str, Any]]:
    return [store.message_dict(m) for m in store.thread(ticket_id)]


@app.get("/v1/models")
def models() -> list[dict[str, Any]]:
    return llm.list_models()


@app.get("/v1/prompt/template")
def prompt_template(
    ticket_id: str = "TRP-1001",
    message: str = "What should I check in the first five minutes?",
) -> dict[str, Any]:
    """Chapter 1 teaching prompt — Role, Context, Domain, Few-shot, Behavior."""
    if chapter() != 1:
        return {"error": "chapter-1 only"}
    ticket = store.get_ticket(ticket_id) or {"id": ticket_id}
    return prompts.ch1_prompt_preview(ticket, message)


class PromptSettingsIn(BaseModel):
    role: str | None = None
    context: str | None = None
    domain_knowledge: str | None = None
    few_shot: str | None = None
    behavior: str | None = None


class PromptResetIn(BaseModel):
    fields: list[str] | None = None


def _ch1_ticket(ticket_id: str | None) -> dict[str, Any]:
    tid = (ticket_id or "").strip() or "TRP-1001"
    return store.get_ticket(tid) or {"id": tid}


@app.get("/v1/prompt/settings")
def get_prompt_settings(
    ticket_id: str | None = None,
    message: str | None = None,
) -> dict[str, Any]:
    if chapter() != 1:
        return {"error": "chapter-1 only"}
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
    if chapter() != 1:
        return {"error": "chapter-1 only"}
    try:
        ticket = _ch1_ticket(ticket_id)
        return prompt_settings.save_overrides(body.model_dump(exclude_unset=True), ticket=ticket)
    except ValueError as exc:
        from fastapi import HTTPException

        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/v1/prompt/settings/reset")
def reset_prompt_settings(
    body: PromptResetIn | None = None,
    ticket_id: str | None = None,
) -> dict[str, Any]:
    if chapter() != 1:
        return {"error": "chapter-1 only"}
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


@app.get("/v1/tools")
def tools() -> list[dict[str, str]]:
    return catalog()


@app.get("/v1/traces")
def get_traces() -> list[dict[str, Any]]:
    if chapter() < 4:
        return []
    return traces.list_spans()


@app.get("/v1/changes")
def changes() -> list[dict[str, Any]]:
    return store.change_requests()


@app.post("/v1/evals/run")
def run_evals(model: str = "claude") -> dict[str, Any]:
    if chapter() < 4:
        return {"error": "evals available from chapter-4 tag"}
    report = evals.run_suite(model)
    traces.record("eval_suite", report)
    return report


@app.post("/v1/chat")
def chat(body: ChatIn) -> StreamingResponse:
    """Always gather live sources and score the trip. Chapter gates do not skip tools."""
    scan = {"flags": [], "blocked": False, "redacted": body.message, "hitl": False}
    if chapter() >= 4:
        scan = guardrails.scan(body.message)
        if scan["blocked"]:
            def blocked():
                yield "data: " + json.dumps({"error": "Blocked by prompt-injection guardrail.", "guardrails": scan}) + "\n\n"
                yield "data: [DONE]\n\n"

            return StreamingResponse(blocked(), media_type="text/event-stream")

    text = scan["redacted"]
    if not store.get_ticket(body.ticket_id):
        def missing():
            yield "data: " + json.dumps({"error": f"No trip {body.ticket_id}."}) + "\n\n"
            yield "data: [DONE]\n\n"

        return StreamingResponse(missing(), media_type="text/event-stream")

    store.append_message(body.ticket_id, Message(role="user", content=text, model=body.model))

    def gen():
        out = answer_trip(body.ticket_id, text, body.model)
        if chapter() >= 4:
            out["guardrails"] = scan
            out["hitl"] = guardrails.needs_human(out["answer"]) or scan["hitl"]
            traces.record(
                "agent",
                {"ticket_id": body.ticket_id, "model": body.model, "tools": out.get("tools")},
            )
        store.append_message(
            body.ticket_id,
            Message(
                role="assistant",
                content=out["answer"],
                model=out.get("model_used") or body.model,
                citations=out.get("citations") or [],
                tools=out.get("tools") or [],
            ),
        )
        yield "data: " + json.dumps(out) + "\n\n"
        yield "data: [DONE]\n\n"

    return StreamingResponse(gen(), media_type="text/event-stream")