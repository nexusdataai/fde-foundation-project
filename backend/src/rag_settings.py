"""Chapter 2+ RAG indexing settings (chunk size, top-k) persisted for labs."""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any

DEFAULTS = {
    "chunk_max_chars": 520,
    "chunk_overlap_chars": 0,
    "retrieve_top_k": 3,
}

PRESETS: dict[str, dict[str, int]] = {
    "fine": {"chunk_max_chars": 280, "chunk_overlap_chars": 40, "retrieve_top_k": 4},
    "balanced": {"chunk_max_chars": 520, "chunk_overlap_chars": 0, "retrieve_top_k": 3},
    "coarse": {"chunk_max_chars": 1400, "chunk_overlap_chars": 0, "retrieve_top_k": 2},
    "paragraph": {"chunk_max_chars": 60_000, "chunk_overlap_chars": 0, "retrieve_top_k": 3},
}


def settings_path() -> Path:
    return Path(os.environ.get("RAG_SETTINGS_PATH", "/workspace/.incident-copilot/rag-settings.json"))


def _read_raw() -> dict[str, Any]:
    path = settings_path()
    if not path.is_file():
        return {}
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, OSError):
        return {}
    return raw if isinstance(raw, dict) else {}


def effective() -> dict[str, int]:
    raw = _read_raw()
    out = dict(DEFAULTS)
    for key in DEFAULTS:
        val = raw.get(key)
        if isinstance(val, int) and val > 0:
            out[key] = val
    out["chunk_max_chars"] = max(120, min(int(out["chunk_max_chars"]), 20_000))
    out["chunk_overlap_chars"] = max(0, min(int(out["chunk_overlap_chars"]), out["chunk_max_chars"] // 2))
    out["retrieve_top_k"] = max(1, min(int(out["retrieve_top_k"]), 8))
    return out


def get_payload() -> dict[str, Any]:
    eff = effective()
    return {
        "defaults": DEFAULTS,
        "effective": eff,
        "presets": PRESETS,
        "path": str(settings_path()),
    }


def save(payload: dict[str, Any]) -> dict[str, int]:
    merged = dict(_read_raw())
    for key in DEFAULTS:
        if key in payload and isinstance(payload[key], int):
            merged[key] = payload[key]
    path = settings_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(merged, indent=2) + "\n", encoding="utf-8")
    return effective()


def apply_preset(name: str) -> dict[str, int]:
    preset = PRESETS.get(name)
    if not preset:
        return effective()
    return save(preset)


def reset() -> dict[str, int]:
    path = settings_path()
    if path.is_file():
        path.unlink()
    return effective()