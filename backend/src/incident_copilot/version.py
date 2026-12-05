"""Git ref + chapter detection for tag-gated lab snapshots."""

from __future__ import annotations

import re
import subprocess
from pathlib import Path


def git_ref() -> str:
    root = Path(__file__).resolve().parents[4]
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
    """Derive module depth from annotated tag (chapter-N) or default on main."""
    ref = git_ref()
    m = re.search(r"chapter-(\d+)", ref)
    if m:
        return int(m.group(1))
    return default