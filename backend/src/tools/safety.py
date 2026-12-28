"""Chapter 4 — authentication hooks, allow-lists, rate limits, HITL gates on tools."""

from __future__ import annotations

import time
from collections import defaultdict
from typing import Any

from business import rules
from chapter_gate import at_least
from observability import schemas

ALLOWED_TOOLS = frozenset(
    {
        "lookup_user",
        "get_process_info",
        "create_change_request",
        "update_ticket",
        "get_crm_context",
        "get_collaboration_context",
        "post_collaboration_update",
        "search_similar_incidents",
    },
)

# Lab stand-in for JWT scopes / API keys
ACTOR_SCOPES: dict[str, set[str]] = {
    "operator": {"chat", "tools:read"},
    "oncall": {"chat", "tools:read", "tools:change"},
    "admin": {"chat", "tools:read", "tools:change", "tools:admin"},
}

_RATE: dict[str, list[float]] = defaultdict(list)
RATE_LIMIT_PER_MINUTE = 40


def authorize_actor(actor: str, action: str) -> bool:
    scopes = ACTOR_SCOPES.get(actor, ACTOR_SCOPES["operator"])
    if action == "create_change_request":
        return "tools:change" in scopes
    return "tools:read" in scopes or "tools:change" in scopes


def rate_limit_key(ticket_id: str, tool: str) -> str:
    return f"{ticket_id}:{tool}"


def check_rate_limit(ticket_id: str, tool: str) -> bool:
    now = time.time()
    key = rate_limit_key(ticket_id, tool)
    window = [t for t in _RATE[key] if now - t < 60]
    if len(window) >= RATE_LIMIT_PER_MINUTE:
        return False
    window.append(now)
    _RATE[key] = window
    return True


def validate_tool_call(
    name: str,
    args: dict[str, Any],
    *,
    ticket_id: str,
    actor: str = "operator",
) -> dict[str, Any]:
    if not at_least(4):
        return {"ok": True, "args": args, "skipped": "pre-chapter-4"}

    if name not in ALLOWED_TOOLS:
        return {"ok": False, "error": "tool_not_allowlisted", "tool": name}

    if not authorize_actor(actor, name):
        return {"ok": False, "error": "unauthorized", "actor": actor, "tool": name}

    if not check_rate_limit(ticket_id, name):
        return {"ok": False, "error": "rate_limited", "tool": name}

    parsed = schemas.parse_or_repair_tool_args(name, args)
    if not parsed["ok"]:
        return {"ok": False, "error": "invalid_args", "details": parsed["errors"]}

    safe_args = parsed["args"]
    hitl = False
    policy: dict[str, Any] | None = None
    if name == "create_change_request":
        policy = rules.change_policy(
            safe_args["ticket_id"],
            safe_args["summary"],
            assignee=actor if actor in rules.ASSIGNEE_PERMISSIONS else None,
        )
        hitl = policy["human_approval_required"]
        if policy["blocked"]:
            return {
                "ok": False,
                "error": "policy_blocked",
                "policy": policy,
            }

    return {
        "ok": True,
        "args": safe_args,
        "hitl": hitl,
        "policy": policy,
        "repaired": parsed.get("repaired", False),
    }