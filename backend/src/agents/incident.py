"""Pydantic AI agents — Ch2 prompt+RAG, Ch3 API or MCP tool connectors."""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from typing import Any, Literal

from pydantic_ai import Agent, RunContext
from pydantic_ai.models.test import TestModel

import llm, store
from agents import prompts
import llm_settings
from data.memory import recall, remember
from knowledge import context_builder
from tools import api_connector

ToolConnection = Literal["api", "mcp"]


@dataclass
class IncidentDeps:
    ticket_id: str
    question: str
    model: str
    citations: list[str] = field(default_factory=list)
    tool_trace: list[dict[str, Any]] = field(default_factory=list)


def _resolve_model(model_id: str) -> str | TestModel:
    if model_id == "claude" and llm_settings.anthropic_api_key():
        return f"anthropic:{llm_settings.anthropic_model()}"
    if model_id == "gpt" and llm_settings.openai_api_key():
        return f"openai:{llm_settings.openai_model()}"
    return TestModel()


def _run_agent(user_prompt: str, deps: IncidentDeps, system: str, agent: Agent) -> str:
    resolved = _resolve_model(deps.model)
    # Without API keys Pydantic AI TestModel returns placeholder text, not a grounded answer.
    if isinstance(resolved, TestModel):
        return llm.complete(deps.model, user_prompt, system)
    try:
        result = agent.run_sync(user_prompt, deps=deps, model=resolved)
        out = result.output
        text = out if isinstance(out, str) else json.dumps(out)
        if text.strip().lower() in ("success (no tool calls)", "success"):
            return llm.complete(deps.model, user_prompt, system)
        return text
    except Exception:
        return llm.complete(deps.model, user_prompt, system)


def run_rag_agent(ticket_id: str, question: str, model: str) -> dict[str, Any]:
    """Chapter 2 — Pydantic AI calls the LLM with a grounded prompt; no tools."""
    ticket = store.get_ticket(ticket_id) or {"id": ticket_id, "title": question, "summary": ""}
    mem = recall(ticket_id)
    prompt, citations = context_builder(ticket, question, mem)
    deps = IncidentDeps(ticket_id=ticket_id, question=question, model=model, citations=citations)

    agent = Agent(
        TestModel(),
        deps_type=IncidentDeps,
        system_prompt=prompts.ch2_rag_system_prompt(),
        output_type=str,
    )
    system = prompts.ch2_rag_system_prompt()
    answer = _run_agent(prompt, deps, system, agent)
    remember(ticket_id, f"Q: {question}\nA: {answer[:400]}")
    return {
        "answer": answer,
        "citations": citations,
        "tools": [],
        "agent_mode": "pydantic-ai-rag",
    }


def _build_api_agent(deps: IncidentDeps) -> Agent:
    agent = Agent(
        TestModel(),
        deps_type=IncidentDeps,
        system_prompt=prompts.ch3_api_system_prompt(),
        output_type=str,
    )

    def _trace(name: str, args: dict[str, Any], result: dict[str, Any]) -> None:
        deps.tool_trace.append(
            {"tool": name, "connection": "api", "args": args, "result": result},
        )

    @agent.tool
    def lookup_user(ctx: RunContext[IncidentDeps], assignee: str) -> dict[str, Any]:
        result = api_connector.call("lookup_user", {"assignee": assignee})
        _trace("lookup_user", {"assignee": assignee}, result)
        return result

    @agent.tool
    def get_process_info(ctx: RunContext[IncidentDeps]) -> dict[str, Any]:
        result = api_connector.call("get_process_info", {"ticket_id": ctx.deps.ticket_id})
        _trace("get_process_info", {"ticket_id": ctx.deps.ticket_id}, result)
        return result

    @agent.tool
    def get_crm_context(ctx: RunContext[IncidentDeps]) -> dict[str, Any]:
        result = api_connector.call("get_crm_context", {"ticket_id": ctx.deps.ticket_id})
        _trace("get_crm_context", {"ticket_id": ctx.deps.ticket_id}, result)
        return result

    @agent.tool
    def get_collaboration_context(ctx: RunContext[IncidentDeps]) -> dict[str, Any]:
        result = api_connector.call("get_collaboration_context", {"ticket_id": ctx.deps.ticket_id})
        _trace("get_collaboration_context", {"ticket_id": ctx.deps.ticket_id}, result)
        return result

    @agent.tool
    def search_similar_incidents(ctx: RunContext[IncidentDeps], query: str) -> dict[str, Any]:
        q = query or ctx.deps.question
        result = api_connector.call("search_similar_incidents", {"query": q})
        _trace("search_similar_incidents", {"query": q}, result)
        return result

    @agent.tool
    def update_ticket(ctx: RunContext[IncidentDeps], work_note: str = "", status: str = "") -> dict[str, Any]:
        payload: dict[str, Any] = {"ticket_id": ctx.deps.ticket_id}
        if work_note:
            payload["work_note"] = work_note
        if status:
            payload["status"] = status
        result = api_connector.call("update_ticket", payload)
        _trace("update_ticket", payload, result)
        return result

    @agent.tool
    def post_collaboration_update(ctx: RunContext[IncidentDeps], message: str) -> dict[str, Any]:
        result = api_connector.call(
            "post_collaboration_update",
            {"ticket_id": ctx.deps.ticket_id, "message": message},
        )
        _trace("post_collaboration_update", {"ticket_id": ctx.deps.ticket_id, "message": message}, result)
        return result

    @agent.tool
    def create_change_request(ctx: RunContext[IncidentDeps], summary: str) -> dict[str, Any]:
        result = api_connector.call(
            "create_change_request",
            {"ticket_id": ctx.deps.ticket_id, "summary": summary},
        )
        _trace("create_change_request", {"ticket_id": ctx.deps.ticket_id, "summary": summary}, result)
        return result

    return agent


