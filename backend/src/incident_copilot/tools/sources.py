"""Keyless public feeds: FAA NAS, National Weather Service, Aviation Weather Center."""

from __future__ import annotations

import time
from datetime import date
from typing import Any

import httpx

from incident_copilot.data.metros import airport_point, icao

USER_AGENT = "RedAlphaTripDisruption/0.1 (educational prototype)"
_HEADERS = {"User-Agent": USER_AGENT, "Accept": "application/geo+json, application/json"}
_CACHE: dict[str, tuple[float, Any]] = {}
_TTL_SECONDS = 90

FAA_EVENTS_URL = "https://nasstatus.faa.gov/api/airport-events"
NWS_POINTS = "https://api.weather.gov/points/{lat},{lon}"
NWS_ALERTS = "https://api.weather.gov/alerts/active"
METAR_URL = "https://aviationweather.gov/api/data/metar"


def _client() -> httpx.Client:
    return httpx.Client(timeout=12.0, follow_redirects=True, headers=_HEADERS)


def _cached(key: str, loader):
    now = time.time()
    hit = _CACHE.get(key)
    if hit and now - hit[0] < _TTL_SECONDS:
        return hit[1]
    value = loader()
    _CACHE[key] = (now, value)
    return value


def _get_json(client: httpx.Client, url: str, params: dict[str, str] | None = None) -> Any:
    response = client.get(url, params=params)
    response.raise_for_status()
    return response.json()


def _detail(obj: Any) -> str:
    if not isinstance(obj, dict):
        return ""
    for key in ("reason", "simpleText", "text", "averageDelay", "delay", "minDelay"):
        if obj.get(key):
            return str(obj[key])[:240]
    return ""


def parse_faa_events(rows: list[dict[str, Any]], codes: list[str]) -> list[dict[str, Any]]:
    """Normalize the national FAA event feed down to the airports we asked about."""
    by_id = {str(row.get("airportId") or "").upper(): row for row in rows if isinstance(row, dict)}
    parsed: list[dict[str, Any]] = []
    for code in codes:
        row = by_id.get(code.upper())
        events: list[str] = []
        notes: list[str] = []
        if isinstance(row, dict):
            if row.get("groundStop"):
                events.append("ground stop")
                if text := _detail(row.get("groundStop")):
                    notes.append(text)
            if row.get("groundDelay"):
                events.append("ground delay")
                if text := _detail(row.get("groundDelay")):
                    notes.append(text)
            if row.get("airportClosure"):
                events.append("closure")
                if text := _detail(row.get("airportClosure")):
                    notes.append(text)
            if row.get("arrivalDelay"):
                events.append("arrival delay")
                if text := _detail(row.get("arrivalDelay")):
                    notes.append(text)
            if row.get("departureDelay"):
                events.append("departure delay")
                if text := _detail(row.get("departureDelay")):
                    notes.append(text)
            free = row.get("freeForm") if isinstance(row.get("freeForm"), dict) else {}
            text = f"{free.get('simpleText') or ''} {free.get('text') or ''}".upper()
            if text.strip():
                notes.append(str(free.get("simpleText") or free.get("text"))[:240])
            if "GROUND STOP" in text and "ground stop" not in events:
                events.append("ground stop")
            if "CLSD" in text or "CLOSED" in text:
                ga_only = " GA " in f" {text} " or "TRANSIENT" in text
                if ga_only:
                    events.append("general aviation note")
                elif "closure" not in events:
                    events.append("closure")
        if events:
            detail = "; ".join(dict.fromkeys(notes)) or ", ".join(events)
        else:
            detail = "No active ground stop, delay, or closure"
        parsed.append({"code": code.upper(), "events": events, "detail": detail[:300]})
    return parsed


def _on_travel_date(props: dict[str, Any], travel: date) -> bool:
    onset = str(props.get("onset") or "")[:10]
    ends = str(props.get("ends") or props.get("expires") or "")[:10]
    day = travel.isoformat()
    if onset and ends:
        return onset <= day <= ends
    if onset:
        return onset <= day
    if ends:
        return day <= ends
    return True


def parse_alerts(payload: dict[str, Any], travel: date) -> list[dict[str, Any]]:
    features = payload.get("features") if isinstance(payload, dict) else None
    alerts: list[dict[str, Any]] = []
    seen: set[tuple[str, str, bool]] = set()
    for feature in features or []:
        props = feature.get("properties") if isinstance(feature, dict) else None
        if not isinstance(props, dict):
            continue
        event = str(props.get("event") or "Weather alert")
        severity = str(props.get("severity") or "")
        covers = _on_travel_date(props, travel)
        key = (event, severity, covers)
        if key in seen:
            continue
        seen.add(key)
        alerts.append(
            {
                "event": event,
                "severity": severity,
                "headline": str(props.get("headline") or event)[:180],
                "covers_travel_date": covers,
            }
        )
    return alerts


def _period_covers(period: dict[str, Any], travel: date) -> bool:
    start = str(period.get("startTime") or "")[:10]
    end = str(period.get("endTime") or "")[:10] or start
    day = travel.isoformat()
    return bool(start) and start <= day <= end


