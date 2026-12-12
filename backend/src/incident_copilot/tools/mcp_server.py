"""In-process MCP tool server for the travel feeds."""

from __future__ import annotations

from typing import Any

from incident_copilot.tools import core

_mcp: Any = None


def get_mcp_server() -> Any:
    global _mcp
    if _mcp is not None:
        return _mcp
    try:
        from fastmcp import FastMCP
    except ImportError as exc:
        raise RuntimeError('Install MCP support: pip install "pydantic-ai-slim[mcp]" or fastmcp') from exc

    mcp = FastMCP("red-alpha-tools")

    @mcp.tool
    def resolve_route(origin: str, destination: str, when: str) -> dict[str, Any]:
        """Resolve two U.S. cities and a date to airports."""
        return core.resolve_route(origin, destination, when)

    @mcp.tool
    def faa_airport_events(airports: str) -> dict[str, Any]:
        """FAA ground stops, delays, and closures. Pass comma-separated airport codes."""
        return core.faa_airport_events(airports)

    @mcp.tool
    def nws_forecast(airport: str, travel_date: str) -> dict[str, Any]:
        """National Weather Service forecast for one airport on YYYY-MM-DD."""
        return core.nws_forecast(airport, travel_date)

    @mcp.tool
    def nws_alerts(airport: str, travel_date: str) -> dict[str, Any]:
        """Active National Weather Service alerts at an airport."""
        return core.nws_alerts(airport, travel_date)

    @mcp.tool
    def aviation_weather(airports: str) -> dict[str, Any]:
        """METAR flight category for comma-separated airport codes."""
        return core.aviation_weather(airports)

    @mcp.tool
    def query_playbooks(query: str) -> dict[str, Any]:
        """Search disruption playbooks."""
        return core.query_playbooks(query)

    _mcp = mcp
    return mcp
