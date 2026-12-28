"""On-call / paging adapter."""

from __future__ import annotations

import os
from typing import Any

import httpx


def health(*, mode: str) -> dict[str, Any]:
    token = os.environ.get("PAGERDUTY_TOKEN", "").strip()
    if mode != "live" or not token:
        return {"ok": True, "mode": "mock"}
    try:
        r = httpx.get(
            "https://api.pagerduty.com/users",
            headers={
                "Authorization": f"Token token={token}",
                "Accept": "application/vnd.pagerduty+json;version=2",
            },
            params={"limit": 1},
            timeout=10.0,
        )
        return {"ok": r.status_code == 200, "status": r.status_code}
    except Exception as exc:
        return {"ok": False, "error": str(exc)}


def invoke(tool: str, args: dict[str, Any], *, ticket_id: str) -> dict[str, Any]:
    if tool != "lookup_user":
        return {"error": f"oncall does not handle {tool}"}
    token = os.environ.get("PAGERDUTY_TOKEN", "").strip()
    assignee = str(args.get("assignee") or "")
    if not token:
        return {"error": "pagerduty not configured"}
    r = httpx.get(
        "https://api.pagerduty.com/users",
        headers={
            "Authorization": f"Token token={token}",
            "Accept": "application/vnd.pagerduty+json;version=2",
        },
        params={"query": assignee, "limit": 3},
        timeout=15.0,
    )
    r.raise_for_status()
    users = r.json().get("users") or []
    return {"users": users, "source": "pagerduty"}


def test(*, mode: str) -> dict[str, Any]:
    return health(mode=mode)