"""In-memory tickets plus optional Postgres persistence (PW-2)."""

from __future__ import annotations

import json
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from config import settings


def _tickets_path() -> Path:
    here = Path(__file__).resolve()
    return here.parents[2] / "data" / "tickets.json"


def _load_tickets() -> list[dict[str, Any]]:
    path = _tickets_path()
    if path.is_file():
        raw = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(raw, list) and raw:
            return raw
    return [
        {
            "id": "INC-1042",
            "kind": "incident",
            "category": "api-gateway",
            "runbook": "api-gateway-5xx.md",
            "title": "api-gateway 5xx spike in prod-west",
            "severity": "SEV-2",
            "status": "open",
            "assignee": "ops-oncall",
            "summary": "Latency p99 jumped from 180ms to 2.4s. Error budget burn 14% in 20 minutes.",
        },
    ]


TICKETS: list[dict[str, Any]] = _load_tickets()


@dataclass
class Message:
    role: str
    content: str
    model: str | None = None
    citations: list[str] = field(default_factory=list)
    tools: list[dict[str, Any]] = field(default_factory=list)
    at: str = field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


_THREADS: dict[str, list[Message]] = {}
_CHANGE_REQUESTS: list[dict[str, Any]] = []


def list_tickets() -> list[dict[str, Any]]:
    return TICKETS


def get_ticket(ticket_id: str) -> dict[str, Any] | None:
    return next((t for t in TICKETS if t["id"] == ticket_id), None)


def thread(ticket_id: str) -> list[Message]:
    return _THREADS.setdefault(ticket_id, [])


def append_message(ticket_id: str, msg: Message) -> None:
    thread(ticket_id).append(msg)


def add_change_request(payload: dict[str, Any]) -> dict[str, Any]:
    rec = {"id": f"CR-{len(_CHANGE_REQUESTS) + 1:03d}", **payload}
    _CHANGE_REQUESTS.append(rec)
    return rec


def change_requests() -> list[dict[str, Any]]:
    return list(_CHANGE_REQUESTS)


def message_dict(m: Message) -> dict[str, Any]:
    return asdict(m)


def postgres_ready() -> bool:
    return bool(settings.postgres_dsn)