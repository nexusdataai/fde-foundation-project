"""PW-4 in-process traces (Langfuse optional later)."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

_SPANS: list[dict[str, Any]] = []


def record(kind: str, payload: dict[str, Any]) -> dict[str, Any]:
    span = {
        "id": len(_SPANS) + 1,
        "kind": kind,
        "at": datetime.now(timezone.utc).isoformat(),
        **payload,
    }
    _SPANS.append(span)
    return span


def list_spans(limit: int = 50) -> list[dict[str, Any]]:
    return list(reversed(_SPANS[-limit:]))
