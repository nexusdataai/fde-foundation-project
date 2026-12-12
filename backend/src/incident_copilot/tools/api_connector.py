"""Call tools-api over HTTP so the agent uses an API connector, not in-process imports."""

from __future__ import annotations

import os
from typing import Any

import httpx


def _base() -> str:
    return os.environ.get("TOOLS_API_BASE", "http://127.0.0.1:8100").rstrip("/")


def call(name: str, payload: dict[str, Any]) -> dict[str, Any]:
    if _base() == "test://inline":
        from incident_copilot.tools.core import call_named

        return call_named(name, **payload)

    path = {
        "resolve_route": "/v1/tools-api/resolve_route",
        "faa_airport_events": "/v1/tools-api/faa_airport_events",
        "nws_forecast": "/v1/tools-api/nws_forecast",
        "nws_alerts": "/v1/tools-api/nws_alerts",
        "aviation_weather": "/v1/tools-api/aviation_weather",
        "query_playbooks": "/v1/tools-api/query_playbooks",
    }.get(name)
    if not path:
        return {"error": f"unknown api tool {name}"}
    response = httpx.post(f"{_base()}{path}", json=payload, timeout=20.0)
    response.raise_for_status()
    data = response.json()
    if not isinstance(data, dict):
        return {"result": data}
    return data
