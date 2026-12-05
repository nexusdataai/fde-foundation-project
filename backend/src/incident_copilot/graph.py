"""PW-3 LangGraph-style diagnosis graph: retrieve → reason → tools → resolve."""

from __future__ import annotations

from typing import Any

from incident_copilot import llm, mcp_tools, rag, store
from incident_copilot.memory import recall, remember


def run_graph(ticket_id: str, question: str, model: str) -> dict[str, Any]:
    ticket = store.get_ticket(ticket_id) or {"id": ticket_id, "title": question, "summary": ""}
    mem = recall(ticket_id)
    prompt, citations = rag.context_builder(ticket, question, mem)

    tool_trace: list[dict[str, Any]] = []
    assignee = ticket.get("assignee") or ""
    if assignee:
        result = mcp_tools.call_tool("lookup_user", assignee=assignee)
        tool_trace.append({"tool": "lookup_user", "args": {"assignee": assignee}, "result": result})
    proc = mcp_tools.call_tool("get_process_info", ticket_id=ticket_id)
    tool_trace.append({"tool": "get_process_info", "args": {"ticket_id": ticket_id}, "result": proc})
    books = mcp_tools.call_tool("query_runbooks", query=question or ticket.get("title", ""))
    tool_trace.append({"tool": "query_runbooks", "args": {"query": question}, "result": books})

    system = (
        "You are Nexus Incident Copilot. Diagnose with the ticket, runbooks, and tool results. "
        "Cite runbook filenames. If confidence is low, say a human must approve."
    )
    tool_blob = "\n".join(f"{t['tool']}: {t['result']}" for t in tool_trace)
    answer = llm.complete(model, prompt + "\n\nTool results:\n" + tool_blob, system)
    remember(ticket_id, f"Q: {question}\nA: {answer[:400]}")
    return {"answer": answer, "citations": citations, "tools": tool_trace}
