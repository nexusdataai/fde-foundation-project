"""Chapter 4 — Pydantic Logfire instrumentation."""

from __future__ import annotations

from typing import TYPE_CHECKING

from incident_copilot.config import settings

if TYPE_CHECKING:
    from fastapi import FastAPI


def setup_logfire(app: FastAPI) -> None:
    try:
        import logfire
    except ImportError:
        return

    if settings.logfire_token:
        logfire.configure(token=settings.logfire_token, service_name="incident-copilot")
    else:
        logfire.configure(send_to_logfire=False, service_name="incident-copilot")

    logfire.instrument_fastapi(app)
    try:
        logfire.instrument_pydantic_ai()
    except Exception:
        pass