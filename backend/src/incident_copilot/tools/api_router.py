"""HTTP tool connector for the travel assessment tools."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter
from pydantic import BaseModel, Field

from incident_copilot.tools import core

router = APIRouter(prefix="/v1/tools-api", tags=["tools-api"])


class RouteIn(BaseModel):
    origin: str = Field(min_length=2)
    destination: str = Field(min_length=2)
    when: str = Field(min_length=2)


class AirportsIn(BaseModel):
    airports: str = Field(min_length=3)


class ForecastIn(BaseModel):
    airport: str = Field(min_length=3, max_length=4)
    travel_date: str


class AlertIn(BaseModel):
    airport: str = Field(min_length=3, max_length=4)
    travel_date: str


class PlaybookIn(BaseModel):
    query: str = Field(min_length=1)


@router.get("/catalog")
def catalog() -> list[dict[str, str]]:
    return core.catalog()


@router.post("/resolve_route")
def resolve_route(body: RouteIn) -> dict[str, Any]:
    return core.resolve_route(body.origin, body.destination, body.when)


@router.post("/faa_airport_events")
def faa_airport_events(body: AirportsIn) -> dict[str, Any]:
    return core.faa_airport_events(body.airports)


@router.post("/nws_forecast")
def nws_forecast(body: ForecastIn) -> dict[str, Any]:
    return core.nws_forecast(body.airport, body.travel_date)


@router.post("/nws_alerts")
def nws_alerts(body: AlertIn) -> dict[str, Any]:
    return core.nws_alerts(body.airport, body.travel_date)


@router.post("/aviation_weather")
def aviation_weather(body: AirportsIn) -> dict[str, Any]:
    return core.aviation_weather(body.airports)


@router.post("/query_playbooks")
def query_playbooks(body: PlaybookIn) -> dict[str, Any]:
    return core.query_playbooks(body.query)
