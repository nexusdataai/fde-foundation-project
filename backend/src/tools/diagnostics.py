"""Shared connector diagnostic report helpers."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any


def new_report(connector_id: str, mode: str) -> dict[str, Any]:
    return {
        "connector_id": connector_id,
        "mode": mode,
        "ran_at": datetime.now(UTC).isoformat(),
        "totals": {"checked": 0, "ok": 0, "warn": 0, "error": 0},
        "probes": [],
    }


def add_probe(
    report: dict[str, Any],
    *,
    probe_id: str,
    method: str,
    path: str,
    ok: bool,
    latency_ms: int = 0,
    status: int | None = 200,
    severity: str | None = None,
    message: str = "",
) -> None:
    if severity is None:
        severity = "ok" if ok else "error"
    report["probes"].append(
        {
            "id": probe_id,
            "method": method,
            "path": path,
            "ok": ok,
            "latency_ms": latency_ms,
            "status": status,
            "severity": severity,
            "message": message,
        }
    )
    report["totals"]["checked"] += 1
    if severity == "ok" or (ok and severity not in ("warn", "error")):
        report["totals"]["ok"] += 1
    elif severity == "warn":
        report["totals"]["warn"] += 1
    else:
        report["totals"]["error"] += 1


def filter_report(report: dict[str, Any], probe_ids: list[str] | None) -> dict[str, Any]:
    if not probe_ids:
        return report
    allowed = set(probe_ids)
    probes = [p for p in report.get("probes", []) if p.get("id") in allowed]
    totals = {"checked": 0, "ok": 0, "warn": 0, "error": 0}
    for p in probes:
        totals["checked"] += 1
        sev = p.get("severity") or ("ok" if p.get("ok") else "error")
        if sev == "ok":
            totals["ok"] += 1
        elif sev == "warn":
            totals["warn"] += 1
        else:
            totals["error"] += 1
    return {**report, "probes": probes, "totals": totals}