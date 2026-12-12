"""Gather live sources, score the trip, then narrate from those facts only."""

from __future__ import annotations

import json
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from typing import Any

from pydantic_ai import Agent
from pydantic_ai.models.test import TestModel

from incident_copilot import llm, store
from incident_copilot.agents.prompts import TRAVEL_SYSTEM
from incident_copilot.business.narrative import render_assessment
from incident_copilot.business.risk import score_trip
from incident_copilot.config import settings
from incident_copilot.data.memory import recall, remember
from incident_copilot.tools import core


def _merge(parts: list[dict[str, Any]]) -> dict[str, Any]:
    airports = []
    errors = []
    for part in parts:
        if part.get("ok") and part.get("airport"):
            airports.append(part["airport"])
        else:
            errors.append(f"{part.get('code', '?')}: {part.get('error', 'failed')}")
    if not airports:
        return {"ok": False, "error": "; ".join(errors) or "unavailable", "airports": []}
    return {"ok": True, "error": "; ".join(errors) or None, "airports": airports}


def _roles(trip: dict[str, Any]) -> dict[str, dict[str, str]]:
    airports = trip.get("airports") or {}
    roles: dict[str, dict[str, str]] = {}
    for code in airports.get("origin") or []:
        roles[code] = {"role": "primary", "end": "origin"}
    for code in airports.get("destination") or []:
        roles[code] = {"role": "primary", "end": "destination"}
    alternates = airports.get("alternates") or {}
    for code in alternates.get("origin") or []:
        roles.setdefault(code, {"role": "alternate", "end": "origin"})
    for code in alternates.get("destination") or []:
        roles.setdefault(code, {"role": "alternate", "end": "destination"})
    return roles


def gather(trip: dict[str, Any]) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    """Call every travel tool before the model speaks. One failure does not stop the others."""
    roles = _roles(trip)
    codes = list(roles)
    travel_date = str(trip.get("travel_date") or "")
    query = f"airport weather disruption alternate {trip.get('origin')} {trip.get('destination')}"
    trace: list[dict[str, Any]] = []

    def finish(name: str, args: dict[str, Any], result: dict[str, Any]) -> dict[str, Any]:
        trace.append({"tool": name, "connection": "api", "args": args, "ok": bool(result.get("ok"))})
        return result

    with ThreadPoolExecutor(max_workers=12) as pool:
        jobs: list[tuple[str, dict[str, Any], Any]] = [
            ("faa_airport_events", {"airports": codes}, pool.submit(core.faa_airport_events, codes)),
            ("aviation_weather", {"airports": codes}, pool.submit(core.aviation_weather, codes)),
            ("query_playbooks", {"query": query}, pool.submit(core.query_playbooks, query)),
        ]
        forecast_jobs = [
            (code, pool.submit(core.nws_forecast, code, travel_date))
            for code in codes
        ]
        alert_jobs = [
            (code, pool.submit(core.nws_alerts, code, travel_date))
            for code in codes
        ]
        faa = finish("faa_airport_events", {"airports": codes}, jobs[0][2].result())
        aviation = finish("aviation_weather", {"airports": codes}, jobs[1][2].result())
        playbooks = finish("query_playbooks", {"query": query}, jobs[2][2].result())
        forecasts = [
            finish("nws_forecast", {"airport": code, "travel_date": travel_date}, future.result())
            for code, future in forecast_jobs
        ]
        alerts = [
            finish("nws_alerts", {"airport": code, "travel_date": travel_date}, future.result())
            for code, future in alert_jobs
        ]

    route = finish(
        "resolve_route",
        {"origin": trip.get("origin"), "destination": trip.get("destination"), "when": trip.get("when_text")},
        core.resolve_route(str(trip.get("origin")), str(trip.get("destination")), str(trip.get("when_text"))),
    )
    evidence = {
        "roles": roles,
        "route": route,
        "faa": faa,
        "forecast": _merge(forecasts),
        "alerts": _merge(alerts),
        "aviation": aviation,
        "playbooks": playbooks,
        "checked_at": datetime.now(timezone.utc).replace(microsecond=0).isoformat(),
    }
    return evidence, trace