def _build_mcp_agent() -> Agent:
    from pydantic_ai.mcp import MCPToolset

    from tools.mcp_server import get_mcp_server

    toolset = MCPToolset(get_mcp_server())
    return Agent(
        TestModel(),
        deps_type=IncidentDeps,
        system_prompt=prompts.ch3_mcp_system_prompt(),
        output_type=str,
        toolsets=[toolset],
    )


def _mcp_trace_from_messages(deps: IncidentDeps, result: Any) -> None:
    """Best-effort MCP tool trace for the lab UI."""
    try:
        messages = result.all_messages()
    except Exception:
        return
    for msg in messages:
        part = getattr(msg, "parts", None)
        if not part:
            continue
        for p in part:
            if getattr(p, "tool_name", None):
                deps.tool_trace.append(
                    {
                        "tool": p.tool_name,
                        "connection": "mcp",
                        "args": getattr(p, "args", {}),
                        "result": getattr(p, "content", {}),
                    }
                )


def run_tool_agent(
    ticket_id: str,
    question: str,
    model: str,
    connection: ToolConnection,
) -> dict[str, Any]:
    """Chapter 3+ — same LLM via Pydantic AI with API or MCP tool connectors."""
    ticket = store.get_ticket(ticket_id) or {"id": ticket_id, "title": question, "summary": ""}
    mem = recall(ticket_id)
    prompt, citations = context_builder(ticket, question, mem)
    deps = IncidentDeps(ticket_id=ticket_id, question=question, model=model, citations=citations)

    if connection == "api":
        agent = _build_api_agent(deps)
        system = prompts.ch3_api_system_prompt()
        user_prompt = f"{prompt}\n\nOperator question: {question}"
        answer = _run_agent(user_prompt, deps, system, agent)
        if not deps.tool_trace:
            proc = api_connector.call("get_process_info", {"ticket_id": ticket_id})
            deps.tool_trace.append(
                {
                    "tool": "get_process_info",
                    "connection": "api",
                    "args": {"ticket_id": ticket_id},
                    "result": proc,
                }
            )
        mode = "pydantic-ai-api"
    else:
        agent = _build_mcp_agent()
        system = prompts.ch3_mcp_system_prompt()
        user_prompt = f"{prompt}\n\nOperator question: {question}"
        resolved = _resolve_model(deps.model)
        try:
            result = agent.run_sync(user_prompt, deps=deps, model=resolved)
            _mcp_trace_from_messages(deps, result)
            out = result.output
            answer = out if isinstance(out, str) else json.dumps(out)
            if not deps.tool_trace:
                proc = api_connector.call("get_process_info", {"ticket_id": ticket_id})
                deps.tool_trace.append(
                    {
                        "tool": "get_process_info",
                        "connection": "mcp",
                        "args": {"ticket_id": ticket_id},
                        "result": proc,
                    }
                )
        except Exception:
            answer = llm.complete(deps.model, user_prompt, system)
        mode = "pydantic-ai-mcp"

    remember(ticket_id, f"Q: {question}\nA: {answer[:400]}")
    return {
        "answer": answer,
        "citations": citations,
        "tools": deps.tool_trace,
        "agent_mode": mode,
        "tool_connection": connection,
    }


# Backwards-compat alias for evals (Ch4+)
def run_incident(ticket_id: str, question: str, model: str) -> dict[str, Any]:
    return run_tool_agent(ticket_id, question, model, "api")