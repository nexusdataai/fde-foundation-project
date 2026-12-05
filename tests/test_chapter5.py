"""Chapter 5 acceptance — run on tag chapter-5."""

import pytest
from fastapi.testclient import TestClient

from incident_copilot.app import FOUNDATION_CHAPTER, app
from incident_copilot.knowledge import ingest

client = TestClient(app)

pytestmark = pytest.mark.skipif(FOUNDATION_CHAPTER != 5, reason="chapter-5 only")


def test_health_full_stack():
    ingest()
    r = client.get("/health")
    body = r.json()
    assert body["chapter"] == 5
    assert body["orchestration"] == "pydantic-ai"
    assert "logfire" in body


def test_traces_endpoint():
    r = client.get("/v1/traces")
    assert r.status_code == 200
    assert isinstance(r.json(), list)