"""Chapter capability gates — one codebase, behavior from git tag chapter-N."""

from __future__ import annotations

from incident_copilot.version import foundation_chapter


def chapter() -> int:
    return foundation_chapter()


def at_least(n: int) -> bool:
    return chapter() >= n