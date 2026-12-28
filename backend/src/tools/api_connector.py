"""Call tools-api over HTTP so the agent uses an API connector, not in-process imports."""

from __future__ import annotations

import os
from typing import Any

import httpx

_PATHS = {
    "lookup_user": "/v1/tools-api/lookup_user",
    "get_process_info": "/v1/tools-api/get_process_info",
    "create_change_request": "/v1/tools-api/create_change_request",
    "update_ticket": "/v1/tools-api/update_ticket",
    "get_crm_context": "/v1/tools-api/get_crm_context",
    "get_collaboration_context": "/v1/tools-api/get_collaboration_context",
    "post_collaboration_update": "/v1/tools-api/post_collaboration_update",
    "search_similar_incidents": "/v1/tools-api/search_similar_incidents",
}


def _base() -> str:
    return os.environ.get("TOOLS_API_BASE", "http://127.0.0.1:8100").rstrip("/")


def call(name: str, payload: dict[str, Any]) -> dict[str, Any]:
    if _base() == "test://inline":
        from tools.core import call_named

        return call_named(name, **payload)

    path = _PATHS.get(name)
    if not path:
        return {"error": f"unknown api tool {name}"}
    r = httpx.post(f"{_base()}{path}", json=payload, timeout=15.0)
    r.raise_for_status()
    data = r.json()
    if not isinstance(data, dict):
        return {"result": data}
    return data