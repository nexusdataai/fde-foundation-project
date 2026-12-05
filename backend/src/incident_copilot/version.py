"""Git ref for /health (lab debugging)."""

from __future__ import annotations

import subprocess
from pathlib import Path


def git_ref() -> str:
    root = Path(__file__).resolve().parents[3]
    try:
        out = subprocess.check_output(
            ["git", "describe", "--tags", "--always"],
            cwd=root,
            stderr=subprocess.DEVNULL,
            text=True,
        )
        return out.strip()
    except (subprocess.CalledProcessError, FileNotFoundError, OSError):
        return "unknown"