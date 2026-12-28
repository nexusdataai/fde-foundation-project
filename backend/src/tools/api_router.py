"""HTTP tool connector — Chapter 3 API path (OpenAPI-style internal routes)."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter
from pydantic import BaseModel, Field

from tools import core

router = APIRouter(prefix="/v1/tools-api", tags=["tools-api"])


class LookupUserIn(BaseModel):
    assignee: str


class TicketIn(BaseModel):
    ticket_id: str


class UpdateTicketIn(BaseModel):
    ticket_id: str
    work_note: str | None = None
    status: str | None = None
    severity: str | None = None
    assignee: str | None = None


class MessageIn(BaseModel):
    ticket_id: str
    message: str = Field(min_length=1)


class SearchIn(BaseModel):
    query: str = Field(min_length=1)
    limit: int = 5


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


@router.post("/create_change_request")
def create_change_request(body: ChangeIn) -> dict[str, Any]:
    return core.create_change_request(body.ticket_id, body.summary)


@router.post("/update_ticket")
def update_ticket(body: UpdateTicketIn) -> dict[str, Any]:
    return core.update_ticket(
        body.ticket_id,
        work_note=body.work_note,
        status=body.status,
        severity=body.severity,
        assignee=body.assignee,
    )


@router.post("/get_crm_context")
def get_crm_context(body: TicketIn) -> dict[str, Any]:
    return core.get_crm_context(body.ticket_id)


@router.post("/get_collaboration_context")
def get_collaboration_context(body: TicketIn) -> dict[str, Any]:
    return core.get_collaboration_context(body.ticket_id)


@router.post("/post_collaboration_update")
def post_collaboration_update(body: MessageIn) -> dict[str, Any]:
    return core.post_collaboration_update(body.ticket_id, body.message)


@router.post("/search_similar_incidents")
def search_similar_incidents(body: SearchIn) -> dict[str, Any]:
    return core.search_similar_incidents(body.query, limit=body.limit)