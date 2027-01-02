"""Lean in-memory workspace search (tickets, pages, campaigns, runbooks) — no external search service."""

from __future__ import annotations

import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import store
from config import settings

_INDEX: list[dict[str, Any]] = []
_INDEXED_AT: str | None = None


def _runbooks_dir() -> Path:
    if settings.runbooks_dir:
        return Path(settings.runbooks_dir)
    return Path(__file__).resolve().parents[2] / "data" / "runbooks"


def _tokenize(text: str) -> set[str]:
    return {t for t in re.findall(r"[a-z0-9\-]+", (text or "").lower()) if len(t) > 1}


def _make_doc(
    *,
    kind: str,
    doc_id: str,
    title: str,
    subtitle: str = "",
    body: str = "",
    nav: str | None = None,
    ticket_id: str | None = None,
    tools_tab: str | None = None,
    chapter_min: int | None = None,
    chapter_max: int | None = None,
) -> dict[str, Any]:
    blob = f"{doc_id} {title} {subtitle} {body}".lower()
    return {
        "kind": kind,
        "id": doc_id,
        "title": title,
        "subtitle": subtitle,
        "nav": nav,
        "ticket_id": ticket_id,
        "tools_tab": tools_tab,
        "chapter_min": chapter_min,
        "chapter_max": chapter_max,
        "_tokens": _tokenize(blob),
        "_blob": blob,
    }


def rebuild_index(*, chapter: int = 1) -> int:
    global _INDEX, _INDEXED_AT
    docs: list[dict[str, Any]] = []

    static_pages: list[tuple[str, str, str, int | None, int | None]] = [
        ("cockpit", "Cockpit", "Workspace overview and recent incidents", None, None),
        ("incidents", "Incident", "Incident queue and ticket context", None, None),
        ("campaigns", "Campaigns", "Generate lab incident campaigns", None, None),
        ("approvals", "Approvals", "Mitigation approvals for campaigns", None, None),
        ("copilot", "Copilot", "Ask Nexus about the selected ticket", None, None),
        ("instructions", "Agent Instruction", "Five-block agent prompt tuning (Chapter 1+; RAG-aware in Chapter 2+)", 1, None),
        ("utilities", "Utilities", "Operator utilities (model compare, …)", None, None),
        ("tools", "Connectors", "External connectors and connectivity", None, None),
        ("knowledge", "Knowledge", "Runbook RAG indexing and retrieval", 2, None),
        ("diagnostics", "Operations", "Monitoring, diagnostics, runbooks, and AI governance", None, None),
    ]
    for nav, label, blurb, cmin, cmax in static_pages:
        if cmin is not None and chapter < cmin:
            continue
        if cmax is not None and chapter > cmax:
            continue
        docs.append(
            _make_doc(
                kind="page",
                doc_id=f"nav:{nav}",
                title=label,
                subtitle="Workspace page",
                body=blurb,
                nav=nav,
                chapter_min=cmin,
                chapter_max=cmax,
            )
        )

    docs.append(
        _make_doc(
            kind="page",
            doc_id="tool:model-compare",
            title="Model compare",
            subtitle="Utilities",
            body="Compare Claude and GPT answers side by side on the same incident question",
            nav="utilities",
            tools_tab="model-compare",
        )
    )

    docs.append(
        _make_doc(
            kind="page",
            doc_id="tool:connectivity",
            title="Connector connectivity",
            subtitle="Connectors",
            body="Connect Copilot to APIs, MCP servers, and operator systems",
            nav="tools",
            tools_tab="catalog",
        )
    )

    for ticket in store.list_tickets():
        kind = str(ticket.get("kind") or "incident")
        if kind == "change":
            continue
        tid = str(ticket.get("id", ""))
        title = str(ticket.get("title") or tid)
        sev = str(ticket.get("severity", ""))
        status = str(ticket.get("status", ""))
        cat = str(ticket.get("category", ""))
        assignee = str(ticket.get("assignee", ""))
        summary = str(ticket.get("summary", ""))
        docs.append(
            _make_doc(
                kind="incident",
                doc_id=tid,
                title=title,
                subtitle=f"{sev} · {status} · {cat}".strip(" ·"),
                body=f"{summary} {assignee} {ticket.get('runbook', '')} {ticket.get('campaign_id', '')}",
                nav="incidents",
                ticket_id=tid,
            )
        )

    for campaign in store.list_campaigns():
        cid = str(campaign.get("id", ""))
        docs.append(
            _make_doc(
                kind="campaign",
                doc_id=cid,
                title=str(campaign.get("title") or cid),
                subtitle=str(campaign.get("severity", "")),
                body=f"{campaign.get('template_id', '')} {' '.join(campaign.get('ticket_ids') or [])}",
                nav="campaigns",
            )
        )

    root = _runbooks_dir()
    if root.is_dir():
        for path in sorted(root.glob("*.md")):
            try:
                text = path.read_text(encoding="utf-8")
            except OSError:
                continue
            title = path.stem.replace("-", " ")
            nav = "knowledge" if chapter >= 2 else "copilot"
            cmin = 2 if chapter >= 2 else None
            docs.append(
                _make_doc(
                    kind="runbook",
                    doc_id=path.name,
                    title=title,
                    subtitle="Runbook",
                    body=text[:800],
                    nav=nav,
                    chapter_min=cmin,
                )
            )

    for approval in store.list_approvals(status="all"):
        aid = str(approval.get("id", ""))
        docs.append(
            _make_doc(
                kind="approval",
                doc_id=aid,
                title=str(approval.get("title") or aid),
                subtitle=str(approval.get("status", "")),
                body=str(approval.get("summary", "")),
                nav="approvals",
                ticket_id=str(approval.get("ticket_id", "")) or None,
            )
        )

    _INDEX = docs
    _INDEXED_AT = datetime.now(timezone.utc).isoformat()
    return len(docs)


def index_status() -> dict[str, Any]:
    return {"count": len(_INDEX), "indexed_at": _INDEXED_AT}


def _public(doc: dict[str, Any]) -> dict[str, Any]:
    return {k: v for k, v in doc.items() if not str(k).startswith("_")}


def search(query: str, *, chapter: int = 1, limit: int = 20) -> list[dict[str, Any]]:
    """Rebuild from tickets.json + runbooks on each query so the lab index stays current."""
    rebuild_index(chapter=chapter)

    q = (query or "").strip().lower()
    if not q:
        return [_public(d) for d in _INDEX[:limit]]

    q_tokens = _tokenize(q)
    scored: list[tuple[int, dict[str, Any]]] = []
    for doc in _INDEX:
        cmin = doc.get("chapter_min")
        cmax = doc.get("chapter_max")
        if cmin is not None and chapter < int(cmin):
            continue
        if cmax is not None and chapter > int(cmax):
            continue

        score = 0
        doc_id = str(doc.get("id", "")).lower()
        title = str(doc.get("title", "")).lower()
        if q == doc_id or q == title:
            score += 100
        if q in doc_id:
            score += 45
        if q in title:
            score += 35
        blob = doc.get("_blob", "")
        for tok in q_tokens:
            if tok in doc.get("_tokens", set()):
                score += 10
            elif tok in blob:
                score += 3
        if score > 0:
            scored.append((score, doc))

    scored.sort(key=lambda pair: (-pair[0], str(pair[1].get("title", ""))))
    return [_public(d) for _, d in scored[:limit]]