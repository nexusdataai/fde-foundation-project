"""Chapter 1 acceptance — run on tag chapter-1."""

from fastapi.testclient import TestClient

from incident_copilot.app import app

client = TestClient(app)


def test_health_chapter_one(as_chapter):
    as_chapter(1)
    r = client.get("/health")
    assert r.status_code == 200
    body = r.json()
    assert body["ok"] is True
    assert body["chapter"] == 1
    assert body["orchestration"] == "direct-llm"


def test_chat_stream_no_citations(as_chapter):
    as_chapter(1)
    r = client.post(
        "/v1/chat",
        json={"ticket_id": "INC-1042", "message": "hello", "model": "claude", "compare": False, "use_agent": False},
    )
    assert r.status_code == 200
    assert "delta" in r.text or "[DONE]" in r.text


def test_ch1_prompt_template(as_chapter):
    as_chapter(1)
    r = client.get("/v1/prompt/template", params={"ticket_id": "INC-1042"})
    body = r.json()
    assert r.status_code == 200
    keys = [s["key"] for s in body["structure"]]
    assert keys == ["role", "context", "domain_knowledge", "few_shot_examples", "behavior"]
    assert "SEV" in body["system"]
    assert "INC-1042" in body["user"]