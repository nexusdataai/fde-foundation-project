"""Chapter 4 — in-process trace buffer + Logfire events for the lab UI rail."""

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
    try:
        import logfire

        logfire.info(f"red_alpha.{kind}", **payload)
    except Exception:
        pass
    return span


def list_spans(limit: int = 50) -> list[dict[str, Any]]:
    return list(reversed(_SPANS[-limit:]))