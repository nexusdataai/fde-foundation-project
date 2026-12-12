"""Back-compat tool list for /v1/tools."""

from __future__ import annotations

from typing import Any

from red_alpha.tools.core import call_named, catalog


def list_tools() -> list[dict[str, str]]:
    return catalog()


def call_tool(name: str, **kwargs: Any) -> Any:
    return call_named(name, **kwargs)