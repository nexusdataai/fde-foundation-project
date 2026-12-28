"""Enterprise connector adapters (mock default, live when env + mode=live)."""

from typing import Any

from tools.adapters import itsm, observability, oncall, salesforce, webex
from tools.connectivity_config import connector_mode

_ADAPTERS = {
    "itsm": itsm,
    "salesforce": salesforce,
    "webex": webex,
    "observability": observability,
    "oncall": oncall,
}

_DIAGNOSTIC_IDS = frozenset({"itsm", "observability", "salesforce"})


def adapter_health(connector_id: str) -> dict:
    mod = _ADAPTERS.get(connector_id)
    if not mod:
        return {"ok": False, "error": "unknown connector"}
    mode = connector_mode(connector_id)
    return mod.health(mode=mode)


def adapter_invoke(connector_id: str, tool: str, args: dict, *, ticket_id: str) -> dict | None:
    mod = _ADAPTERS.get(connector_id)
    if not mod:
        return None
    mode = connector_mode(connector_id)
    if mode != "live":
        return None
    return mod.invoke(tool, args, ticket_id=ticket_id)


def adapter_test(connector_id: str) -> dict:
    if connector_id in _DIAGNOSTIC_IDS:
        rep = adapter_diagnostics(connector_id, probes=["health"])
        return {"ok": rep["totals"]["error"] == 0, **rep}
    mod = _ADAPTERS.get(connector_id)
    if not mod:
        return {"ok": False, "error": "unknown connector"}
    mode = connector_mode(connector_id)
    return mod.test(mode=mode)


def adapter_diagnostics(connector_id: str, *, probes: list[str] | None = None) -> dict[str, Any]:
    if connector_id not in _DIAGNOSTIC_IDS:
        return {
            "connector_id": connector_id,
            "error": "diagnostics_not_available",
            "totals": {"checked": 0, "ok": 0, "warn": 0, "error": 1},
            "probes": [],
        }
    mod = _ADAPTERS[connector_id]
    mode = connector_mode(connector_id)
    return mod.diagnostics(mode, probe_filter=probes)