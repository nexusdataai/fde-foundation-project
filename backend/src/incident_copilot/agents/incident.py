"""Trip assessment entry points. Tools run in agents.assess before any model speaks."""

from __future__ import annotations

from typing import Any, Literal

from incident_copilot.agents.assess import answer_trip

ToolConnection = Literal["api", "mcp"]


def run_rag_agent(ticket_id: str, question: str, model: str) -> dict[str, Any]:
    return answer_trip(ticket_id, question, model)


def run_tool_agent(
    ticket_id: str,
    question: str,
    model: str,
    connection: ToolConnection,
) -> dict[str, Any]:
    """Gather FAA, weather, and playbooks, score the trip, then narrate."""
    result = answer_trip(ticket_id, question, model)
    result["tool_connection"] = connection
    return result


def run_incident(ticket_id: str, question: str, model: str) -> dict[str, Any]:
    return run_tool_agent(ticket_id, question, model, "api")
