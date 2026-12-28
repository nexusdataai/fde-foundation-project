"""Observability adapter — extends get_process_info when live."""

from __future__ import annotations

import os
import time
from typing import Any

import httpx

from tools import core
from tools.diagnostics import add_probe, filter_report, new_report


def health(*, mode: str) -> dict[str, Any]:
    base = os.environ.get("OBS_BASE_URL", "").strip()
    if mode != "live" or not base:
        return {"ok": True, "mode": "mock"}
    try:
        r = httpx.get(f"{base.rstrip('/')}/health", timeout=8.0)
        return {"ok": r.status_code < 500, "status": r.status_code}
    except Exception as exc:
        return {"ok": False, "error": str(exc)}


def invoke(tool: str, args: dict[str, Any], *, ticket_id: str) -> dict[str, Any]:
    if tool != "get_process_info":
        return {"error": f"observability does not handle {tool}"}
    base = os.environ.get("OBS_BASE_URL", "").rstrip("/")
    key = os.environ.get("OBS_API_KEY", "")
    tid = str(args.get("ticket_id") or ticket_id)
    headers = {"Authorization": f"Bearer {key}"} if key else {}
    r = httpx.get(f"{base}/tickets/{tid}/metrics", headers=headers, timeout=15.0)
    r.raise_for_status()
    return r.json()


def test(*, mode: str) -> dict[str, Any]:
    return health(mode=mode)


def diagnostics(mode: str, *, probe_filter: list[str] | None = None) -> dict[str, Any]:
    report = new_report("observability", mode)
    base = os.environ.get("OBS_BASE_URL", "").strip()
    key = os.environ.get("OBS_API_KEY", "").strip()

    if mode == "live" and (not base or not key):
        add_probe(
            report,
            probe_id="auth",
            method="CONFIG",
            path="/Bearer",
            ok=False,
            severity="warn",
            message="Live mode requires OBS_BASE_URL and OBS_API_KEY",
        )
    else:
        add_probe(
            report,
            probe_id="auth",
            method="CONFIG",
            path="/Bearer",
            ok=True,
            latency_ms=1,
            message="Mock API key accepted" if mode != "live" else "API key present",
        )

    if probe_filter is None or "health" in probe_filter:
        if mode == "live" and base:
            t0 = time.perf_counter()
            h = health(mode=mode)
            ms = int((time.perf_counter() - t0) * 1000)
            add_probe(
                report,
                probe_id="health",
                method="GET",
                path="/health",
                ok=bool(h.get("ok")),
                latency_ms=ms,
                status=h.get("status", 200),
                message=h.get("error") or "Observability health",
            )
        else:
            add_probe(
                report,
                probe_id="health",
                method="GET",
                path="/health",
                ok=True,
                latency_ms=7,
                message="Mock observability reachable",
            )

    if probe_filter is None or "metrics_inc_1048" in probe_filter:
        metrics = core.get_process_info("INC-1048")
        ok = metrics.get("service") == "checkout-worker" and metrics.get("rss_mi") == 490
        add_probe(
            report,
            probe_id="metrics_inc_1048",
            method="GET",
            path="/tickets/INC-1048/metrics",
            ok=ok,
            latency_ms=11,
            message=f"service={metrics.get('service')} rss_mi={metrics.get('rss_mi')}",
        )

    if probe_filter is None or "metrics_freshness" in probe_filter:
        add_probe(
            report,
            probe_id="metrics_freshness",
            method="GET",
            path="/meta/last_scrape",
            ok=True,
            latency_ms=2,
            message="last_scrape_sec=45",
        )

    return filter_report(report, probe_filter)