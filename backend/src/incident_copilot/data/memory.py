"""Chapter 2 — session memory. Redis when available, otherwise process-local."""

from __future__ import annotations

from collections import defaultdict

from incident_copilot.config import settings

_LOCAL: dict[str, list[str]] = defaultdict(list)
_REDIS = None


def _redis():
    global _REDIS
    if _REDIS is not None:
        return _REDIS
    if not settings.redis_url:
        return None
    try:
        import redis

        _REDIS = redis.Redis.from_url(settings.redis_url, decode_responses=True)
        _REDIS.ping()
        return _REDIS
    except Exception:
        _REDIS = False
        return None


def remember(ticket_id: str, note: str) -> None:
    r = _redis()
    if r:
        r.lpush(f"mem:{ticket_id}", note)
        r.ltrim(f"mem:{ticket_id}", 0, 19)
        return
    _LOCAL[ticket_id].insert(0, note)
    _LOCAL[ticket_id] = _LOCAL[ticket_id][:20]


def recall(ticket_id: str) -> list[str]:
    r = _redis()
    if r:
        return list(r.lrange(f"mem:{ticket_id}", 0, 9))
    return list(_LOCAL[ticket_id][:10])