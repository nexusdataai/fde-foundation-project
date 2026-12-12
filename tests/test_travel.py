"""Offline checks for route resolution, risk rules, and the no-key assessment."""

from __future__ import annotations

from datetime import date, timedelta

import pytest

from incident_copilot.agents import assess
from incident_copilot.business.narrative import render_assessment
from incident_copilot.business.risk import score_trip
from incident_copilot.data.metros import resolve_place, resolve_when
from incident_copilot.tools.sources import parse_alerts, parse_faa_events, parse_forecast
from incident_copilot import store


def test_new_york_and_san_francisco_airports():
    nyc = resolve_place("New York, NY")
    sfo = resolve_place("San Francisco")
    assert nyc["airports"] == ["EWR", "JFK", "LGA"]
    assert sfo["airports"] == ["SFO"]
    assert sfo["alternates"] == ["OAK"]


def test_unknown_city_is_an_error():
    with pytest.raises(ValueError, match="Paris"):
        resolve_place("Paris")


def test_tomorrow_and_weekday():
    today = date(2026, 12, 13)
    label, resolved = resolve_when("tomorrow", today=today)
    assert label == "tomorrow"
    assert resolved == date(2026, 12, 14)
    assert resolve_when("friday", today=today)[1] == date(2026, 12, 18)
    assert resolve_when("in 3 days", today=today)[1] == today + timedelta(days=3)
    with pytest.raises(ValueError):
        resolve_when("next week", today=today)


def test_create_trip_uses_metro_table():
    trip = store.create_trip("New York", "San Francisco", "tomorrow")
    assert trip["id"].startswith("TRP-")
    assert trip["risk"] == "pending"
    assert trip["airports"]["origin"] == ["EWR", "JFK", "LGA"]
    assert trip["airports"]["alternates"]["destination"] == ["OAK"]
    assert trip["travel_date"] == (date.today() + timedelta(days=1)).isoformat()


def _evidence(faa_events: dict[str, list[str]], categories: dict[str, str], alerts: dict[str, list[dict]]) -> dict:
    roles = {
        "LGA": {"role": "primary", "end": "origin"},
        "JFK": {"role": "primary", "end": "origin"},
        "EWR": {"role": "primary", "end": "origin"},
        "SFO": {"role": "primary", "end": "destination"},
        "OAK": {"role": "alternate", "end": "destination"},
    }
    codes = list(roles)
    return {
        "roles": roles,
        "faa": {
            "ok": True,
            "error": None,
            "airports": [{"code": code, "events": faa_events.get(code, []), "detail": ""} for code in codes],
        },
        "forecast": {"ok": True, "error": None, "airports": []},
        "alerts": {
            "ok": True,
            "error": None,
            "airports": [{"code": code, "alerts": alerts.get(code, [])} for code in codes],
        },
        "aviation": {
            "ok": True,
            "error": None,
            "airports": [{"code": code, "flight_category": categories.get(code, "VFR")} for code in codes],
        },
    }


def test_closure_names_a_cleaner_airport_on_the_same_end():
    scored = score_trip(
        _evidence(
            {"LGA": ["closure"], "EWR": ["ground delay"]},
            {},
            {},
        )
    )
    assert scored["risk"] == "high"
    assert scored["worst_airport"] == "LGA"
    assert scored["cleaner_alternate"] == "JFK"
    assert "cleaner alternate" in scored["summary"]


def test_alternate_is_not_taken_from_the_other_city():
    destination_only = score_trip(_evidence({}, {"SFO": "IFR"}, {}))
    assert destination_only["worst_airport"] == "SFO"
    assert destination_only["cleaner_alternate"] == "OAK"
    both_ends = score_trip(_evidence({}, {"SFO": "IFR", "OAK": "IFR"}, {}))
    assert both_ends["cleaner_alternate"] is None
    assert "JFK" not in both_ends["summary"]


def test_ifr_is_moderate_and_clear_is_low():
    assert score_trip(_evidence({"SFO": []}, {"SFO": "IFR"}, {}))["risk"] == "moderate"
    assert score_trip(_evidence({}, {}, {}))["risk"] == "low"
    warning = [{"event": "Winter Storm Warning", "severity": "Severe", "covers_travel_date": True}]
    assert score_trip(_evidence({}, {}, {"EWR": warning}))["risk"] == "high"
    watch = [{"event": "Wind Advisory", "severity": "Minor", "covers_travel_date": True}]
    assert score_trip(_evidence({}, {}, {"JFK": watch}))["risk"] == "moderate"


def test_failed_sources_stay_pending():
    evidence = _evidence({}, {}, {})
    for name in ("faa", "alerts", "aviation"):
        evidence[name] = {"ok": False, "error": "down", "airports": []}
    assert score_trip(evidence)["risk"] == "pending"


