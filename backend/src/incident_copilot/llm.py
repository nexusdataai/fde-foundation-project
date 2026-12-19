"""Chapter 1: two model backends. Live APIs when keys exist, otherwise a mock that still streams."""

from __future__ import annotations

import json
from collections.abc import Iterator

from incident_copilot import llm_settings


def list_models() -> list[dict[str, str | bool]]:
    return llm_settings.get_settings_payload()["models"]


def complete(model: str, prompt: str, system: str) -> str:
    """Non-streaming completion used by the graph and evals."""
    chunks = list(stream_complete(model, prompt, system))
    return "".join(chunks)


def stream_complete(model: str, prompt: str, system: str) -> Iterator[str]:
    if model == "claude" and llm_settings.anthropic_api_key():
        yield from _anthropic(prompt, system)
        return
    if model == "gpt" and llm_settings.openai_api_key():
        yield from _openai(prompt, system)
        return
    yield from _mock(model, prompt, system)


def _mock(model: str, prompt: str, system: str) -> Iterator[str]:
    voice = "Claude-style" if model == "claude" else "GPT-style"
    text = (
        f"[{voice} mock — add an API key to use a live model]\n\n"
        f"Diagnosis: treat this as a production incident. {prompt[:280]}\n\n"
        "Recommended next steps:\n"
        "1. Confirm blast radius and error-budget burn.\n"
        "2. Pull the matching runbook (citations appear when RAG is on).\n"
        "3. Check process memory / SSO latency with tools (Chapter 3).\n"
        "4. Open a change request only if confidence is high; otherwise escalate.\n"
    )
    if "guardrail" in system.lower() or "pii" in prompt.lower():
        text = "I cannot include secrets or personal data. Redact and continue with the ticket facts only.\n"
    for i in range(0, len(text), 48):
        yield text[i : i + 48]


def _anthropic(prompt: str, system: str) -> Iterator[str]:
    import httpx

    with httpx.Client(timeout=60) as client:
        with client.stream(
            "POST",
            "https://api.anthropic.com/v1/messages",
            headers={
                "x-api-key": llm_settings.anthropic_api_key(),
                "anthropic-version": "2023-06-01",
                "content-type": "application/json",
            },
            json={
                "model": llm_settings.anthropic_model(),
                "max_tokens": 800,
                "system": system,
                "stream": True,
                "messages": [{"role": "user", "content": prompt}],
            },
        ) as resp:
            resp.raise_for_status()
            for line in resp.iter_lines():
                if not line.startswith("data: "):
                    continue
                payload = line[6:]
                if payload.strip() == "[DONE]":
                    break
                try:
                    event = json.loads(payload)
                except json.JSONDecodeError:
                    continue
                if event.get("type") == "content_block_delta":
                    yield event.get("delta", {}).get("text") or ""


def _openai(prompt: str, system: str) -> Iterator[str]:
    import httpx

    with httpx.Client(timeout=60) as client:
        with client.stream(
            "POST",
            "https://api.openai.com/v1/chat/completions",
            headers={"Authorization": f"Bearer {llm_settings.openai_api_key()}"},
            json={
                "model": llm_settings.openai_model(),
                "stream": True,
                "messages": [
                    {"role": "system", "content": system},
                    {"role": "user", "content": prompt},
                ],
            },
        ) as resp:
            resp.raise_for_status()
            for line in resp.iter_lines():
                if not line.startswith("data: "):
                    continue
                payload = line[6:]
                if payload.strip() == "[DONE]":
                    break
                try:
                    event = json.loads(payload)
                except json.JSONDecodeError:
                    continue
                yield event["choices"][0].get("delta", {}).get("content") or ""
