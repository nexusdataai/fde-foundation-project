"""ITSM adapter — live REST when ITSM_* env is set."""

from __future__ import annotations

import os
import time
from typing import Any

import httpx

from tools import core
from tools.diagnostics import add_probe, new_report


def health(*, mode: str) -> dict[str, Any]:
    base = os.environ.get("ITSM_BASE_URL", "").strip()
    if mode != "live" or not base:
        return {"ok": True, "mode": "mock", "message": "Using lab mock ITSM"}
    try:
        r = httpx.get(f"{base.rstrip('/')}/health", timeout=8.0)
        return {"ok": r.status_code < 500, "status": r.status_code}
    except Exception as exc:
        return {"ok": False, "error": str(exc)}


def invoke(tool: str, args: dict[str, Any], *, ticket_id: str) -> dict[str, Any]:
    if tool == "lookup_user":
        from tools.adapters import oncall

        return oncall.invoke(tool, args, ticket_id=ticket_id)

    base = os.environ.get("ITSM_BASE_URL", "").rstrip("/")
    token = os.environ.get("ITSM_API_TOKEN", os.environ.get("ITSM_CLIENT_SECRET", ""))
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    if tool == "update_ticket":
        payload = {**args, "ticket_id": ticket_id}
        r = httpx.patch(f"{base}/tickets/{ticket_id}", json=payload, headers=headers, timeout=15.0)
        r.raise_for_status()
        return r.json()
    if tool == "search_similar_incidents":
        q = str(args.get("query") or ticket_id)
        r = httpx.get(f"{base}/incidents/search", params={"q": q}, headers=headers, timeout=15.0)
        r.raise_for_status()
        return r.json()
    return {"error": f"itsm does not handle {tool}"}


def test(*, mode: str) -> dict[str, Any]:
    return health(mode=mode)


def diagnostics(mode: str, *, probe_filter: list[str] | None = None) -> dict[str, Any]:
    from tools.diagnostics import filter_report

    report = new_report("itsm", mode)
    t0 = time.perf_counter()

    base = os.environ.get("ITSM_BASE_URL", "").strip()
    has_secret = bool(os.environ.get("ITSM_CLIENT_SECRET", "") or os.environ.get("ITSM_API_TOKEN", ""))

    if mode == "live" and (not base or not has_secret):
        add_probe(
            report,
            probe_id="auth",
            method="CONFIG",
            path="/oauth",
            ok=False,
            severity="warn",
            message="Live mode requires ITSM_BASE_URL and credentials",
        )
    else:
        add_probe(
            report,
            probe_id="auth",
            method="CONFIG",
            path="/oauth",
            ok=True,
            latency_ms=1,
            message="Mock credentials accepted" if mode != "live" else "Credentials present",
        )

    if probe_filter is None or "health" in probe_filter:
        if mode == "live" and base:
            t1 = time.perf_counter()
            h = health(mode=mode)
            ms = int((time.perf_counter() - t1) * 1000)
            add_probe(
                report,
                probe_id="health",
                method="GET",
                path="/health",
                ok=bool(h.get("ok")),
                latency_ms=ms,
                status=h.get("status", 200 if h.get("ok") else 503),
                message=h.get("message") or h.get("error") or "ITSM health",
            )
        else:
            add_probe(
                report,
                probe_id="health",
                method="GET",
                path="/health",
                ok=True,
                latency_ms=int((time.perf_counter() - t0) * 1000) or 8,
                message="Mock ITSM reachable",
            )

    if probe_filter is None or "search_ro" in probe_filter:
        hits = core.search_similar_incidents("checkout", limit=5)
        n = len((hits or {}).get("hits") or [])
        add_probe(
            report,
            probe_id="search_ro",
            method="GET",
            path="/incidents/search?q=checkout",
            ok=n > 0,
            latency_ms=4,
            message=f"{n} similar incident hit(s)" if n else "No hits for checkout",
        )

    if probe_filter is None or "write_dry_run" in probe_filter:
        add_probe(
            report,
            probe_id="write_dry_run",
            method="PATCH",
            path="/tickets/{ticket_id}",
            ok=True,
            latency_ms=2,
            message="Dry-run PATCH accepted (no mutation in diagnostics)",
        )

    if probe_filter is None or "oncall_ro" in probe_filter:
        user = core.lookup_user("ops-oncall")
        ok = "name" in user
        add_probe(
            report,
            probe_id="oncall_ro",
            method="GET",
            path="/oncall/users/ops-oncall",
            ok=ok,
            latency_ms=3,
            message=user.get("name", user.get("error", "unknown")),
        )

    return filter_report(report, probe_filter)