def parse_forecast(payload: dict[str, Any], travel: date) -> dict[str, Any]:
    periods = ((payload.get("properties") or {}).get("periods") or []) if isinstance(payload, dict) else []
    if not periods:
        return {"available": False, "reason": "No forecast periods returned.", "summary": "", "temperature": None, "wind": ""}
    last = max(str(period.get("endTime") or "")[:10] for period in periods)
    if travel.isoformat() > last:
        return {
            "available": False,
            "reason": "Travel date is outside the 7-day forecast window.",
            "summary": "",
            "temperature": None,
            "wind": "",
        }
    matching = [period for period in periods if _period_covers(period, travel)]
    daytime = [period for period in matching if period.get("isDaytime")]
    chosen = (daytime or matching)[:2]
    if not chosen:
        return {"available": False, "reason": "No forecast period covers the travel date.", "summary": "", "temperature": None, "wind": ""}
    parts = [f"{period.get('name')}: {period.get('shortForecast')}" for period in chosen]
    first = chosen[0]
    return {
        "available": True,
        "reason": "",
        "summary": "; ".join(parts),
        "temperature": first.get("temperature"),
        "wind": str(first.get("windSpeed") or ""),
    }


def faa_airport_events(codes: list[str], client: httpx.Client | None = None) -> dict[str, Any]:
    wanted = [code.upper() for code in codes]

    def load() -> list[dict[str, Any]]:
        own = client is None
        http = client or _client()
        try:
            payload = _get_json(http, FAA_EVENTS_URL)
        finally:
            if own:
                http.close()
        if isinstance(payload, dict):
            payload = payload.get("airports") or payload.get("items") or []
        return [row for row in payload if isinstance(row, dict)] if isinstance(payload, list) else []

    try:
        rows = _cached("faa-airport-events", load)
        return {"ok": True, "error": None, "airports": parse_faa_events(rows, wanted)}
    except Exception as exc:
        return {"ok": False, "error": f"FAA NAS feed: {exc.__class__.__name__}", "airports": []}


def nws_forecast(code: str, travel_date: str, client: httpx.Client | None = None) -> dict[str, Any]:
    code = code.upper()
    try:
        point = airport_point(code)
        travel = date.fromisoformat(travel_date)
    except (ValueError, KeyError) as exc:
        return {"ok": False, "code": code, "error": str(exc), "airport": None}

    def load() -> dict[str, Any]:
        own = client is None
        http = client or _client()
        try:
            points = _get_json(http, NWS_POINTS.format(lat=f"{point['lat']:.4f}", lon=f"{point['lon']:.4f}"))
            forecast_url = (points.get("properties") or {}).get("forecast")
            if not forecast_url:
                raise RuntimeError("points response had no forecast URL")
            return _get_json(http, forecast_url)
        finally:
            if own:
                http.close()

    try:
        payload = _cached(f"nws-forecast:{code}", load)
        parsed = parse_forecast(payload, travel)
        return {"ok": True, "code": code, "error": None, "airport": {"code": code, **parsed}}
    except Exception as exc:
        return {"ok": False, "code": code, "error": f"NWS forecast: {exc.__class__.__name__}", "airport": None}


def nws_alerts(code: str, travel_date: str, client: httpx.Client | None = None) -> dict[str, Any]:
    code = code.upper()
    try:
        point = airport_point(code)
        travel = date.fromisoformat(travel_date)
    except (ValueError, KeyError) as exc:
        return {"ok": False, "code": code, "error": str(exc), "airport": None}

    def load() -> dict[str, Any]:
        own = client is None
        http = client or _client()
        try:
            return _get_json(
                http,
                NWS_ALERTS,
                {"point": f"{point['lat']:.4f},{point['lon']:.4f}"},
            )
        finally:
            if own:
                http.close()

    try:
        payload = _cached(f"nws-alerts:{code}", load)
        return {
            "ok": True,
            "code": code,
            "error": None,
            "airport": {"code": code, "alerts": parse_alerts(payload, travel)},
        }
    except Exception as exc:
        return {"ok": False, "code": code, "error": f"NWS alerts: {exc.__class__.__name__}", "airport": None}


def _flight_category(row: dict[str, Any]) -> str:
    category = str(row.get("fltCat") or row.get("flightCategory") or row.get("category") or "").upper()
    if category in {"VFR", "MVFR", "IFR", "LIFR"}:
        return category
    return "UNKNOWN"


def parse_metars(payload: Any, codes: list[str]) -> list[dict[str, Any]]:
    rows = payload if isinstance(payload, list) else []
    if isinstance(payload, dict):
        rows = payload.get("data") or payload.get("metars") or []
    by_code: dict[str, str] = {}
    for row in rows:
        if not isinstance(row, dict):
            continue
        icao_id = str(row.get("icaoId") or row.get("icao") or "").upper()
        for code in codes:
            if icao_id in {code.upper(), icao(code)}:
                by_code[code.upper()] = _flight_category(row)
    return [
        {"code": code.upper(), "flight_category": by_code.get(code.upper(), "UNKNOWN")}
        for code in codes
    ]


def aviation_weather(codes: list[str], client: httpx.Client | None = None) -> dict[str, Any]:
    wanted = [code.upper() for code in codes]
    ids = ",".join(icao(code) for code in wanted)

    def load() -> Any:
        own = client is None
        http = client or _client()
        try:
            return _get_json(http, METAR_URL, {"ids": ids, "format": "json"})
        finally:
            if own:
                http.close()

    try:
        payload = _cached(f"metar:{ids}", load)
        return {"ok": True, "error": None, "airports": parse_metars(payload, wanted)}
    except Exception as exc:
        return {"ok": False, "error": f"Aviation weather: {exc.__class__.__name__}", "airports": []}
