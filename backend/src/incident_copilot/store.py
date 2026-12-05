"""In-memory tickets plus optional Postgres persistence (PW-2)."""

from __future__ import annotations

from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from typing import Any

from incident_copilot.config import settings

TICKETS: list[dict[str, Any]] = [
    {
        "id": "INC-1042",
        "title": "api-gateway 5xx spike in prod-west",
        "severity": "SEV-2",
        "status": "open",
        "assignee": "ops-oncall",
        "summary": "Latency p99 jumped from 180ms to 2.4s. Error budget burn 14% in 20 minutes.",
    },
    {
        "id": "INC-1048",
        "title": "checkout-worker OOMKill loop",
        "severity": "SEV-1",
        "status": "open",
        "assignee": "payments-sre",
        "summary": "Pod restarting every 90s after a deploy. Memory limit 512Mi, RSS 490Mi before kill.",
    },
    {
        "id": "INC-1051",
        "title": "SSO login timeouts",
        "severity": "SEV-3",
        "status": "investigating",
        "assignee": "identity",
        "summary": "IdP round-trip > 8s for 12% of logins. Certificates rotate tonight.",
    },
]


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
