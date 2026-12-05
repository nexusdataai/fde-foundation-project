"""Chapter 3 acceptance — run on tag chapter-3."""

import pytest
from fastapi.testclient import TestClient

from incident_copilot.agents.incident import run_incident
from incident_copilot.app import FOUNDATION_CHAPTER, app
from incident_copilot.knowledge import ingest

client = TestClient(app)

pytestmark = pytest.mark.skipif(FOUNDATION_CHAPTER != 3, reason="chapter-3 only")


def test_health_orchestration():
    ingest()
    r = client.get("/health")
    assert r.json()["orchestration"] == "pydantic-ai"


def test_inc_1048_tool_trace():
    ingest()
    out = run_incident("INC-1048", "checkout worker memory pressure", "claude")
    tools = [t["tool"] for t in out["tools"]]
    assert "get_process_info" in tools