def test_faa_parser_and_forecast_window():
    rows = parse_faa_events(
        [{"airportId": "LGA", "groundStop": {"reason": "weather"}, "groundDelay": None, "airportClosure": None}],
        ["LGA", "JFK"],
    )
    by_code = {row["code"]: row["events"] for row in rows}
    assert "ground stop" in by_code["LGA"]
    assert by_code["JFK"] == []
    outside = parse_forecast(
        {"properties": {"periods": [{"startTime": "2026-12-13T06:00:00-05:00", "endTime": "2026-12-13T18:00:00-05:00", "isDaytime": True, "shortForecast": "Sunny", "name": "Today"}]}},
        date(2026, 12, 20),
    )
    assert outside["available"] is False
    assert "7-day" in outside["reason"]
    alerts = parse_alerts(
        {
            "features": [
                {"properties": {"event": "Winter Storm Warning", "severity": "Severe", "onset": "2026-12-01T00:00:00Z", "ends": "2026-12-02T00:00:00Z"}},
                {"properties": {"event": "Wind Advisory", "severity": "Minor", "onset": "2026-12-14T00:00:00Z", "ends": "2026-12-15T00:00:00Z"}},
            ]
        },
        date(2026, 12, 14),
    )
    covering = [item["event"] for item in alerts if item["covers_travel_date"]]
    assert covering == ["Wind Advisory"]


def test_template_includes_every_returned_source_and_names_gaps():
    trip = {
        "origin": "New York",
        "destination": "San Francisco",
        "travel_date": "2026-12-14",
        "when_text": "tomorrow",
        "airports": {"origin": ["EWR"], "destination": ["SFO"], "alternates": {"origin": [], "destination": ["OAK"]}},
    }
    evidence = {
        "roles": {"EWR": {"role": "primary", "end": "origin"}, "SFO": {"role": "primary", "end": "destination"}},
        "faa": {"ok": False, "error": "FAA NAS feed: Timeout", "airports": []},
        "forecast": {
            "ok": True,
            "error": None,
            "airports": [{"code": "EWR", "available": True, "summary": "Sunny", "temperature": 40, "wind": "5 mph"}],
        },
        "alerts": {"ok": True, "error": None, "airports": [{"code": "EWR", "alerts": []}]},
        "aviation": {"ok": True, "error": None, "airports": [{"code": "SFO", "flight_category": "VFR"}]},
        "playbooks": {"ok": True, "error": None, "hits": [{"source": "ground-stop.md", "text": "A ground stop means departures are held."}]},
        "checked_at": "2026-12-13T00:00:00+00:00",
    }
    score = {"risk": "low", "summary": "Low — clear.", "cleaner_alternate": None, "worst_airport": "SFO"}
    text = render_assessment(trip, evidence, score, "Assess disruptions for this trip")
    assert "National Weather Service forecast" in text
    assert "NWS alerts" in text
    assert "flight category" in text
    assert "ground-stop.md" in text
    assert "FAA NAS feed: Timeout" in text
    assert "FAA airport status\n" not in text
    follow = render_assessment(trip, evidence, score, "What if I use Newark instead?")
    assert "Follow-up" in follow
    assert "EWR:" in follow


def test_no_key_template_does_not_use_the_mock_model(monkeypatch):
    monkeypatch.setattr(assess.settings, "anthropic_api_key", "")
    monkeypatch.setattr(assess.settings, "openai_api_key", "")

    def fake_faa(airports):
        codes = airports if isinstance(airports, list) else []
        return {
            "ok": True,
            "error": None,
            "airports": [{"code": code, "events": [], "detail": "No active ground stop, delay, or closure"} for code in codes],
        }

    def fake_forecast(airport, travel_date):
        return {
            "ok": True,
            "code": airport,
            "error": None,
            "airport": {"code": airport, "available": True, "summary": "Clear", "temperature": 55, "wind": "8 mph", "reason": ""},
        }

    def fake_alerts(airport, travel_date):
        return {"ok": True, "code": airport, "error": None, "airport": {"code": airport, "alerts": []}}

    def fake_aviation(airports):
        codes = airports if isinstance(airports, list) else []
        return {"ok": True, "error": None, "airports": [{"code": code, "flight_category": "VFR"} for code in codes]}

    monkeypatch.setattr(assess.core, "faa_airport_events", fake_faa)
    monkeypatch.setattr(assess.core, "nws_forecast", fake_forecast)
    monkeypatch.setattr(assess.core, "nws_alerts", fake_alerts)
    monkeypatch.setattr(assess.core, "aviation_weather", fake_aviation)
    monkeypatch.setattr(
        assess.core,
        "query_playbooks",
        lambda query: {"ok": True, "error": None, "hits": [{"source": "low-ceiling.md", "text": "IFR means a low ceiling."}]},
    )

    out = assess.answer_trip("TRP-1001", "Assess disruptions for this trip", "claude")
    assert out["model_used"] == "template"
    assert "FAA airport status" in out["answer"]
    assert "National Weather Service forecast" in out["answer"]
    assert "NWS alerts" in out["answer"]
    assert "flight category" in out["answer"]
    assert "low-ceiling.md" in out["answer"]
    assert "production incident" not in out["answer"].lower()
    assert "mock" not in out["answer"].lower()
    saved = store.get_ticket("TRP-1001")
    assert saved is not None
    assert saved["risk"] == "low"
