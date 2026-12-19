"""Runtime LLM API keys and model IDs (lab UI + optional env)."""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any

from incident_copilot.config import settings

DEFAULT_ANTHROPIC_MODEL = "claude-3-5-haiku-latest"
DEFAULT_OPENAI_MODEL = "gpt-4o-mini"


def settings_path() -> Path:
    return Path(os.environ.get("LLM_SETTINGS_PATH", "/workspace/.incident-copilot/llm-settings.json"))


def _read_file() -> dict[str, str]:
    path = settings_path()
    if not path.is_file():
        return {}
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, OSError):
        return {}
    if not isinstance(raw, dict):
        return {}
    out: dict[str, str] = {}
    for key in (
        "anthropic_api_key",
        "openai_api_key",
        "anthropic_model",
        "openai_model",
    ):
        val = raw.get(key)
        if isinstance(val, str) and val.strip():
            out[key] = val.strip()
    return out


def mask_secret(value: str) -> str:
    v = value.strip()
    if len(v) <= 8:
        return "••••••••" if v else ""
    return f"{v[:3]}…{v[-4:]}"


def anthropic_api_key() -> str:
    if settings.anthropic_api_key.strip():
        return settings.anthropic_api_key.strip()
    return _read_file().get("anthropic_api_key", "")


def openai_api_key() -> str:
    if settings.openai_api_key.strip():
        return settings.openai_api_key.strip()
    return _read_file().get("openai_api_key", "")


def anthropic_model() -> str:
    return _read_file().get("anthropic_model") or DEFAULT_ANTHROPIC_MODEL


def openai_model() -> str:
    return _read_file().get("openai_model") or DEFAULT_OPENAI_MODEL


def key_source(provider: str) -> str:
    if provider == "anthropic":
        return "env" if settings.anthropic_api_key.strip() else ("file" if _read_file().get("anthropic_api_key") else "none")
    if provider == "openai":
        return "env" if settings.openai_api_key.strip() else ("file" if _read_file().get("openai_api_key") else "none")
    return "none"


def get_settings_payload() -> dict[str, Any]:
    stored = _read_file()
    return {
        "path": str(settings_path()),
        "anthropic": {
            "configured": bool(anthropic_api_key()),
            "masked_key": mask_secret(anthropic_api_key()) if anthropic_api_key() else "",
            "model": anthropic_model(),
            "default_model": DEFAULT_ANTHROPIC_MODEL,
            "source": key_source("anthropic"),
            "has_file_override": bool(stored.get("anthropic_api_key")),
        },
        "openai": {
            "configured": bool(openai_api_key()),
            "masked_key": mask_secret(openai_api_key()) if openai_api_key() else "",
            "model": openai_model(),
            "default_model": DEFAULT_OPENAI_MODEL,
            "source": key_source("openai"),
            "has_file_override": bool(stored.get("openai_api_key")),
        },
        "models": [
            {"id": "claude", "label": "Claude (Anthropic)", "live": bool(anthropic_api_key())},
            {"id": "gpt", "label": "GPT (OpenAI)", "live": bool(openai_api_key())},
        ],
    }


def save_settings(body: dict[str, Any]) -> dict[str, Any]:
    """Persist UI overrides. Empty string clears a stored key; env keys are not written."""
    path = settings_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    current = _read_file()

    def apply_key(field: str) -> None:
        if field not in body:
            return
        val = body[field]
        if val is None or (isinstance(val, str) and not val.strip()):
            current.pop(field, None)
        elif isinstance(val, str):
            current[field] = val.strip()

    apply_key("anthropic_api_key")
    apply_key("openai_api_key")

    for model_field, default in (
        ("anthropic_model", DEFAULT_ANTHROPIC_MODEL),
        ("openai_model", DEFAULT_OPENAI_MODEL),
    ):
        if model_field not in body:
            continue
        val = body[model_field]
        if val is None or not str(val).strip() or str(val).strip() == default:
            current.pop(model_field, None)
        else:
            current[model_field] = str(val).strip()[:120]

    if current:
        path.write_text(json.dumps(current, indent=2), encoding="utf-8")
    elif path.is_file():
        path.unlink()
    return get_settings_payload()


def clear_file_overrides() -> dict[str, Any]:
    path = settings_path()
    if path.is_file():
        path.unlink()
    return get_settings_payload()