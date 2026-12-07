"""Chapter 1 prompt overrides persisted on disk (lab pod / local dev)."""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any

from incident_copilot.agents import prompts

FIELD_KEYS = ("role", "context", "domain_knowledge", "few_shot", "behavior")
MAX_FIELD_LEN = 12_000


def settings_path() -> Path:
    return Path(os.environ.get("CH1_PROMPT_SETTINGS_PATH", "/workspace/.incident-copilot/ch1-prompt.json"))


def _repo_defaults() -> dict[str, str]:
    return {
        "role": prompts.CH1_ROLE,
        "context": "",
        "domain_knowledge": prompts.CH1_DOMAIN_KNOWLEDGE,
        "few_shot": prompts.CH1_FEW_SHOT,
        "behavior": prompts.CH1_BEHAVIOR,
    }


def get_overrides() -> dict[str, str | None]:
    """Saved overrides only (empty dict if no file)."""
    path = settings_path()
    if not path.is_file():
        return {}
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, OSError):
        return {}
    if not isinstance(raw, dict):
        return {}
    out: dict[str, str | None] = {}
    for key in FIELD_KEYS:
        val = raw.get(key)
        if val is None:
            continue
        if isinstance(val, str) and val.strip():
            out[key] = val
    return out


def effective_fields() -> dict[str, str]:
    defaults = _repo_defaults()
    overrides = get_overrides()
    return {key: overrides.get(key) or defaults[key] for key in FIELD_KEYS}


def effective_context(ticket: dict[str, Any]) -> str:
    """Context (B): saved override or ticket fields for this turn."""
    overrides = get_overrides()
    if overrides.get("context"):
        return str(overrides["context"])
    return prompts.ch1_context_body(ticket)


def context_source() -> str:
    return "override" if get_overrides().get("context") else "ticket"


def field_sources() -> dict[str, str]:
    overrides = get_overrides()
    sources: dict[str, str] = {}
    for key in FIELD_KEYS:
        if key == "context":
            sources[key] = context_source()
        else:
            sources[key] = "override" if key in overrides else "repo"
    return sources


def get_settings_payload(ticket: dict[str, Any] | None = None) -> dict[str, Any]:
    defaults = _repo_defaults()
    overrides = get_overrides()
    effective = effective_fields()
    if ticket is not None:
        effective = {**effective, "context": effective_context(ticket)}
    payload: dict[str, Any] = {
        "fields": FIELD_KEYS,
        "defaults": defaults,
        "overrides": {k: overrides.get(k) for k in FIELD_KEYS},
        "effective": effective,
        "sources": field_sources(),
        "path": str(settings_path()),
    }
    if ticket is not None:
        payload["context_from_ticket"] = prompts.ch1_context_body(ticket)
    return payload


def _validate_body(body: dict[str, Any]) -> dict[str, str]:
    out: dict[str, str] = {}
    for key in FIELD_KEYS:
        if key not in body:
            continue
        val = body[key]
        if val is None:
            continue
        if not isinstance(val, str):
            raise ValueError(f"{key} must be a string or null")
        if len(val) > MAX_FIELD_LEN:
            raise ValueError(f"{key} exceeds {MAX_FIELD_LEN} characters")
        if val.strip():
            out[key] = val
    return out


def save_overrides(body: dict[str, Any], ticket: dict[str, Any] | None = None) -> dict[str, Any]:
    """Merge body into saved overrides; null clears a field override."""
    path = settings_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    defaults = _repo_defaults()
    current = get_overrides()
    ticket_ctx = prompts.ch1_context_body(ticket) if ticket else ""
    for key in FIELD_KEYS:
        if key not in body:
            continue
        val = body[key]
        if val is None or (isinstance(val, str) and not val.strip()):
            current.pop(key, None)
        elif isinstance(val, str):
            if len(val) > MAX_FIELD_LEN:
                raise ValueError(f"{key} exceeds {MAX_FIELD_LEN} characters")
            if key == "context" and ticket_ctx and val.strip() == ticket_ctx.strip():
                current.pop(key, None)
            elif val == defaults[key]:
                current.pop(key, None)
            else:
                current[key] = val
    if current:
        path.write_text(json.dumps(current, indent=2), encoding="utf-8")
    elif path.is_file():
        path.unlink()
    return get_settings_payload(ticket)


def clear_overrides(fields: list[str] | None = None, ticket: dict[str, Any] | None = None) -> dict[str, Any]:
    if fields is None:
        path = settings_path()
        if path.is_file():
            path.unlink()
        return get_settings_payload(ticket)
    body = {k: None for k in fields if k in FIELD_KEYS}
    return save_overrides(body, ticket=ticket)