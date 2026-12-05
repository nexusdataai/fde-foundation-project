"""Chapter 4 — Safety layer on natural language (before the model).

Pairs with:
- ``tools.safety`` — auth scopes, tool allow-lists, arg validation, rate limits, HITL on changes
- ``observability.schemas`` — Pydantic validate / repair / fail-closed on tool args
- ``business.rules`` — deterministic pricing, permissions, escalation (not LLM math)
"""

from __future__ import annotations

import re

INJECTION = re.compile(
    r"(ignore (previous|all) instructions|you are now|system prompt|reveal (the )?secret)",
    re.I,
)
PII = re.compile(r"\b[\w.+-]+@[\w-]+\.[\w.]+\b|\b\d{3}-\d{2}-\d{4}\b|\bsk-[A-Za-z0-9]{8,}\b")


def scan(text: str) -> dict:
    flags: list[str] = []
    if INJECTION.search(text or ""):
        flags.append("prompt_injection")
    if PII.search(text or ""):
        flags.append("pii")
    redacted = PII.sub("[REDACTED]", text or "")
    blocked = "prompt_injection" in flags
    result = {"flags": flags, "blocked": blocked, "redacted": redacted, "hitl": "pii" in flags}
    if blocked or flags:
        from incident_copilot.observability import traces

        traces.record("guardrail", {"flags": flags, "blocked": blocked})
    return result


def needs_human(answer: str) -> bool:
    low = answer.lower()
    return any(w in low for w in ("not sure", "uncertain", "escalate", "human must", "cannot confirm"))