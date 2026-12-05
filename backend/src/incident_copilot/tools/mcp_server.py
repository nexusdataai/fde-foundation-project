"""In-process MCP tool server — Chapter 3 MCP path."""

from __future__ import annotations

from typing import Any

from incident_copilot.tools import core

_mcp: Any = None


def get_mcp_server() -> Any:
    global _mcp
    if _mcp is not None:
        return _mcp
    try:
        from fastmcp import FastMCP
    except ImportError as exc:
        raise RuntimeError('Install MCP support: pip install "pydantic-ai-slim[mcp]" or fastmcp') from exc

    mcp = FastMCP("incident-copilot-tools")

    @mcp.tool
    def lookup_user(assignee: str) -> dict[str, Any]:
        """Look up on-call engineer for assignee id."""
        return core.lookup_user(assignee)

    @mcp.tool
    def get_process_info(ticket_id: str) -> dict[str, Any]:
        """Telemetry snapshot for a ticket id."""
        return core.get_process_info(ticket_id)

    @mcp.tool
    def query_runbooks(query: str) -> dict[str, Any]:
        """Retrieve runbook chunks from pgvector-backed RAG."""
        return core.query_runbooks(query)

    @mcp.tool
    def create_change_request(ticket_id: str, summary: str) -> dict[str, Any]:
        """Propose a change request linked to the ticket."""
        return core.create_change_request(ticket_id, summary)

    _mcp = mcp
    return mcp