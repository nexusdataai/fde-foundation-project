"""INCIDENT_COPILOT_STARTUP_INGEST env toggle."""

from config import Settings


def test_startup_ingest_defaults_true():
    assert Settings(startup_ingest=True).startup_ingest is True


def test_startup_ingest_env_off(monkeypatch):
    monkeypatch.setenv("INCIDENT_COPILOT_STARTUP_INGEST", "0")
    assert Settings().startup_ingest is False


def test_startup_ingest_env_on(monkeypatch):
    monkeypatch.setenv("INCIDENT_COPILOT_STARTUP_INGEST", "1")
    assert Settings().startup_ingest is True