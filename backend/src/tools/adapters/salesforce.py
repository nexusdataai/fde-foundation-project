"""Salesforce CRM adapter."""

from __future__ import annotations

import os
import time
from typing import Any

import httpx

from tools import core
from tools.diagnostics import add_probe, filter_report, new_report


def _token() -> str | None:
    return os.environ.get("SF_ACCESS_TOKEN", "").strip() or None


def health(*, mode: str) -> dict[str, Any]:
    inst = os.environ.get("SF_INSTANCE_URL", "").strip()
    if mode != "live" or not inst or not _token():
        return {"ok": True, "mode": "mock"}
    try:
        r = httpx.get(
            f"{inst.rstrip('/')}/services/data/v59.0/",
            headers={"Authorization": f"Bearer {_token()}"},
            timeout=10.0,
        )
        return {"ok": r.status_code == 200, "status": r.status_code}
    except Exception as exc:
        return {"ok": False, "error": str(exc)}


def invoke(tool: str, args: dict[str, Any], *, ticket_id: str) -> dict[str, Any]:
    inst = os.environ.get("SF_INSTANCE_URL", "").rstrip("/")
    token = _token()
    if not inst or not token:
        return {"error": "salesforce not configured"}
    if tool != "get_crm_context":
        return {"error": f"salesforce does not handle {tool}"}
    account_id = args.get("account_id") or ticket_id
    q = f"SELECT Id, Name, Industry FROM Account WHERE Name LIKE '%{account_id}%' LIMIT 3"
    r = httpx.get(
        f"{inst}/services/data/v59.0/query",
        params={"q": q},
        headers={"Authorization": f"Bearer {token}"},
        timeout=15.0,
    )
    r.raise_for_status()
    return {"records": r.json().get("records", []), "source": "salesforce"}


def test(*, mode: str) -> dict[str, Any]:
    return health(mode=mode)


def diagnostics(mode: str, *, probe_filter: list[str] | None = None) -> dict[str, Any]:
    report = new_report("salesforce", mode)
    inst = os.environ.get("SF_INSTANCE_URL", "").strip()
    has_oauth = bool(inst and os.environ.get("SF_CLIENT_ID", "") and os.environ.get("SF_CLIENT_SECRET", ""))

    if mode == "live" and not has_oauth and not _token():
        add_probe(
            report,
            probe_id="oauth",
            method="CONFIG",
            path="/oauth/token",
            ok=False,
            severity="warn",
            message="Live mode requires SF_INSTANCE_URL and OAuth or SF_ACCESS_TOKEN",
        )
    else:
        add_probe(
            report,
            probe_id="oauth",
            method="CONFIG",
            path="/oauth/token",
            ok=True,
            latency_ms=1,
            message="Mock OAuth accepted" if mode != "live" else "OAuth configured",
        )

    if probe_filter is None or "health" in probe_filter:
        if mode == "live" and inst:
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
                message=h.get("error") or "Salesforce instance",
            )
        else:
            add_probe(
                report,
                probe_id="health",
                method="GET",
                path="/health",
                ok=True,
                latency_ms=6,
                message="Mock Salesforce instance",
            )

    if probe_filter is None or "context_inc_1048" in probe_filter:
        ctx = core.get_crm_context("INC-1048")
        ok = ctx.get("account") == "Checkout Commerce" and ctx.get("tier") == "growth"
        add_probe(
            report,
            probe_id="context_inc_1048",
            method="GET",
            path="/sobjects/Account/byTicket/INC-1048",
            ok=ok,
            latency_ms=9,
            message=f"account={ctx.get('account')} tier={ctx.get('tier')}",
        )

    return filter_report(report, probe_filter)