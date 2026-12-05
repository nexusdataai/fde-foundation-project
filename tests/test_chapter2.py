"""Chapter 2 acceptance — run on tag chapter-2."""

from fastapi.testclient import TestClient

from incident_copilot.app import app
from incident_copilot.knowledge import ingest

client = TestClient(app)


def test_health_chapter_two():
    ingest()
    r = client.get("/health")
    body = r.json()
    assert body["chapter"] == 2
    assert body["runbooks"] > 0


def test_rag_citations_inc_1042():
    ingest()
    ticket = {"id": "INC-1042", "title": "api-gateway 5xx spike", "summary": "prod-west errors"}
    from incident_copilot.knowledge import context_builder

    _, citations = context_builder(ticket, "first five minutes", [])
    assert any("api-gateway-5xx.md" in c for c in citations)