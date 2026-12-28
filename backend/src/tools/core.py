"""Shared incident tool implementations (API and MCP call into here)."""

from __future__ import annotations

from typing import Any

import store
from chapter_gate import at_least
from tools.adapters import adapter_invoke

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

CRM_MOCK = {
    "INC-1042": {"account": "Acme Retail", "tier": "enterprise", "open_cases": 1, "arr_usd": 2_400_000},
    "INC-1048": {"account": "Checkout Commerce", "tier": "growth", "open_cases": 2, "arr_usd": 890_000},
}

_COLLAB_THREADS: dict[str, list[str]] = {}


def lookup_user(assignee: str) -> dict[str, Any]:
    live = adapter_invoke("itsm", "lookup_user", {"assignee": assignee}, ticket_id="")
    if live and "error" not in live:
        return live
    return USERS.get(assignee, {"error": f"unknown assignee {assignee}"})


def get_process_info(ticket_id: str) -> dict[str, Any]:
    live = adapter_invoke("observability", "get_process_info", {"ticket_id": ticket_id}, ticket_id=ticket_id)
    if live and "error" not in live:
        return live
    return PROCESSES.get(ticket_id, {"error": f"no telemetry for {ticket_id}"})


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


def update_ticket(
    ticket_id: str,
    *,
    work_note: str | None = None,
    status: str | None = None,
    severity: str | None = None,
    assignee: str | None = None,
) -> dict[str, Any]:
    fields = {k: v for k, v in {"status": status, "severity": severity, "assignee": assignee}.items() if v}
    live = adapter_invoke(
        "itsm",
        "update_ticket",
        {"work_note": work_note, **fields},
        ticket_id=ticket_id,
    )
    if live and "error" not in live and live.get("ticket_id"):
        return live
    return store.patch_ticket(ticket_id, fields, source="tool", work_note=work_note)


def get_crm_context(ticket_id: str) -> dict[str, Any]:
    live = adapter_invoke("salesforce", "get_crm_context", {"account_id": ticket_id}, ticket_id=ticket_id)
    if live and "error" not in live:
        return live
    ticket = store.get_ticket(ticket_id) or {}
    base = CRM_MOCK.get(
        ticket_id,
        {
            "account": f"Customer for {ticket_id}",
            "tier": "standard",
            "open_cases": 0,
            "arr_usd": 120_000,
        },
    )
    return {"ticket_id": ticket_id, "crm": base, "severity": ticket.get("severity"), "source": "mock"}


def get_collaboration_context(ticket_id: str) -> dict[str, Any]:
    live = adapter_invoke("webex", "get_collaboration_context", {}, ticket_id=ticket_id)
    if live and "error" not in live:
        return live
    thread = _COLLAB_THREADS.get(ticket_id) or [
        "[bridge] Incident commander: share latest metrics before customer update.",
        "[ops] Checking memory limits on checkout-worker pool.",
    ]
    return {
        "ticket_id": ticket_id,
        "platform": "webex-mock",
        "summary": thread[-1] if thread else "(no messages)",
        "messages": thread,
    }


def post_collaboration_update(ticket_id: str, message: str) -> dict[str, Any]:
    text = message.strip()
    live = adapter_invoke("webex", "post_collaboration_update", {"message": text}, ticket_id=ticket_id)
    if live and "error" not in live:
        return live
    _COLLAB_THREADS.setdefault(ticket_id, []).append(f"[copilot] {text}")
    store.patch_ticket(ticket_id, {}, source="webex-mock", work_note=f"Bridge update: {text[:200]}")
    return {"ticket_id": ticket_id, "posted": True, "message": text}


def search_similar_incidents(query: str, *, limit: int = 5) -> dict[str, Any]:
    live = adapter_invoke("itsm", "search_similar_incidents", {"query": query}, ticket_id="")
    if live and "error" not in live:
        return live
    q = query.lower()
    hits = []
    for t in store.list_tickets():
        blob = f"{t.get('id')} {t.get('title')} {t.get('summary')} {t.get('category', '')}".lower()
        if any(tok in blob for tok in q.split() if len(tok) > 2):
            hits.append({"id": t["id"], "title": t.get("title"), "severity": t.get("severity"), "status": t.get("status")})
        if len(hits) >= limit:
            break
    return {"query": query, "hits": hits, "source": "lab-tickets"}


