"""Chapter 3 — API vs MCP tool connectors."""

from fastapi.testclient import TestClient

from agents.incident import run_tool_agent
from app import app
from knowledge import ingest
from tools import core

client = TestClient(app)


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


def test_ch3_catalog_excludes_runbooks(as_chapter):
    as_chapter(3)
    assert "query_runbooks" not in core.CH3_TOOL_NAMES
    assert len(core.CH3_TOOL_NAMES) >= 8
    res = client.get("/v1/tools/catalog")
    assert res.status_code == 200
    tools = res.json().get("tools") or []
    tool_names = {t["name"] for t in tools}
    assert "query_runbooks" not in tool_names
    assert tool_names == set(core.CH3_TOOL_NAMES)


def test_query_runbooks_blocked_at_ch3(as_chapter):
    as_chapter(3)
    out = core.call_named("query_runbooks", ticket_id="INC-1048", query="memory")
    assert out.get("error") == "runbooks_chapter2_only"


def test_connector_catalogue_three_available(as_chapter):
    as_chapter(3)
    res = client.get("/v1/tools/connectors/catalog")
    assert res.status_code == 200
    body = res.json()
    assert body.get("preview") is False
    connectors = body.get("connectors") or []
    by_status = {c["id"]: c.get("catalog_status") for c in connectors}
    assert by_status.get("itsm") == "available"
    assert by_status.get("observability") == "available"
    assert by_status.get("salesforce") == "available"
    assert by_status.get("webex") == "coming_soon"
    available = [c for c in connectors if c.get("catalog_status") == "available"]
    assert len(available) == 3


def test_observability_diagnostics_inc_1048(as_chapter):
    as_chapter(3)
    res = client.post("/v1/tools/connectors/observability/diagnostics", json={})
    assert res.status_code == 200
    probes = {p["id"]: p for p in res.json().get("probes") or []}
    assert probes["metrics_inc_1048"]["ok"] is True
    assert "checkout-worker" in probes["metrics_inc_1048"].get("message", "")