"""In-memory tickets plus optional Postgres persistence (PW-2)."""

from __future__ import annotations

import json
from dataclasses import asdict, dataclass, field
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from config import settings


def _data_dir() -> Path:
    return Path(__file__).resolve().parents[2] / "data"


def _tickets_path() -> Path:
    return _data_dir() / "tickets.json"


def _campaigns_path() -> Path:
    return _data_dir() / "campaigns.json"


def _approvals_path() -> Path:
    return _data_dir() / "approvals.json"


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


def _load_json_list(path: Path) -> list[dict[str, Any]]:
    if not path.is_file():
        return []
    raw = json.loads(path.read_text(encoding="utf-8"))
    return raw if isinstance(raw, list) else []


def _persist_json_list(path: Path, rows: list[dict[str, Any]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(rows, indent=2) + "\n", encoding="utf-8")


TICKETS: list[dict[str, Any]] = _load_tickets()
_tickets_mtime: float = _tickets_path().stat().st_mtime if _tickets_path().is_file() else 0.0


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
_CAMPAIGNS: list[dict[str, Any]] = _load_json_list(_campaigns_path())
_APPROVALS: list[dict[str, Any]] = _load_json_list(_approvals_path())


def _bootstrap_campaigns_from_tickets() -> None:
    """If campaigns.json is missing but tickets carry campaign_id, reconstruct campaign rows."""
    if _CAMPAIGNS:
        return
    grouped: dict[str, list[dict[str, Any]]] = {}
    for t in TICKETS:
        cid = t.get("campaign_id")
        if cid:
            grouped.setdefault(str(cid), []).append(t)
    if not grouped:
        return
    for cid in sorted(grouped):
        rows = grouped[cid]
        sample = rows[0]
        _CAMPAIGNS.append(
            {
                "id": cid,
                "title": f"{sample.get('category', 'incident').replace('-', ' ')} incident campaign",
                "template_id": sample.get("category", "unknown"),
                "severity": sample.get("severity", "SEV-3"),
                "scope_ids": [t.get("impact_scope") for t in rows if t.get("impact_scope")],
                "cluster_ids": [t.get("impact_scope") for t in rows if t.get("impact_scope")],
                "created_at": datetime.now(timezone.utc).isoformat(),
                "summary": "",
                "ticket_ids": [t["id"] for t in rows],
                "approval_ids": [],
            }
        )
    _persist_json_list(_campaigns_path(), _CAMPAIGNS)


def _sync_tickets_from_disk_if_newer() -> None:
    """Pick up campaign-generated incidents written to tickets.json (same or restarted process)."""
    global TICKETS, _tickets_mtime
    path = _tickets_path()
    if not path.is_file():
        return
    mtime = path.stat().st_mtime
    if mtime <= _tickets_mtime:
        return
    TICKETS = _load_tickets()
    _tickets_mtime = mtime


def list_tickets() -> list[dict[str, Any]]:
    _sync_tickets_from_disk_if_newer()
    return sorted(TICKETS, key=lambda t: str(t.get("id", "")), reverse=True)


_TOOL_ACTIVITY: dict[str, list[dict[str, Any]]] = {}

PATCHABLE_TICKET_FIELDS = frozenset({"status", "severity", "assignee", "summary", "title"})


def patch_ticket(
    ticket_id: str,
    fields: dict[str, Any],
    *,
    source: str = "tool",
    work_note: str | None = None,
) -> dict[str, Any]:
    ticket = get_ticket(ticket_id)
    if not ticket:
        return {"error": "not_found", "ticket_id": ticket_id}
    applied: dict[str, Any] = {}
    for key, val in fields.items():
        if key in PATCHABLE_TICKET_FIELDS and val is not None:
            ticket[key] = val
            applied[key] = val
    if work_note:
        notes = ticket.setdefault("work_notes", [])
        if not isinstance(notes, list):
            notes = []
            ticket["work_notes"] = notes
        entry = {"at": datetime.now(timezone.utc).isoformat(), "source": source, "text": work_note.strip()}
        notes.append(entry)
        applied["work_note"] = work_note.strip()
    try:
        _persist_tickets()
    except OSError as exc:
        return {"error": "persist_failed", "detail": str(exc)}
    event = {
        "id": f"{ticket_id}-tool-{len(_TOOL_ACTIVITY.get(ticket_id, []))}",
        "at": datetime.now(timezone.utc).isoformat(),
        "kind": "system",
        "title": f"Ticket updated ({source})",
        "detail": ", ".join(f"{k}={v}" for k, v in applied.items()) or "work note added",
    }
    _TOOL_ACTIVITY.setdefault(ticket_id, []).append(event)
    return {"ticket_id": ticket_id, "applied": applied, "ticket": ticket}


def tool_activity(ticket_id: str) -> list[dict[str, Any]]:
    return list(_TOOL_ACTIVITY.get(ticket_id, []))


def tool_invocations(ticket_id: str) -> list[dict[str, Any]]:
    """Tool calls recorded on copilot messages for a ticket."""
    rows: list[dict[str, Any]] = []
    for m in thread(ticket_id):
        for t in m.tools or []:
            rows.append({**t, "at": m.at, "model": m.model})
    rows.sort(key=lambda r: r.get("at") or "", reverse=True)
    return rows


def get_ticket(ticket_id: str) -> dict[str, Any] | None:
    _sync_tickets_from_disk_if_newer()
    return next((t for t in TICKETS if t["id"] == ticket_id), None)


def thread(ticket_id: str) -> list[Message]:
    return _THREADS.setdefault(ticket_id, [])


def append_message(ticket_id: str, msg: Message) -> None:
    thread(ticket_id).append(msg)


def _next_ticket_id() -> str:
    max_n = 1041
    for t in TICKETS:
        tid = str(t.get("id", ""))
        if tid.startswith("INC-"):
            try:
                max_n = max(max_n, int(tid.split("-", 1)[1]))
            except ValueError:
                pass
    return f"INC-{max_n + 1}"


def _persist_tickets() -> None:
    """Write in-memory corpus to data/tickets.json so campaign incidents survive reload."""
    global _tickets_mtime
    path = _tickets_path()
    _persist_json_list(path, TICKETS)
    if path.is_file():
        _tickets_mtime = path.stat().st_mtime


def _persist_campaigns() -> None:
    try:
        _persist_json_list(_campaigns_path(), _CAMPAIGNS)
    except OSError as exc:
        print(f"[store] could not persist campaigns.json: {exc}", flush=True)


def _persist_approvals() -> None:
    try:
        _persist_json_list(_approvals_path(), _APPROVALS)
    except OSError as exc:
        print(f"[store] could not persist approvals.json: {exc}", flush=True)


def add_ticket(fields: dict[str, Any]) -> dict[str, Any]:
    ticket = {"id": _next_ticket_id(), **fields}
    TICKETS.append(ticket)
    try:
        _persist_tickets()
    except OSError as exc:
        print(f"[store] could not persist tickets.json: {exc}", flush=True)
    return ticket


def reload_tickets_from_disk() -> int:
    """Re-read tickets.json into memory (e.g. after external updates). Returns count."""
    global TICKETS, _tickets_mtime
    TICKETS = _load_tickets()
    path = _tickets_path()
    _tickets_mtime = path.stat().st_mtime if path.is_file() else 0.0
    return len(TICKETS)


def add_change_request(payload: dict[str, Any]) -> dict[str, Any]:
    rec = {"id": f"CR-{len(_CHANGE_REQUESTS) + 1:03d}", **payload}
    _CHANGE_REQUESTS.append(rec)
    return rec


def _next_campaign_id() -> str:
    max_n = 0
    for c in _CAMPAIGNS:
        cid = str(c.get("id", ""))
        if cid.startswith("CMP-"):
            try:
                max_n = max(max_n, int(cid.split("-", 1)[1]))
            except ValueError:
                pass
    return f"CMP-{max_n + 1:03d}"


def add_campaign(payload: dict[str, Any]) -> dict[str, Any]:
    rec = {
        "id": _next_campaign_id(),
        "ticket_ids": [],
        "approval_ids": [],
        **payload,
    }
    _CAMPAIGNS.append(rec)
    _persist_campaigns()
    return rec


def update_campaign(campaign_id: str, patch: dict[str, Any]) -> dict[str, Any] | None:
    for i, c in enumerate(_CAMPAIGNS):
        if c.get("id") == campaign_id:
            _CAMPAIGNS[i] = {**c, **patch}
            _persist_campaigns()
            return _CAMPAIGNS[i]
    return None


def list_campaigns() -> list[dict[str, Any]]:
    return sorted(_CAMPAIGNS, key=lambda c: c.get("created_at", ""), reverse=True)


def get_campaign(campaign_id: str) -> dict[str, Any] | None:
    return next((c for c in _CAMPAIGNS if c.get("id") == campaign_id), None)


def _next_approval_id() -> str:
    max_n = 0
    for a in _APPROVALS:
        aid = str(a.get("id", ""))
        if aid.startswith("APR-"):
            try:
                max_n = max(max_n, int(aid.split("-", 1)[1]))
            except ValueError:
                pass
    return f"APR-{max_n + 1:03d}"


def add_approval(payload: dict[str, Any]) -> dict[str, Any]:
    now = datetime.now(timezone.utc).isoformat()
    rec = {
        "id": _next_approval_id(),
        "requested_at": now,
        "status": "pending",
        **payload,
    }
    _APPROVALS.append(rec)
    _persist_approvals()
    return rec


def list_approvals(*, status: str | None = None) -> list[dict[str, Any]]:
    rows = list(_APPROVALS)
    if status and status != "all":
        rows = [a for a in rows if a.get("status") == status]
    return sorted(rows, key=lambda a: a.get("requested_at", ""), reverse=True)


def get_approval(approval_id: str) -> dict[str, Any] | None:
    return next((a for a in _APPROVALS if a.get("id") == approval_id), None)


def decide_approval(approval_id: str, *, granted: bool, reason: str = "") -> dict[str, Any] | None:
    ap = get_approval(approval_id)
    if not ap or ap.get("status") != "pending":
        return None
    now = datetime.now(timezone.utc).isoformat()
    ap["status"] = "approved" if granted else "denied"
    ap["decided_at"] = now
    ap["decision_reason"] = reason.strip() or None
    if granted:
        ticket = get_ticket(str(ap.get("ticket_id", "")))
        if ticket and ticket.get("status") == "open":
            ticket["status"] = "mitigating"
            try:
                _persist_tickets()
            except OSError:
                pass
    _persist_approvals()
    return ap


def change_requests() -> list[dict[str, Any]]:
    return list(_CHANGE_REQUESTS)


def message_dict(m: Message) -> dict[str, Any]:
    return asdict(m)


def ticket_activity(ticket_id: str) -> list[dict[str, Any]]:
    """Synthetic incident timeline for the lab UI (ticket metadata + copilot thread)."""
    ticket = get_ticket(ticket_id)
    if not ticket:
        return []
    base_minutes = (sum(ord(c) for c in ticket_id) % 90) + 5
    now = datetime.now(timezone.utc)

    def ago(minutes: int) -> str:
        return (now - timedelta(minutes=minutes)).isoformat()

    events: list[dict[str, Any]] = [
        {
            "id": f"{ticket_id}-opened",
            "at": ago(base_minutes + 40),
            "kind": "system",
            "title": "Incident opened",
            "detail": f"{ticket.get('severity', 'SEV-?')} · {ticket.get('title', ticket_id)}",
        },
        {
            "id": f"{ticket_id}-pager",
            "at": ago(base_minutes + 36),
            "kind": "system",
            "title": "Paging policy fired",
            "detail": f"Route → {ticket.get('assignee', 'on-call')}",
        },
        {
            "id": f"{ticket_id}-assign",
            "at": ago(base_minutes + 28),
            "kind": "operator",
            "title": "Assignee acknowledged",
            "detail": ticket.get("assignee", "on-call"),
        },
        {
            "id": f"{ticket_id}-status",
            "at": ago(base_minutes + 12),
            "kind": "system",
            "title": f"Status → {ticket.get('status', 'open')}",
            "detail": f"Category: {ticket.get('category', 'general')}",
        },
    ]
    for i, m in enumerate(thread(ticket_id)):
        preview = (m.content or "")[:140].replace("\n", " ")
        label = "Operator asked Nexus" if m.role == "user" else "Copilot replied"
        kind = "operator" if m.role == "user" else "copilot"
        events.append(
            {
                "id": f"{ticket_id}-msg-{i}",
                "at": m.at,
                "kind": kind,
                "title": label,
                "detail": preview + ("…" if len(m.content or "") > 140 else ""),
                "model": m.model,
            }
        )
    for ev in tool_activity(ticket_id):
        events.append(ev)
    events.sort(key=lambda e: e["at"], reverse=True)
    return events


def postgres_ready() -> bool:
    return bool(settings.postgres_dsn)


_bootstrap_campaigns_from_tickets()