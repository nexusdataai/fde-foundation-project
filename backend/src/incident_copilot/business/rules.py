"""Deterministic business rules — pricing, permissions, escalation (never LLM math)."""

from __future__ import annotations

from typing import Any

from incident_copilot import store

SEV_RANK = {"SEV-1": 1, "SEV-2": 2, "SEV-3": 3, "SEV-4": 4}

# Assignee keys → what change approvals they may sign without escalation
ASSIGNEE_PERMISSIONS: dict[str, dict[str, Any]] = {
    "ops-oncall": {"max_sev_approve": "SEV-2", "roles": ["sre", "oncall"]},
    "payments-sre": {"max_sev_approve": "SEV-1", "roles": ["payments", "oncall"]},
    "identity": {"max_sev_approve": "SEV-3", "roles": ["iam"]},
}

CHANGE_BASE_USD = {"SEV-1": 2500, "SEV-2": 800, "SEV-3": 200, "SEV-4": 100}


def _ticket_or_raise(ticket_id: str) -> dict[str, Any]:
    ticket = store.get_ticket(ticket_id)
    if not ticket:
        return {"id": ticket_id, "severity": "SEV-3", "assignee": "unknown"}
    return ticket


def escalation_target(severity: str) -> str:
    sev = severity.upper()
    if sev == "SEV-1":
        return "incident-commander + executive bridge"
    if sev == "SEV-2":
        return "incident commander"
    if sev == "SEV-3":
        return "team on-call lead"
    return "ticket owner"


def estimate_change_cost(ticket_id: str, summary: str) -> dict[str, Any]:
    """Table lookup + risk multiplier — same inputs always yield same USD."""
    ticket = _ticket_or_raise(ticket_id)
    sev = str(ticket.get("severity", "SEV-3")).upper()
    base = CHANGE_BASE_USD.get(sev, 100)
    risk_multiplier = 1.5 if "rollback" in (summary or "").lower() else 1.0
    usd = int(base * risk_multiplier)
    return {
        "usd": usd,
        "severity": sev,
        "base_usd": base,
        "risk_multiplier": risk_multiplier,
        "source": "business.rules.CHANGE_BASE_USD",
        "note": "Do not ask the LLM to estimate cost — call this function.",
    }


def operator_may_approve_change(assignee: str, ticket_id: str) -> dict[str, Any]:
    ticket = _ticket_or_raise(ticket_id)
    sev = str(ticket.get("severity", "SEV-3")).upper()
    perms = ASSIGNEE_PERMISSIONS.get(assignee or "", {})
    max_sev = perms.get("max_sev_approve", "SEV-4")
    allowed = SEV_RANK.get(sev, 99) >= SEV_RANK.get(max_sev, 99)
    return {
        "assignee": assignee,
        "ticket_id": ticket_id,
        "severity": sev,
        "max_sev_approve": max_sev,
        "may_approve_without_escalation": allowed,
        "roles": perms.get("roles", []),
    }


def change_policy(ticket_id: str, summary: str, *, assignee: str | None = None) -> dict[str, Any]:
    """Single policy object tools and the UI can render."""
    ticket = _ticket_or_raise(ticket_id)
    sev = str(ticket.get("severity", "SEV-3")).upper()
    actor = assignee or str(ticket.get("assignee", "unknown"))
    cost = estimate_change_cost(ticket_id, summary)
    perm = operator_may_approve_change(actor, ticket_id)
    human_required = sev == "SEV-1" or not perm["may_approve_without_escalation"]
    blocked = sev == "SEV-1" and not perm["may_approve_without_escalation"]
    return {
        "ticket_id": ticket_id,
        "severity": sev,
        "escalation": escalation_target(sev),
        "cost": cost,
        "permissions": perm,
        "human_approval_required": human_required,
        "blocked": blocked,
        "blocked_reason": (
            "SEV-1 changes require payments-sre or incident-commander approval"
            if blocked
            else None
        ),
    }