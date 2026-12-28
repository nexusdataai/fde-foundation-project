"""In-process MCP tool server — Chapter 3 MCP path (no runbook tool — RAG is Chapter 2)."""

from __future__ import annotations

from typing import Any

from tools import core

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
    def create_change_request(ticket_id: str, summary: str) -> dict[str, Any]:
        """Propose a change request linked to the ticket."""
        return core.create_change_request(ticket_id, summary)

    @mcp.tool
    def update_ticket(ticket_id: str, work_note: str = "", status: str = "", severity: str = "", assignee: str = "") -> dict[str, Any]:
        """Add work note or update ticket fields in ITSM."""
        return core.update_ticket(
            ticket_id,
            work_note=work_note or None,
            status=status or None,
            severity=severity or None,
            assignee=assignee or None,
        )

    @mcp.tool
    def get_crm_context(ticket_id: str) -> dict[str, Any]:
        """Salesforce / CRM account context for customer impact."""
        return core.get_crm_context(ticket_id)

    @mcp.tool
    def get_collaboration_context(ticket_id: str) -> dict[str, Any]:
        """Webex / bridge thread summary for voice context."""
        return core.get_collaboration_context(ticket_id)

    @mcp.tool
    def post_collaboration_update(ticket_id: str, message: str) -> dict[str, Any]:
        """Post an RCA or status update to the collaboration bridge."""
        return core.post_collaboration_update(ticket_id, message)

    @mcp.tool
    def search_similar_incidents(query: str) -> dict[str, Any]:
        """Search historical incidents similar to the query."""
        return core.search_similar_incidents(query)

    _mcp = mcp
    return mcp