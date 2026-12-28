"""Tool connector registry — mock/live modes and env-backed enterprise targets."""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any

DEFAULT_CONNECTORS: list[dict[str, Any]] = [
    {
        "id": "itsm",
        "label": "ITSM (ServiceNow / Jira)",
        "mode": "mock",
        "tools": ["update_ticket", "search_similar_incidents", "lookup_user"],
        "env": ["ITSM_BASE_URL", "ITSM_CLIENT_ID", "ITSM_CLIENT_SECRET"],
    },
    {
        "id": "salesforce",
        "label": "Salesforce CRM",
        "mode": "mock",
        "tools": ["get_crm_context"],
        "env": ["SF_INSTANCE_URL", "SF_CLIENT_ID", "SF_CLIENT_SECRET"],
    },
    {
        "id": "webex",
        "label": "Webex collaboration",
        "mode": "mock",
        "tools": ["get_collaboration_context", "post_collaboration_update"],
        "env": ["WEBEX_BOT_TOKEN", "WEBEX_ROOM_ID"],
    },
    {
        "id": "observability",
        "label": "Observability",
        "mode": "mock",
        "tools": ["get_process_info"],
        "env": ["OBS_API_KEY", "OBS_BASE_URL"],
    },
]


def _config_path() -> Path:
    root = Path(__file__).resolve().parents[3]
    return Path(os.environ.get("TOOL_CONNECTORS_PATH", str(root / "data" / "tool-connectors.json")))


def _env_configured(keys: list[str]) -> bool:
    return all(os.environ.get(k, "").strip() for k in keys)


def load_connectors() -> list[dict[str, Any]]:
    path = _config_path()
    rows: list[dict[str, Any]] = []
    if path.is_file():
        try:
            raw = json.loads(path.read_text(encoding="utf-8"))
            if isinstance(raw, list):
                rows = raw
        except (json.JSONDecodeError, OSError):
            rows = []
    if not rows:
        rows = [dict(c) for c in DEFAULT_CONNECTORS]
    out: list[dict[str, Any]] = []
    for row in rows:
        env_keys = list(row.get("env") or [])
        configured = _env_configured(env_keys) if env_keys else False
        mode = str(row.get("mode") or "mock")
        if mode == "live" and not configured:
            mode = "mock"
        out.append(
            {
                **row,
                "mode": mode,
                "env_configured": configured,
                "live_available": configured,
            }
        )
    return out


def save_connectors(connectors: list[dict[str, Any]]) -> list[dict[str, Any]]:
    path = _config_path()
    slim = []
    for c in connectors:
        slim.append(
            {
                "id": c["id"],
                "label": c.get("label", c["id"]),
                "mode": c.get("mode", "mock"),
                "tools": c.get("tools", []),
                "env": c.get("env", []),
            }
        )
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(slim, indent=2) + "\n", encoding="utf-8")
    return load_connectors()


def connector_by_id(connector_id: str) -> dict[str, Any] | None:
    return next((c for c in load_connectors() if c.get("id") == connector_id), None)


def connector_mode(connector_id: str) -> str:
    c = connector_by_id(connector_id)
    return str(c.get("mode") or "mock") if c else "mock"