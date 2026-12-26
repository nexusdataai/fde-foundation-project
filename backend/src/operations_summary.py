"""Foundation lab operations metrics (SLA-style summary for the Operations UI)."""

from __future__ import annotations

import os
import random
import time
from datetime import datetime, timedelta, timezone
from typing import Any

import llm
import store
import workspace_search
from chapter_gate import chapter
from data import pgvector as pgvector_store
from knowledge.retrieve import chunk_count, indexing_status


def _pillar(status: str, score: float, metrics: list[dict[str, str]]) -> dict[str, Any]:
    return {"status": status, "score": round(score, 1), "summary_metrics": metrics}


def _health_flags(ch: int) -> dict[str, Any]:
    pg = store.postgres_ready()
    rag = indexing_status()
    return {
        "postgres": pg,
        "pgvector": pgvector_store.ready(),
        "rag_store": rag.get("store", "unknown"),
        "runbook_chunks": chunk_count(),
        "orchestration": "pydantic-ai" if ch >= 2 else "direct-llm",
        "redis_configured": bool(os.environ.get("REDIS_URL")),
    }


def sla_summary(*, window: str = "1h") -> dict[str, Any]:
    """Synthetic but health-derived SLA pillars for the Incident Copilot lab."""
    ch = chapter()
    flags = _health_flags(ch)
    tickets = store.list_tickets()
    open_tix = sum(1 for t in tickets if str(t.get("status", "")).lower() == "open")
    sev1 = sum(1 for t in tickets if "1" in str(t.get("severity", "")).upper())
    search = workspace_search.index_status()
    model_list = llm.list_models()
    models_live = sum(1 for m in model_list if m.get("live"))
    models_total = max(1, len(model_list))

    # Performance — model + search responsiveness proxy
    perf = 88.0 + (models_live / models_total) * 8.0
    if search.get("count", 0) < 10:
        perf -= 5.0
    perf_status = "healthy" if perf >= 95 else "warning" if perf >= 85 else "critical"

    # Availability — API + stores
    avail = 100.0
    if flags["rag_store"] in ("error", "unknown"):
        avail -= 15.0
    if ch >= 2 and not flags["pgvector"] and flags["postgres"]:
        avail -= 5.0
    avail_status = "healthy" if avail >= 99 else "warning"

    # Reliability — corpus + campaigns
    rel = 97.0
    if open_tix > len(tickets) * 0.85:
        rel -= 3.0
    rel_status = "healthy" if rel >= 98 else "warning"

    # Security — chapter-gated guardrails
    sec = 92.0 if ch >= 4 else 96.0 if ch >= 3 else 98.0
    sec_status = "healthy" if sec >= 97 else "warning"

    # Compliance — approvals + audit hooks
    pending = len([a for a in store.list_approvals(status="pending")])
    comp = 94.0 - min(pending * 2.5, 12.0)
    comp_status = "warning" if comp < 95 else "healthy"

    pillars = {
        "performance": _pillar(
            perf_status,
            perf,
            [
                {"label": "Copilot models live", "value": f"{models_live}/{models_total}"},
                {"label": "Search index docs", "value": str(search.get("count", 0))},
                {"label": "Window", "value": window},
            ],
        ),
        "availability": _pillar(
            avail_status,
            avail,
            [
                {"label": "RAG store", "value": str(flags["rag_store"])},
                {"label": "Postgres", "value": "ready" if flags["postgres"] else "off"},
                {"label": "pgvector", "value": "ready" if flags["pgvector"] else "off"},
            ],
        ),
        "reliability": _pillar(
            rel_status,
            rel,
            [
                {"label": "Open incidents", "value": str(open_tix)},
                {"label": "SEV-1 open", "value": str(sev1)},
                {"label": "Ticket corpus", "value": str(len(tickets))},
            ],
        ),
        "security": _pillar(
            sec_status,
            sec,
            [
                {"label": "Guardrails", "value": "on" if ch >= 4 else "chapter-4+"},
                {"label": "Tool connectors", "value": "api+mcp" if ch >= 3 else "api only"},
                {"label": "TLS", "value": "lab (local)"},
            ],
        ),
        "compliance": _pillar(
            comp_status,
            comp,
            [
                {"label": "Pending approvals", "value": str(pending)},
                {"label": "Audit traces", "value": "on" if ch >= 4 else "preview"},
                {"label": "Retention", "value": "session lab"},
            ],
        ),
    }

    scores = [pillars[k]["score"] for k in pillars]
    overall = sum(scores) / len(scores)
    if overall >= 98:
        overall_status = "healthy"
    elif overall >= 92:
        overall_status = "warning"
    else:
        overall_status = "critical"

    return {
        "window": window,
        "overall_score": round(overall, 1),
        "overall_status": overall_status,
        "pillars": pillars,
        "chapter": ch,
        "generated_at": datetime.now(timezone.utc).isoformat(),
    }


def sla_timeline(*, points: int = 24) -> dict[str, Any]:
    """Stable-ish timeline seeded from current summary for chart demo."""
    base = sla_summary(window="24h")["overall_score"]
    seed = int(time.time() // 300)
    rng = random.Random(seed)
    now = datetime.now(timezone.utc)
    span = timedelta(hours=24)
    step = span / max(points - 1, 1)
    out: list[dict[str, Any]] = []
    for i in range(points):
        ts = now - span + step * i
        jitter = rng.uniform(-1.8, 1.2)
        score = max(88.0, min(100.0, base + jitter))
        status = "healthy" if score >= 97 else "warning" if score >= 92 else "critical"
        out.append(
            {
                "timestamp": ts.isoformat(),
                "overall_score": round(score, 1),
                "overall_status": status,
            }
        )
    return {"points": out}


def lab_resources() -> dict[str, Any]:
    ch = chapter()
    tickets = store.list_tickets()
    campaigns = store.list_campaigns()
    search = workspace_search.index_status()
    rag = indexing_status()
    return {
        "chapter": ch,
        "process": {"pid": os.getpid(), "memory_mb": _rss_mb()},
        "tickets": {"total": len(tickets), "data_file": "data/tickets.json"},
        "campaigns": {"total": len(campaigns)},
        "search_index": search,
        "knowledge": rag,
        "runbook_chunks": chunk_count(),
    }


def _rss_mb() -> float | None:
    try:
        import resource

        ru = resource.getrusage(resource.RUSAGE_SELF)
        # Linux: ru_maxrss is KB
        return round(ru.ru_maxrss / 1024.0, 1)
    except Exception:
        return None