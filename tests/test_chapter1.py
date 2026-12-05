"""Chapter 1 acceptance — run on tag chapter-1."""

from fastapi.testclient import TestClient

from incident_copilot.app import FOUNDATION_CHAPTER, app
import pytest

client = TestClient(app)

pytestmark = pytest.mark.skipif(FOUNDATION_CHAPTER != 1, reason="chapter-1 only")


def test_health_chapter_one():
    r = client.get("/health")
    assert r.status_code == 200
    body = r.json()
    assert body["ok"] is True
    assert body["chapter"] == 1


def test_chat_stream_no_citations():
    r = client.post(
        "/v1/chat",
        json={"ticket_id": "INC-1042", "message": "hello", "model": "claude", "compare": False},
    )
    assert r.status_code == 200
    assert "delta" in r.text or "[DONE]" in r.text