"""Chapter 2 acceptance — Pydantic AI RAG agent, no tools, no vector DB."""

from agents.incident import run_rag_agent
from knowledge import ingest


def test_rag_citations_inc_1042(as_chapter):
    as_chapter(2)
    ingest()
    ticket = {"id": "INC-1042", "title": "api-gateway 5xx spike", "summary": "prod-west errors"}
    from knowledge import context_builder

    _, citations = context_builder(ticket, "first five minutes", [])
    assert any("api-gateway-5xx.md" in c for c in citations)


def test_ch2_agent_no_tools(as_chapter):
    as_chapter(2)
    ingest()
    out = run_rag_agent("INC-1042", "first five minutes", "claude")
    assert out["tools"] == []
    assert out["agent_mode"] == "pydantic-ai-rag"


def test_ch2_prompt_settings_and_template(as_chapter):
    as_chapter(2)
    from fastapi.testclient import TestClient

    from app import app

    client = TestClient(app)
    r = client.get("/v1/prompt/settings", params={"ticket_id": "INC-1042"})
    assert r.status_code == 200
    assert "effective" in r.json()
    t = client.get("/v1/prompt/template", params={"ticket_id": "INC-1042", "message": "first steps"})
    body = t.json()
    assert t.status_code == 200
    assert body.get("chapter") == 2
    assert "Runbook grounding" in body.get("system", "")
    assert body.get("rag")
    cmp = body.get("comparison")
    assert cmp and cmp.get("matrix")
    assert cmp["system"]["added_in_chapter_2"]
    assert "Runbooks:" in cmp["user"]["chapter_2"]
    assert cmp["retrieval"]["hits"] is not None


def test_indexing_metadata(as_chapter):
    as_chapter(2)
    ingest()
    from knowledge import indexing_status

    meta = indexing_status()
    assert meta["total_chunks"] > 0
    assert len(meta["documents"]) >= 1
    assert meta["documents"][0]["source"].endswith(".md")