"""Deterministic trip risk. The model may explain this score. It does not choose it."""

from __future__ import annotations

from typing import Any

RANK = {"pending": 0, "low": 1, "moderate": 2, "high": 3}
_HIGH_EVENTS = {"ground stop", "closure"}
_MOD_EVENTS = {"ground delay", "arrival delay", "departure delay"}
_SIGNAL_SOURCES = ("faa", "alerts", "aviation")


def alert_level(event: str, severity: str) -> str:
    blob = f"{event} {severity}".lower()
    if "warning" in blob or severity.lower() in {"severe", "extreme"}:
        return "high"
    if "watch" in blob or "advisory" in blob:
        return "moderate"
    return "low"


def _worse(a: str, b: str) -> str:
    return a if RANK[a] >= RANK[b] else b


def _by_code(block: dict[str, Any], code: str) -> dict[str, Any] | None:
    for row in block.get("airports") or []:
        if row.get("code") == code:
            return row
    return None


def _airport_level(code: str, evidence: dict[str, Any]) -> tuple[str, list[str]]:
    level = "low"
    reasons: list[str] = []
    faa = evidence.get("faa") or {}
    if faa.get("ok"):
        row = _by_code(faa, code) or {}
        for event in row.get("events") or []:
            if event in _HIGH_EVENTS:
                level = _worse(level, "high")
                reasons.append(event)
            elif event in _MOD_EVENTS:
                level = _worse(level, "moderate")
                reasons.append(event)
    alerts = evidence.get("alerts") or {}
    if alerts.get("ok"):
        row = _by_code(alerts, code) or {}
        for alert in row.get("alerts") or []:
            if not alert.get("covers_travel_date", True):
                continue
            ranked = alert_level(str(alert.get("event") or ""), str(alert.get("severity") or ""))
            if ranked != "low":
                level = _worse(level, ranked)
                reasons.append(str(alert.get("event") or "weather alert"))
    aviation = evidence.get("aviation") or {}
    if aviation.get("ok"):
        row = _by_code(aviation, code) or {}
        category = str(row.get("flight_category") or "UNKNOWN").upper()
        if category in {"IFR", "LIFR"}:
            level = _worse(level, "moderate")
            reasons.append(category)
    return level, reasons


def _summary(risk: str, phrases: list[str], cleaner: str | None) -> str:
    if risk == "pending":
        return "Sources were unavailable, so this trip is not scored."
    if risk == "low" or not phrases:
        return "Low — no ground stop, closure, weather warning, or IFR conditions at the airports checked."
    line = f"{risk.capitalize()} — {'; '.join(dict.fromkeys(phrases))}."
    if cleaner:
        line += f" {cleaner} is a cleaner alternate."
    return line


def score_trip(evidence: dict[str, Any]) -> dict[str, Any]:
    """Score primaries. A strictly better airport is called out as a cleaner alternate."""
    roles: dict[str, dict[str, str]] = evidence.get("roles") or {}
    if not roles or not any((evidence.get(name) or {}).get("ok") for name in _SIGNAL_SOURCES):
        return {
            "risk": "pending",
            "worst_airport": None,
            "cleaner_alternate": None,
            "by_airport": {},
            "drivers": [],
            "summary": _summary("pending", [], None),
        }

    by_airport: dict[str, str] = {}
    reasons_at: dict[str, list[str]] = {}
    for code in roles:
        level, reasons = _airport_level(code, evidence)
        by_airport[code] = level
        reasons_at[code] = reasons

    primaries = [code for code, role in roles.items() if role.get("role") == "primary"] or list(roles)
    worst = max(primaries, key=lambda code: (RANK[by_airport[code]], code))
    risk = by_airport[worst]
    candidates = [code for code, level in by_airport.items() if code != worst and RANK[level] < RANK[risk]]
    worst_end = roles.get(worst, {}).get("end")
    pool = [code for code in candidates if roles.get(code, {}).get("end") == worst_end]
    pool.sort(key=lambda code: (0 if roles.get(code, {}).get("role") == "alternate" else 1, RANK[by_airport[code]], code))
    cleaner = pool[0] if pool else None
    phrases = [
        f"{reason} at {code}"
        for code in primaries
        if by_airport[code] == risk and risk not in {"low", "pending"}
        for reason in reasons_at.get(code) or []
    ]
    drivers = [f"{code}: {', '.join(reasons_at[code])}" for code in roles if reasons_at.get(code)]
    return {
        "risk": risk,
        "worst_airport": worst,
        "cleaner_alternate": cleaner,
        "by_airport": by_airport,
        "drivers": drivers,
        "summary": _summary(risk, phrases, cleaner),
    }
