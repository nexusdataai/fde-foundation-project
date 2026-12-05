"""HTTP tool connector — Chapter 3 API path (OpenAPI-style internal routes)."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter
from pydantic import BaseModel, Field

from incident_copilot.tools import core

router = APIRouter(prefix="/v1/tools-api", tags=["tools-api"])


class LookupUserIn(BaseModel):
    assignee: str


class TicketIn(BaseModel):
    ticket_id: str


class RunbookQueryIn(BaseModel):
    query: str = Field(min_length=1)


class ChangeIn(BaseModel):
    ticket_id: str
    summary: str


@router.get("/catalog")
def catalog() -> list[dict[str, str]]:
    return core.catalog()


@router.post("/lookup_user")
def lookup_user(body: LookupUserIn) -> dict[str, Any]:
    return core.lookup_user(body.assignee)


@router.post("/get_process_info")
def get_process_info(body: TicketIn) -> dict[str, Any]:
    return core.get_process_info(body.ticket_id)


@router.post("/query_runbooks")
def query_runbooks(body: RunbookQueryIn) -> dict[str, Any]:
    return core.query_runbooks(body.query)


@router.post("/create_change_request")
def create_change_request(body: ChangeIn) -> dict[str, Any]:
    return core.create_change_request(body.ticket_id, body.summary)