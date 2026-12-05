"""Chapter 3 — API vs MCP tool connectors."""

from incident_copilot.agents.incident import run_tool_agent
from incident_copilot.knowledge import ingest


def test_inc_1048_api_connector(as_chapter):
    as_chapter(3)
    ingest()
    out = run_tool_agent("INC-1048", "checkout worker memory pressure", "claude", "api")
    tools = [t["tool"] for t in out["tools"]]
    connections = {t["connection"] for t in out["tools"]}
    assert "get_process_info" in tools
    assert connections == {"api"}
    assert out["tool_connection"] == "api"


def test_inc_1048_mcp_connector(as_chapter):
    as_chapter(3)
    ingest()
    out = run_tool_agent("INC-1048", "checkout worker memory pressure", "claude", "mcp")
    assert out["tool_connection"] == "mcp"
    assert any(t.get("connection") == "mcp" for t in out["tools"])