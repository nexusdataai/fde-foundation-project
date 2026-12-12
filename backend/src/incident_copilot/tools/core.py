"""Travel tools. HTTP and MCP connectors call these functions."""

from __future__ import annotations

from typing import Any

from incident_copilot.business.risk import score_trip
from incident_copilot.data.metros import resolve_place, resolve_when
from incident_copilot.knowledge.retrieve import retrieve
from incident_copilot.tools import sources


def _codes(airports: str | list[str]) -> list[str]:
    if isinstance(airports, str):
        return [code.strip().upper() for code in airports.split(",") if code.strip()]
    return [str(code).strip().upper() for code in airports if str(code).strip()]


def resolve_route(origin: str, destination: str, when: str) -> dict[str, Any]:
    try:
        origin_place = resolve_place(origin)
        dest_place = resolve_place(destination)
        when_text, travel_date = resolve_when(when)
    except ValueError as exc:
        return {"ok": False, "error": str(exc)}
    return {
        "ok": True,
        "error": None,
        "origin": origin_place,
        "destination": dest_place,
        "when_text": when_text,
        "travel_date": travel_date.isoformat(),
    }


def faa_airport_events(airports: str | list[str]) -> dict[str, Any]:
    return sources.faa_airport_events(_codes(airports))


def nws_forecast(airport: str, travel_date: str) -> dict[str, Any]:
    return sources.nws_forecast(airport, travel_date)


def nws_alerts(airport: str, travel_date: str) -> dict[str, Any]:
    return sources.nws_alerts(airport, travel_date)


def aviation_weather(airports: str | list[str]) -> dict[str, Any]:
    return sources.aviation_weather(_codes(airports))


def query_playbooks(query: str) -> dict[str, Any]:
    try:
        hits = retrieve(query, k=3)
    except Exception as exc:
        return {"ok": False, "error": str(exc), "hits": []}
    slim = []
    seen: set[str] = set()
    for hit in hits:
        source = str(hit.get("source") or "")
        text = str(hit.get("text") or "").strip()
        if not source or source in seen:
            continue
        if text.startswith("#") and "\n" not in text:
            continue
        seen.add(source)
        slim.append({"source": source, "text": text[:500]})
    return {"ok": True, "error": None, "hits": slim}


def score_evidence(evidence: dict[str, Any]) -> dict[str, Any]:
    return score_trip(evidence)


def call_named(name: str, **kwargs: Any) -> Any:
    fns = {
        "resolve_route": resolve_route,
        "faa_airport_events": faa_airport_events,
        "nws_forecast": nws_forecast,
        "nws_alerts": nws_alerts,
        "aviation_weather": aviation_weather,
        "query_playbooks": query_playbooks,
    }
    fn = fns.get(name)
    if not fn:
        return {"error": f"unknown tool {name}"}
    return fn(**kwargs)


def catalog() -> list[dict[str, str]]:
    return [
        {"name": "resolve_route", "desc": "Resolve two U.S. cities and a date to airports."},
        {"name": "faa_airport_events", "desc": "FAA ground stops, delays, and closures."},
        {"name": "nws_forecast", "desc": "National Weather Service forecast for an airport."},
        {"name": "nws_alerts", "desc": "Active NWS alerts at an airport."},
        {"name": "aviation_weather", "desc": "METAR flight category (VFR, MVFR, IFR, LIFR)."},
        {"name": "query_playbooks", "desc": "Search disruption playbooks."},
    ]
