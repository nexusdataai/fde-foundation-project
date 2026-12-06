"""Git ref + chapter detection for tag-gated lab snapshots."""

from __future__ import annotations

import os
import re
import subprocess
from pathlib import Path


def repo_root() -> Path:
    # .../backend/src/incident_copilot/version.py -> repo root is parents[3]
    return Path(__file__).resolve().parents[3]


def git_ref() -> str:
    root = repo_root()
    try:
        out = subprocess.check_output(
            ["git", "describe", "--tags", "--always", "--dirty"],
            cwd=root,
            stderr=subprocess.DEVNULL,
            text=True,
        )
        return out.strip()
    except Exception:
        return "unknown"


def foundation_chapter(default: int = 5) -> int:
    """Derive module depth from lab env, annotated tag (chapter-N), or default on main."""
    chapter_override = os.environ.get("INCIDENT_COPILOT_CHAPTER", "").strip()
    if chapter_override.isdigit():
        return int(chapter_override)
    lab_ref = os.environ.get("FOUNDATION_LAB_GIT_REF", "")
    m = re.search(r"chapter-(\d+)", lab_ref)
    if m:
        return int(m.group(1))
    ref = git_ref()
    m = re.search(r"chapter-(\d+)", ref)
    if m:
        return int(m.group(1))
    return default