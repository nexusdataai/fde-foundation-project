"""Chapter 5 acceptance."""

from fastapi.testclient import TestClient

from incident_copilot.app import app
from incident_copilot.knowledge import ingest

client = TestClient(app)


def test_health_full_stack(as_chapter):
    as_chapter(5)
    ingest()
    body = client.get("/health").json()
    assert body["chapter"] == 5
    assert body["rag_store"] in ("postgres_pgvector", "in_memory_lexical")
    assert body["tool_connectors"] == ["api", "mcp"]


def test_traces_endpoint(as_chapter):
    as_chapter(5)
    r = client.get("/v1/traces")
    assert r.status_code == 200
    assert isinstance(r.json(), list)