CH3_TOOL_NAMES = frozenset(
    {
        "lookup_user",
        "get_process_info",
        "create_change_request",
        "update_ticket",
        "get_crm_context",
        "get_collaboration_context",
        "post_collaboration_update",
        "search_similar_incidents",
    }
)

CATALOG_META: list[dict[str, Any]] = [
    {"name": "lookup_user", "desc": "Look up on-call engineer for assignee.", "connector": "itsm", "phase": "reason", "access": "read"},
    {"name": "get_process_info", "desc": "Telemetry / process snapshot for RCA.", "connector": "observability", "phase": "reason", "access": "read"},
    {"name": "get_crm_context", "desc": "CRM account and customer impact context.", "connector": "salesforce", "phase": "reason", "access": "read"},
    {"name": "get_collaboration_context", "desc": "War-room / Webex thread summary.", "connector": "webex", "phase": "reason", "access": "read"},
    {"name": "search_similar_incidents", "desc": "Pattern match prior incidents.", "connector": "itsm", "phase": "reason", "access": "read"},
    {"name": "update_ticket", "desc": "Work notes and ticket field updates.", "connector": "itsm", "phase": "act", "access": "write"},
    {"name": "post_collaboration_update", "desc": "Post RCA snippet to collaboration bridge.", "connector": "webex", "phase": "act", "access": "write"},
    {"name": "create_change_request", "desc": "Propose change / mitigation.", "connector": "itsm", "phase": "act", "access": "write"},
]


def call_named(name: str, **kwargs: Any) -> Any:
    if at_least(3) and name == "query_runbooks":
        return {
            "error": "runbooks_chapter2_only",
            "hint": "Use runbook excerpts already in the user message (Chapter 2 RAG).",
        }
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
        "lookup_user": lambda: lookup_user(str(kwargs.get("assignee") or "")),
        "get_process_info": lambda: get_process_info(str(kwargs.get("ticket_id") or ticket_id)),
        "create_change_request": lambda: create_change_request(
            str(kwargs.get("ticket_id") or ticket_id),
            str(kwargs.get("summary") or ""),
        ),
        "update_ticket": lambda: update_ticket(
            str(kwargs.get("ticket_id") or ticket_id),
            work_note=kwargs.get("work_note"),
            status=kwargs.get("status"),
            severity=kwargs.get("severity"),
            assignee=kwargs.get("assignee"),
        ),
        "get_crm_context": lambda: get_crm_context(str(kwargs.get("ticket_id") or ticket_id)),
        "get_collaboration_context": lambda: get_collaboration_context(str(kwargs.get("ticket_id") or ticket_id)),
        "post_collaboration_update": lambda: post_collaboration_update(
            str(kwargs.get("ticket_id") or ticket_id),
            str(kwargs.get("message") or kwargs.get("text") or ""),
        ),
        "search_similar_incidents": lambda: search_similar_incidents(
            str(kwargs.get("query") or ""),
            limit=int(kwargs.get("limit") or 5),
        ),
        "query_runbooks": lambda: {"error": "removed_ch3"},
    }
    if at_least(3) and name not in CH3_TOOL_NAMES:
        return {"error": f"tool not available in chapter 3+ ({name})"}
    fn = fns.get(name)
    if not fn:
        return {"error": f"unknown tool {name}"}
    return fn()


def catalog() -> list[dict[str, str]]:
    if at_least(3):
        return [{"name": m["name"], "desc": m["desc"]} for m in CATALOG_META]
    return [
        {"name": "lookup_user", "desc": "Look up the on-call engineer for a ticket assignee."},
        {"name": "get_process_info", "desc": "Fetch live-ish process / telemetry for a ticket."},
        {"name": "create_change_request", "desc": "Open a proposed change request."},
    ]


def catalog_enriched() -> list[dict[str, Any]]:
    if not at_least(3):
        return [dict(m) for m in catalog()]
    return [dict(m) for m in CATALOG_META]