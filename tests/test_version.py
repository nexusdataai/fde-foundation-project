"""Chapter detection from git root and lab env."""

import version


def test_foundation_chapter_from_lab_env(monkeypatch):
    monkeypatch.delenv("INCIDENT_COPILOT_CHAPTER", raising=False)
    monkeypatch.setenv("FOUNDATION_LAB_GIT_REF", "chapter-1")
    assert version.foundation_chapter() == 1


def test_foundation_chapter_from_incident_copilot_chapter(monkeypatch):
    monkeypatch.setenv("INCIDENT_COPILOT_CHAPTER", "2")
    monkeypatch.setenv("FOUNDATION_LAB_GIT_REF", "chapter-1")
    assert version.foundation_chapter() == 2


def test_repo_root_points_at_fde_project():
    root = version.repo_root()
    assert (root / "backend" / "src" / "version.py").is_file()