"""Foundation Incident Copilot — cumulative chapters via git tags."""

from __future__ import annotations

import json
from typing import Any

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from incident_copilot import llm, store
from incident_copilot.agents.incident import run_incident
from incident_copilot.config import settings
from incident_copilot.data.memory import recall, remember
from incident_copilot.knowledge import context_builder, ingest
from incident_copilot.knowledge.retrieve import chunk_count
from incident_copilot.store import Message
from incident_copilot.tools.mcp import list_tools
from incident_copilot.version import git_ref

app = FastAPI(title="Nexus Incident Copilot", version="0.1.0")
origins = [o.strip() for o in settings.cors_origins.split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins or ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

FOUNDATION_CHAPTER = 3


class ChatIn(BaseModel):
    ticket_id: str
    message: str
    model: str = "claude"
    compare: bool = False
    use_agent: bool = True


@app.on_event("startup")
def _startup() -> None:
    ingest()


@app.get("/health")
def health() -> dict[str, Any]:
    return {
        "ok": True,
        "chapter": FOUNDATION_CHAPTER,
        "git_ref": git_ref(),
        "models": llm.list_models(),
        "runbooks": chunk_count(),
        "postgres": store.postgres_ready(),
        "redis": bool(settings.redis_url),
        "qdrant": bool(settings.qdrant_url),
        "orchestration": "pydantic-ai",
    }


@app.get("/v1/tickets")
def tickets() -> list[dict[str, Any]]:
    return store.list_tickets()


@app.get("/v1/tickets/{ticket_id}/messages")
def messages(ticket_id: str) -> list[dict[str, Any]]:
    return [store.message_dict(m) for m in store.thread(ticket_id)]


@app.get("/v1/models")
def models() -> list[dict[str, Any]]:
    return llm.list_models()


@app.get("/v1/tools")
def tools() -> list[dict[str, str]]:
    return list_tools()


def _plain(model: str, ticket_id: str, text: str) -> dict[str, Any]:
    ticket = store.get_ticket(ticket_id) or {"id": ticket_id, "title": "", "summary": ""}
    prompt, citations = context_builder(ticket, text, recall(ticket_id))
    answer = llm.complete(model, prompt, "You are Nexus Incident Copilot. Answer from the ticket and runbooks.")
    return {"answer": answer, "citations": citations, "tools": []}


@app.post("/v1/chat")
def chat(body: ChatIn) -> StreamingResponse:
    store.append_message(body.ticket_id, Message(role="user", content=body.message, model=body.model))
    remember(body.ticket_id, f"user: {body.message}")

    def gen():
        if body.compare:
            a = run_incident(body.ticket_id, body.message, "claude") if body.use_agent else _plain("claude", body.ticket_id, body.message)
            b = run_incident(body.ticket_id, body.message, "gpt") if body.use_agent else _plain("gpt", body.ticket_id, body.message)
            payload = {"compare": True, "claude": a, "gpt": b}
            store.append_message(
                body.ticket_id,
                Message(role="assistant", content=a["answer"] + "\n\n---\n\n" + b["answer"], model="compare"),
            )
            yield "data: " + json.dumps(payload) + "\n\n"
            yield "data: [DONE]\n\n"
            return

        if body.use_agent:
            out = run_incident(body.ticket_id, body.message, body.model)
            store.append_message(
                body.ticket_id,
                Message(
                    role="assistant",
                    content=out["answer"],
                    model=body.model,
                    citations=out["citations"],
                    tools=out["tools"],
                ),
            )
            yield "data: " + json.dumps(out) + "\n\n"
            yield "data: [DONE]\n\n"
            return

        ticket = store.get_ticket(body.ticket_id) or {"id": body.ticket_id}
        prompt, citations = context_builder(ticket, body.message, recall(body.ticket_id))
        system = "You are Nexus Incident Copilot. Answer from the ticket and runbooks."
        acc: list[str] = []
        for chunk in llm.stream_complete(body.model, prompt, system):
            acc.append(chunk)
            yield "data: " + json.dumps({"delta": chunk, "citations": citations}) + "\n\n"
        answer = "".join(acc)
        store.append_message(
            body.ticket_id,
            Message(role="assistant", content=answer, model=body.model, citations=citations),
        )
        remember(body.ticket_id, f"A: {answer[:400]}")
        yield "data: [DONE]\n\n"

    return StreamingResponse(gen(), media_type="text/event-stream")