def _facts(trip: dict[str, Any], evidence: dict[str, Any], score: dict[str, Any], question: str) -> str:
    memory = recall(str(trip.get("id")))
    return "\n".join(
        [
            "Scored risk (do not change this): " + json.dumps(score),
            "Trip: " + json.dumps({k: trip.get(k) for k in ("id", "origin", "destination", "travel_date", "when_text", "airports")}),
            "Evidence: " + json.dumps({k: evidence.get(k) for k in ("faa", "forecast", "alerts", "aviation", "playbooks")}),
            "Recent thread notes:\n" + ("\n".join(memory[:5]) or "(none)"),
            f"Traveler question: {question}",
        ]
    )


def _live_model(model_id: str) -> str | None:
    if model_id == "claude" and settings.anthropic_api_key:
        return "anthropic:claude-3-5-haiku-latest"
    if model_id == "gpt" and settings.openai_api_key:
        return "openai:gpt-4o-mini"
    return None


def narrate(model: str, facts: str) -> tuple[str, str] | None:
    """Pydantic AI narrative. Returns None when there is no key or the call fails.

    TestModel is never used. A failed live call falls back to the httpx client in llm.py,
    which itself only runs when a key is set.
    """
    resolved = _live_model(model)
    if not resolved:
        return None
    agent = Agent(TestModel(), system_prompt=TRAVEL_SYSTEM, output_type=str)
    try:
        result = agent.run_sync(facts, model=resolved)
        text = result.output
        if isinstance(text, str) and text.strip():
            return text.strip(), "pydantic-ai"
    except Exception:
        pass
    try:
        text = llm.complete(model, facts, TRAVEL_SYSTEM)
    except Exception:
        return None
    if not text.strip() or "mock — add an API key" in text:
        return None
    return text.strip(), model


def _citations(evidence: dict[str, Any]) -> list[str]:
    citations = []
    if (evidence.get("faa") or {}).get("ok"):
        citations.append("FAA NAS airport events")
    if (evidence.get("forecast") or {}).get("ok") or (evidence.get("alerts") or {}).get("ok"):
        citations.append("National Weather Service")
    if (evidence.get("aviation") or {}).get("ok"):
        citations.append("Aviation Weather Center")
    for hit in (evidence.get("playbooks") or {}).get("hits") or []:
        source = hit.get("source")
        if source and source not in citations:
            citations.append(source)
    return citations


def answer_trip(ticket_id: str, question: str, model: str) -> dict[str, Any]:
    trip = store.get_ticket(ticket_id)
    if not trip:
        return {
            "answer": f"No trip {ticket_id}.",
            "citations": [],
            "tools": [],
            "agent_mode": "template",
            "model_used": "template",
            "risk": "pending",
            "evidence": None,
        }
    evidence, trace = gather(trip)
    score = score_trip(evidence)
    store.set_assessment(ticket_id, risk=score["risk"], summary=score["summary"], evidence=evidence)
    template = render_assessment(trip, evidence, score, question)
    facts = _facts(trip, evidence, score, question)
    written = narrate(model, facts)
    if written:
        prose, model_used = written
        answer = f"Risk: {str(score['risk']).upper()}\n\n{prose}\n"
        mode = "pydantic-ai" if model_used == "pydantic-ai" else "live-model"
    else:
        answer = template
        model_used = "template"
        mode = "template"
    remember(ticket_id, f"Q: {question}\nA: {answer[:400]}")
    return {
        "answer": answer,
        "citations": _citations(evidence),
        "tools": trace,
        "agent_mode": mode,
        "model_used": model_used,
        "risk": score["risk"],
        "evidence": evidence,
    }
