"""Patchable chapter for acceptance tests on main (no git tag)."""

from __future__ import annotations

import pytest


@pytest.fixture(autouse=True)
def inline_tools_api(monkeypatch):
    monkeypatch.setenv("TOOLS_API_BASE", "test://inline")


@pytest.fixture
def as_chapter(monkeypatch):
    def _set(n: int):
        monkeypatch.setattr("incident_copilot.version.foundation_chapter", lambda default=5: n)
        monkeypatch.setattr("incident_copilot.chapter_gate.foundation_chapter", lambda default=5: n)

    return _set