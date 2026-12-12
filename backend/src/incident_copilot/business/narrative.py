"""Fixed assessment text used when no live model key is configured."""

from __future__ import annotations

from typing import Any

from incident_copilot.data.metros import AIRPORTS


def _rows(block: dict[str, Any]) -> list[dict[str, Any]]:
    return list(block.get("airports") or [])


def _airport_line(code: str, evidence: dict[str, Any]) -> str:
    parts: list[str] = []
    faa = next((row for row in _rows(evidence.get("faa") or {}) if row.get("code") == code), None)
    if faa:
        parts.append(faa.get("detail") or ", ".join(faa.get("events") or []) or "no FAA event")
    forecast = next((row for row in _rows(evidence.get("forecast") or {}) if row.get("code") == code), None)
    if forecast and forecast.get("available"):
        parts.append(f"forecast {forecast.get('summary')}")
    aviation = next((row for row in _rows(evidence.get("aviation") or {}) if row.get("code") == code), None)
    if aviation:
        parts.append(f"flight category {aviation.get('flight_category')}")
    return f"{code}: " + "; ".join(parts) if parts else code


def render_assessment(trip: dict[str, Any], evidence: dict[str, Any], score: dict[str, Any], question: str) -> str:
    """Mention every source that returned data, and name any source that failed."""
    risk = str(score.get("risk") or "pending").upper()
    lines = [
        f"Risk: {risk}",
        "",
        str(score.get("summary") or ""),
        "",
        (
            f"Route: {trip.get('origin')} → {trip.get('destination')} "
            f"on {trip.get('travel_date')} ({trip.get('when_text')})."
        ),
    ]
    airports = trip.get("airports") or {}
    origin = ", ".join(airports.get("origin") or [])
    destination = ", ".join(airports.get("destination") or [])
    alternate_map = airports.get("alternates") or {}
    alternates = list(alternate_map.get("origin") or []) + list(alternate_map.get("destination") or [])
    route_airports = f"Airports checked: {origin} → {destination}."
    if alternates:
        route_airports += f" Alternate: {', '.join(alternates)}."
    lines.append(route_airports)
    lines.append("This check is for the city pair and date, not a specific airline or flight number.")

    faa = evidence.get("faa") or {}
    if faa.get("ok"):
        lines.extend(["", "FAA airport status"])
        for row in _rows(faa):
            events = ", ".join(row.get("events") or []) or "none"
            lines.append(f"- {row.get('code')}: {events}. {row.get('detail')}")
        if faa.get("error"):
            lines.append(f"Partial FAA gap: {faa['error']}")

    forecast = evidence.get("forecast") or {}
    if forecast.get("ok"):
        lines.extend(["", "National Weather Service forecast"])
        for row in _rows(forecast):
            if row.get("available"):
                temp = row.get("temperature")
                temp_bit = f", {temp}°F" if temp is not None else ""
                wind = f", wind {row.get('wind')}" if row.get("wind") else ""
                lines.append(f"- {row.get('code')}: {row.get('summary')}{temp_bit}{wind}")
            else:
                lines.append(f"- {row.get('code')}: {row.get('reason') or 'forecast unavailable'}")
        if forecast.get("error"):
            lines.append(f"Partial forecast gap: {forecast['error']}")

    alerts = evidence.get("alerts") or {}
    if alerts.get("ok"):
        lines.extend(["", "NWS alerts"])
        any_alert = False
        for row in _rows(alerts):
            covering = [item for item in row.get("alerts") or [] if item.get("covers_travel_date", True)]
            if not covering:
                lines.append(f"- {row.get('code')}: no active alert covering the travel date")
                continue
            any_alert = True
            for item in covering:
                lines.append(f"- {row.get('code')}: {item.get('event')} ({item.get('severity') or 'unspecified'})")
        if not _rows(alerts):
            lines.append("- No active NWS alerts")
        if alerts.get("error"):
            lines.append(f"Partial alert gap: {alerts['error']}")
        if not any_alert and _rows(alerts):
            lines.append("No warning, watch, or advisory covers this travel date.")

    aviation = evidence.get("aviation") or {}
    if aviation.get("ok"):
        lines.extend(["", "Aviation weather"])
        for row in _rows(aviation):
            lines.append(f"- {row.get('code')} flight category: {row.get('flight_category')}")
        if aviation.get("error"):
            lines.append(f"Partial aviation-weather gap: {aviation['error']}")

    playbooks = evidence.get("playbooks") or {}
    if playbooks.get("ok") and playbooks.get("hits"):
        lines.extend(["", "Playbooks"])
        for hit in playbooks["hits"]:
            text = " ".join(str(hit.get("text") or "").split())
            lines.append(f"- {hit.get('source')}: {text[:220]}")

    missing = []
    labels = {
        "faa": "FAA airport status",
        "forecast": "National Weather Service forecast",
        "alerts": "NWS alerts",
        "aviation": "Aviation weather",
        "playbooks": "Playbooks",
    }
    for key, label in labels.items():
        block = evidence.get(key) or {}
        if not block.get("ok"):
            missing.append(f"- {label}: {block.get('error') or 'unavailable'}")
    lines.extend(["", "Missing sources"])
    lines.extend(missing or ["- none"])

    lines.extend(["", "What would change the plan"])
    cleaner = score.get("cleaner_alternate")
    worst = score.get("worst_airport")
    if score.get("risk") == "pending":
        lines.append("Wait until FAA or weather sources respond, then check the trip again.")
    elif cleaner and worst:
        lines.append(
            f"If {worst} is still the problem on departure day, use {cleaner} instead or move the travel date. "
            "Recheck the morning of travel. Airline inventory is not in this prototype."
        )
    elif score.get("risk") == "low":
        lines.append("No alternate is required from these sources. Recheck the morning of travel in case the FAA picture changes.")
    else:
        lines.append("Build extra time into the connection and recheck the morning of travel. A specific flight is not scored here.")

    asked = question.strip()
    if asked and not asked.lower().startswith("assess disruptions"):
        lines.extend(["", "Follow-up", asked])
        mentioned = []
        asked_lower = asked.lower()
        for code in evidence.get("roles") or {}:
            name = str((AIRPORTS.get(code) or {}).get("name") or "").lower()
            if code.lower() in asked_lower or (name and name in asked_lower):
                mentioned.append(_airport_line(code, evidence))
        if mentioned:
            lines.extend(f"- {line}" for line in mentioned)
        else:
            lines.append("Answered from the same FAA, weather, and playbook facts above.")
        lines.append("No airline delay was added.")

    checked = evidence.get("checked_at")
    if checked:
        lines.extend(["", f"Checked at {checked}."])
    return "\n".join(lines).strip() + "\n"
