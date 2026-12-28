"""Connector catalogue presentation — merges static JSON with runtime connectivity."""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any

from tools.adapters import adapter_health
from tools.connectivity_config import connector_by_id, load_connectors


def _catalog_path() -> Path:
    root = Path(__file__).resolve().parents[3]
    return Path(os.environ.get("CONNECTOR_CATALOG_PATH", str(root / "data" / "connector-catalog.json")))


def load_catalog_entries() -> list[dict[str, Any]]:
    path = _catalog_path()
    if not path.is_file():
        return []
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
        return raw if isinstance(raw, list) else []
    except (json.JSONDecodeError, OSError):
        return []


def _merge_runtime(row: dict[str, Any]) -> dict[str, Any]:
    cid = str(row.get("id") or "")
    conn = connector_by_id(cid) or {}
    mode = str(conn.get("mode") or "mock")
    status = str(row.get("status") or "available")
    out = {
        **row,
        "mode": mode,
        "env": conn.get("env") or [],
        "env_configured": bool(conn.get("env_configured")),
        "live_available": bool(conn.get("live_available")),
        "catalog_status": status,
        "configure_enabled": status == "available",
    }
    if status == "available" and cid:
        out["health"] = adapter_health(cid)
    return out


def catalog_list(*, preview: bool = False) -> list[dict[str, Any]]:
    entries = load_catalog_entries()
    if preview:
        return [{**e, "configure_enabled": False, "catalog_status": e.get("status")} for e in entries]
    return [_merge_runtime(dict(e)) for e in entries]


def catalog_detail(connector_id: str) -> dict[str, Any] | None:
    entry = next((e for e in load_catalog_entries() if e.get("id") == connector_id), None)
    if not entry:
        return None
    return _merge_runtime(dict(entry))


def registry_connectors() -> list[dict[str, Any]]:
    """Runtime registry rows for mock/live — three configured connectors + webex."""
    allowed = ("itsm", "observability", "salesforce", "webex")
    return [c for c in load_connectors() if c.get("id") in allowed]