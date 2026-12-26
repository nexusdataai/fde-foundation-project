"""Shared incident tool implementations (API and MCP call into here)."""

from __future__ import annotations

from typing import Any

import store
from chapter_gate import at_least
from knowledge import retrieve

USERS = {
    "ops-oncall": {"name": "Priya Shah", "team": "SRE", "pager": "P1-rotation"},
    "payments-sre": {"name": "Ken Adeyemi", "team": "Payments", "pager": "P0-payments"},
    "identity": {"name": "Mina Cho", "team": "IAM", "pager": "P2-identity"},
}

PROCESSES = {
    "INC-1042": {"service": "api-gateway", "cpu": "71%", "restarts": 2, "region": "prod-west"},
    "INC-1048": {"service": "checkout-worker", "rss_mi": 490, "limit_mi": 512, "restarts": 18},
    "INC-1051": {"service": "sso-proxy", "p99_ms": 8200, "error_rate": "12%"},
}


def lookup_user(assignee: str) -> dict[str, Any]:
    return USERS.get(assignee, {"error": f"unknown assignee {assignee}"})


def get_process_info(ticket_id: str) -> dict[str, Any]:
    return PROCESSES.get(ticket_id, {"error": f"no telemetry for {ticket_id}"})


def query_runbooks(query: str) -> dict[str, Any]:
    return {"hits": retrieve(query, k=3)}


def create_change_request(ticket_id: str, summary: str) -> dict[str, Any]:
    rec = store.add_change_request({"ticket_id": ticket_id, "summary": summary, "status": "proposed"})
    from business import rules

    policy = rules.change_policy(ticket_id, summary)
    if policy.get("human_approval_required"):
        store.add_approval(
            {
                "ticket_id": ticket_id,
                "change_id": rec["id"],
                "title": f"Change {rec['id']} on {ticket_id}",
                "summary": summary,
                "severity": policy.get("severity", "SEV-3"),
                "status": "pending",
                "reasoning": policy.get("blocked_reason")
                or "Policy requires human approval before production change.",
            }
        )
    return rec


def call_named(name: str, **kwargs: Any) -> Any:
    ticket_id = str(kwargs.get("ticket_id") or "INC-0000")
    if at_least(4):
        from tools import safety

        gate = safety.validate_tool_call(name, dict(kwargs), ticket_id=ticket_id, actor="oncall")
        if not gate.get("ok"):
            return {
                "error": gate.get("error", "safety_blocked"),
                "safety": {k: v for k, v in gate.items() if k not in ("ok", "args")},
            }
        kwargs = gate["args"] or kwargs
    fns = {
        "lookup_user": lookup_user,
        "get_process_info": get_process_info,
        "query_runbooks": query_runbooks,
        "create_change_request": create_change_request,
    }
    fn = fns.get(name)
    if not fn:
        return {"error": f"unknown tool {name}"}
    return fn(**kwargs)


def catalog() -> list[dict[str, str]]:
    return [
        {"name": "lookup_user", "desc": "Look up the on-call engineer for a ticket assignee."},
        {"name": "get_process_info", "desc": "Fetch live-ish process / telemetry for a ticket."},
        {"name": "query_runbooks", "desc": "Search runbooks (same corpus as RAG)."},
        {"name": "create_change_request", "desc": "Open a proposed change request."},
    ]