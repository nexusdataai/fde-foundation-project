"""Webex Teams adapter."""

from __future__ import annotations

import os
from typing import Any

import httpx


def health(*, mode: str) -> dict[str, Any]:
    token = os.environ.get("WEBEX_BOT_TOKEN", "").strip()
    if mode != "live" or not token:
        return {"ok": True, "mode": "mock"}
    try:
        r = httpx.get(
            "https://webexapis.com/v1/people/me",
            headers={"Authorization": f"Bearer {token}"},
            timeout=10.0,
        )
        return {"ok": r.status_code == 200, "status": r.status_code}
    except Exception as exc:
        return {"ok": False, "error": str(exc)}


def invoke(tool: str, args: dict[str, Any], *, ticket_id: str) -> dict[str, Any]:
    token = os.environ.get("WEBEX_BOT_TOKEN", "").strip()
    room = str(args.get("room_id") or os.environ.get("WEBEX_ROOM_ID", "")).strip()
    if not token or not room:
        return {"error": "webex not configured"}
    headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
    if tool == "get_collaboration_context":
        r = httpx.get(
            f"https://webexapis.com/v1/messages",
            params={"roomId": room, "max": 5},
            headers=headers,
            timeout=15.0,
        )
        r.raise_for_status()
        items = r.json().get("items") or []
        return {"room_id": room, "messages": items, "source": "webex"}
    if tool == "post_collaboration_update":
        text = str(args.get("message") or args.get("text") or "")[:4000]
        r = httpx.post(
            "https://webexapis.com/v1/messages",
            json={"roomId": room, "text": text},
            headers=headers,
            timeout=15.0,
        )
        r.raise_for_status()
        return r.json()
    return {"error": f"webex does not handle {tool}"}


def test(*, mode: str) -> dict[str, Any]:
    return health(mode=mode)