"""Chapter 4 — Pydantic validation, one repair pass, then fail closed."""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field, ValidationError


class ToolRouteArgs(BaseModel):
    origin: str = Field(min_length=2, max_length=80)
    destination: str = Field(min_length=2, max_length=80)
    when: str = Field(min_length=2, max_length=40)


class ToolAirportsArgs(BaseModel):
    airports: str = Field(min_length=3, max_length=80)


class ToolForecastArgs(BaseModel):
    airport: str = Field(min_length=3, max_length=4)
    travel_date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")


class ToolPlaybookArgs(BaseModel):
    query: str = Field(min_length=1, max_length=500)


TOOL_ARG_MODELS: dict[str, type[BaseModel]] = {
    "resolve_route": ToolRouteArgs,
    "faa_airport_events": ToolAirportsArgs,
    "nws_forecast": ToolForecastArgs,
    "nws_alerts": ToolForecastArgs,
    "aviation_weather": ToolAirportsArgs,
    "query_playbooks": ToolPlaybookArgs,
}


def validate_tool_args(name: str, args: dict[str, Any]) -> tuple[dict[str, Any] | None, list[str]]:
    model = TOOL_ARG_MODELS.get(name)
    if not model:
        return None, [f"unknown tool {name}"]
    try:
        parsed = model.model_validate(args)
        return parsed.model_dump(), []
    except ValidationError as exc:
        return None, [e["msg"] for e in exc.errors()]


def repair_tool_args(name: str, args: dict[str, Any]) -> tuple[dict[str, Any] | None, list[str]]:
    """Trim strings and coerce ticket_id before a second validation attempt."""
    repaired = dict(args or {})
    for key in list(repaired.keys()):
        val = repaired[key]
        if isinstance(val, str):
            repaired[key] = val.strip()
    if "airport" in repaired:
        repaired["airport"] = str(repaired["airport"]).upper()
    return validate_tool_args(name, repaired)


def parse_or_repair_tool_args(name: str, args: dict[str, Any]) -> dict[str, Any]:
    """Fail closed after one repair attempt."""
    parsed, errs = validate_tool_args(name, args)
    if parsed is not None:
        return {"ok": True, "args": parsed, "errors": []}
    repaired, errs2 = repair_tool_args(name, args)
    if repaired is not None:
        return {"ok": True, "args": repaired, "errors": [], "repaired": True}
    return {"ok": False, "args": None, "errors": errs2 or errs}