"""Chapter 4 — Pydantic validation, one repair pass, then fail closed."""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field, ValidationError, field_validator


class ToolLookupUserArgs(BaseModel):
    assignee: str = Field(min_length=1, max_length=64)


class ToolTicketArgs(BaseModel):
    ticket_id: str = Field(pattern=r"^INC-\d{4}$")


class ToolRunbookQueryArgs(BaseModel):
    query: str = Field(min_length=1, max_length=500)


class ToolChangeArgs(BaseModel):
    ticket_id: str = Field(pattern=r"^INC-\d{4}$")
    summary: str = Field(min_length=8, max_length=2000)

    @field_validator("summary")
    @classmethod
    def summary_not_blank(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("summary must not be blank")
        return v.strip()


TOOL_ARG_MODELS: dict[str, type[BaseModel]] = {
    "lookup_user": ToolLookupUserArgs,
    "get_process_info": ToolTicketArgs,
    "query_runbooks": ToolRunbookQueryArgs,
    "create_change_request": ToolChangeArgs,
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
    if name in ("get_process_info", "create_change_request") and "ticket_id" in repaired:
        tid = str(repaired["ticket_id"]).upper()
        if tid.startswith("INC") and "-" not in tid[3:]:
            repaired["ticket_id"] = f"INC-{tid[3:]}"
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