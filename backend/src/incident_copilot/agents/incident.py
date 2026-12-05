"""Chapter 3 — Pydantic AI incident agent with MCP-shaped tools."""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from typing import Any

from pydantic_ai import Agent, RunContext
from pydantic_ai.models.test import TestModel

from incident_copilot import llm, store
from incident_copilot.config import settings
from incident_copilot.data.memory import recall, remember
from incident_copilot.knowledge import context_builder
from incident_copilot.tools.mcp import (
    create_change_request,
    get_process_info,
    lookup_user,
    query_runbooks,
)

SYSTEM = (
    "You are Nexus Incident Copilot. Diagnose with the ticket, runbooks, and tool results. "
    "Cite runbook filenames. If confidence is low, say a human must approve."
)


@dataclass
class IncidentDeps:
    ticket_id: str
    question: str
    model: str
    citations: list[str] = field(default_factory=list)
    tool_trace: list[dict[str, Any]] = field(default_factory=list)


def _resolve_model(model_id: str) -> str | TestModel:
    if model_id == "claude" and settings.anthropic_api_key:
        return "anthropic:claude-3-5-haiku-latest"
    if model_id == "gpt" and settings.openai_api_key:
        return "openai:gpt-4o-mini"
    return TestModel()


_agent = Agent(
    TestModel(),
    deps_type=IncidentDeps,
    system_prompt=SYSTEM,
    output_type=str,
)


@_agent.tool
def tool_lookup_user(ctx: RunContext[IncidentDeps], assignee: str) -> dict[str, Any]:
    result = lookup_user(assignee)
    ctx.deps.tool_trace.append({"tool": "lookup_user", "args": {"assignee": assignee}, "result": result})
    return result


@_agent.tool
def tool_get_process_info(ctx: RunContext[IncidentDeps]) -> dict[str, Any]:
    result = get_process_info(ctx.deps.ticket_id)
    ctx.deps.tool_trace.append(
        {"tool": "get_process_info", "args": {"ticket_id": ctx.deps.ticket_id}, "result": result}
    )
    return result


@_agent.tool
def tool_query_runbooks(ctx: RunContext[IncidentDeps], query: str) -> dict[str, Any]:
    result = query_runbooks(query or ctx.deps.question)
    ctx.deps.tool_trace.append({"tool": "query_runbooks", "args": {"query": query}, "result": result})
    return result


@_agent.tool
def tool_create_change_request(ctx: RunContext[IncidentDeps], summary: str) -> dict[str, Any]:
    result = create_change_request(ctx.deps.ticket_id, summary)
    ctx.deps.tool_trace.append(
        {"tool": "create_change_request", "args": {"ticket_id": ctx.deps.ticket_id, "summary": summary}, "result": result}
    )
    return result


def _fallback_answer(deps: IncidentDeps, prompt: str) -> str:
    """Deterministic path when the agent cannot reach a live model."""
    ticket = store.get_ticket(deps.ticket_id) or {"id": deps.ticket_id}
    assignee = ticket.get("assignee") or ""
    if assignee:
        r = lookup_user(assignee)
        deps.tool_trace.append({"tool": "lookup_user", "args": {"assignee": assignee}, "result": r})
    proc = get_process_info(deps.ticket_id)
    deps.tool_trace.append({"tool": "get_process_info", "args": {"ticket_id": deps.ticket_id}, "result": proc})
    books = query_runbooks(deps.question)
    deps.tool_trace.append({"tool": "query_runbooks", "args": {"query": deps.question}, "result": books})
    tool_blob = "\n".join(f"{t['tool']}: {t['result']}" for t in deps.tool_trace)
    return llm.complete(deps.model, prompt + "\n\nTool results:\n" + tool_blob, SYSTEM)


def run_incident(ticket_id: str, question: str, model: str) -> dict[str, Any]:
    ticket = store.get_ticket(ticket_id) or {"id": ticket_id, "title": question, "summary": ""}
    mem = recall(ticket_id)
    prompt, citations = context_builder(ticket, question, mem)
    deps = IncidentDeps(ticket_id=ticket_id, question=question, model=model, citations=citations)

    resolved = _resolve_model(model)
    if isinstance(resolved, TestModel):
        try:
            result = _agent.run_sync(question, deps=deps, model=resolved)
            answer = result.output if isinstance(result.output, str) else json.dumps(result.output)
        except Exception:
            answer = _fallback_answer(deps, prompt)
    else:
        try:
            result = _agent.run_sync(prompt, deps=deps, model=resolved)
            answer = result.output if isinstance(result.output, str) else str(result.output)
        except Exception:
            answer = _fallback_answer(deps, prompt)

    remember(ticket_id, f"Q: {question}\nA: {answer[:400]}")
    return {"answer": answer, "citations": citations, "tools": deps.tool_trace}