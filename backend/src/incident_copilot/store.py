"""In-memory trip cases and their chat threads."""

from __future__ import annotations

from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from typing import Any

from incident_copilot.config import settings
from incident_copilot.data.metros import resolve_place, resolve_when


def _trip(trip_id: str, origin: str, destination: str, when_text: str) -> dict[str, Any]:
    origin_place = resolve_place(origin)
    dest_place = resolve_place(destination)
    label, travel_date = resolve_when(when_text)
    return {
        "id": trip_id,
        "title": f"{origin_place['label']} → {dest_place['label']}",
        "origin": origin_place["label"],
        "destination": dest_place["label"],
        "when_text": label,
        "travel_date": travel_date.isoformat(),
        "airports": {
            "origin": list(origin_place["airports"]),
            "destination": list(dest_place["airports"]),
            "alternates": {
                "origin": list(origin_place["alternates"]),
                "destination": list(dest_place["alternates"]),
            },
        },
        "risk": "pending",
        "status": "open",
        "summary": "Not assessed yet.",
        "evidence": None,
    }


TICKETS: list[dict[str, Any]] = [
    _trip("TRP-1001", "New York", "San Francisco", "tomorrow"),
    _trip("TRP-1002", "Chicago", "Denver", "today"),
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
    return next((trip for trip in TICKETS if trip["id"] == ticket_id), None)


def create_trip(origin: str, destination: str, when_text: str) -> dict[str, Any]:
    nums = []
    for trip in TICKETS:
        try:
            nums.append(int(str(trip["id"]).split("-")[1]))
        except (IndexError, ValueError):
            continue
    trip_id = f"TRP-{max(nums or [1000]) + 1}"
    trip = _trip(trip_id, origin.strip(), destination.strip(), when_text.strip())
    TICKETS.insert(0, trip)
    return trip


def set_assessment(ticket_id: str, *, risk: str, summary: str, evidence: dict[str, Any]) -> None:
    trip = get_ticket(ticket_id)
    if not trip:
        return
    trip["risk"] = risk
    trip["summary"] = summary
    trip["status"] = "assessed"
    trip["evidence"] = evidence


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


def message_dict(msg: Message) -> dict[str, Any]:
    return asdict(msg)


def postgres_ready() -> bool:
    return bool(settings.postgres_dsn)
