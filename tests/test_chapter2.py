"""Chapter 2 acceptance — Pydantic AI RAG agent, no tools, no vector DB."""

from incident_copilot.agents.incident import run_rag_agent
from incident_copilot.knowledge import ingest


def test_rag_citations_inc_1042(as_chapter):
    as_chapter(2)
    ingest()
    ticket = {"id": "INC-1042", "title": "api-gateway 5xx spike", "summary": "prod-west errors"}
    from incident_copilot.knowledge import context_builder

    _, citations = context_builder(ticket, "first five minutes", [])
    assert any("api-gateway-5xx.md" in c for c in citations)


def test_ch2_agent_no_tools(as_chapter):
    as_chapter(2)
    ingest()
    out = run_rag_agent("INC-1042", "first five minutes", "claude")
    assert out["tools"] == []
    assert out["agent_mode"] == "pydantic-ai-rag"


def test_indexing_metadata(as_chapter):
    as_chapter(2)
    ingest()
    from incident_copilot.knowledge import indexing_status

    meta = indexing_status()
    assert meta["total_chunks"] > 0
    assert len(meta["documents"]) >= 1
    assert meta["documents"][0]["source"].endswith(".md")