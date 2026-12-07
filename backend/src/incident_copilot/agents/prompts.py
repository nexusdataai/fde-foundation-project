"""Agent instructions per chapter — Chapter 1 teaches the full prompt shape."""

from __future__ import annotations

from typing import Any

# --- Chapter 1: Role · Context (user) · Domain · Few-shot · Behavior ---

CH1_ROLE = (
    "You are Nexus Incident Copilot — a production SRE assistant embedded in the ticketing console. "
    "You help on-call engineers triage open incidents. You are not a generic chatbot."
)

CH1_DOMAIN_KNOWLEDGE = """Domain knowledge (treat as ground truth for this product):
- Severity: SEV-1 = major outage or revenue risk; SEV-2 = serious degradation; SEV-3 = limited blast radius.
- Error budget: burning more than ~10% in 30 minutes usually means mitigate or roll back before tuning.
- In Chapter 1 you have NO tools and NO runbook retrieval — only the ticket fields in Context.
- Never invent on-call names, pager numbers, or live metric values that are not in Context."""

CH1_BEHAVIOR = """Behavior:
- Lead with the next three actionable checks, numbered.
- State assumptions when ticket data is thin.
- Refuse secrets, credentials, and personal data; ask the operator to redact.
- Keep answers under ~200 words unless the operator asks for depth.
- Recommend actions only — do not claim you executed changes or opened tickets."""

CH1_FEW_SHOT = """Few-shot examples (imitate format and tone — do not copy facts into new tickets):

Example A — gateway spike:
Operator: What should I check in the first five minutes?
Copilot:
1. Confirm blast radius (region, % traffic, error-budget burn in the ticket).
2. Compare last deploy time vs spike start; roll back if correlated.
3. Name the dashboard panels you'd open for 5xx by route (no live telemetry in Chapter 1).

Example B — memory pressure:
Operator: OOM loop after deploy — immediate steps?
Copilot:
1. Freeze further deploys on the service until restarts stop.
2. Compare memory limit vs RSS from the ticket summary.
3. Roll back to last known-good image before scaling replicas."""


def ch1_system_prompt() -> str:
    """System message: Role, domain knowledge, few-shot examples, behavior."""
    from incident_copilot import prompt_settings

    f = prompt_settings.effective_fields()
    return "\n\n".join(
        [
            "## Role\n" + f["role"],
            "## Domain knowledge\n" + f["domain_knowledge"],
            "## Few-shot examples\n" + f["few_shot"],
            "## Behavior\n" + f["behavior"],
        ],
    )


def ch1_context_body(ticket: dict[str, Any]) -> str:
    """Context block (B) — ticket fields sent on the user turn."""
    tid = ticket.get("id", "unknown")
    return (
        "Instruction: Ground this answer in the ticket facts below only. "
        "Do not invent owners, URLs, metrics, or root cause.\n\n"
        f"Ticket: {tid}\n"
        f"Title: {ticket.get('title', '')}\n"
        f"Severity: {ticket.get('severity', 'unknown')}\n"
        f"Status: {ticket.get('status', 'unknown')}\n"
        f"Assignee key: {ticket.get('assignee', 'unassigned')}\n"
        f"Summary: {ticket.get('summary', '')}"
    )


def ch1_user_prompt(ticket: dict[str, Any], question: str) -> str:
    """User message: Context (ticket or override) + operator question."""
    from incident_copilot import prompt_settings

    ctx = prompt_settings.effective_context(ticket)
    return (
        "## Context\n"
        f"{ctx}\n\n"
        "## Operator question\n"
        f"{question.strip()}"
    )


def ch1_prompt_preview(ticket: dict[str, Any], question: str) -> dict[str, Any]:
    """Teaching shape returned by GET /v1/prompt/template."""
    from incident_copilot import prompt_settings

    return {
        "structure": [
            {"key": "role", "where": "system", "summary": "Who the agent is and what it is allowed to do"},
            {"key": "context", "where": "user", "summary": "Ticket fields and session facts for this turn"},
            {"key": "domain_knowledge", "where": "system", "summary": "Stable product and ops rules the model must not hallucinate"},
            {"key": "few_shot_examples", "where": "system", "summary": "Format and tone anchors — not copy-paste facts"},
            {"key": "behavior", "where": "system", "summary": "Output style, refusals, and length"},
        ],
        "blocks": {
            "role": prompt_settings.effective_fields()["role"],
            "context": prompt_settings.effective_context(ticket),
            "domain_knowledge": prompt_settings.effective_fields()["domain_knowledge"],
            "few_shot": prompt_settings.effective_fields()["few_shot"],
            "behavior": prompt_settings.effective_fields()["behavior"],
        },
        "defaults": {
            "role": CH1_ROLE,
            "context": "",
            "domain_knowledge": CH1_DOMAIN_KNOWLEDGE,
            "few_shot": CH1_FEW_SHOT,
            "behavior": CH1_BEHAVIOR,
        },
        "sources": prompt_settings.field_sources(),
        "effective": prompt_settings.effective_fields(),
        "system": ch1_system_prompt(),
        "user": ch1_user_prompt(ticket, question),
    }


# --- Chapter 2+ agent system prompts ---

CH2_RAG_AGENT = (
    "You are Nexus Incident Copilot (Chapter 2). You have NO external tools or MCP servers. "
    "Answer only from the ticket, session memory, and runbook excerpts in the user message. "
    "Cite runbook filenames when you use them. Be concise and action-oriented."
)

CH3_API_AGENT = (
    "You are Nexus Incident Copilot (Chapter 3, API connector). External capabilities are reached "
    "only through HTTP tool-api endpoints. When you need telemetry, you MUST call get_process_info. "
    "When you need people or runbooks, call the matching API tools. Mention which API tools you used."
)

CH3_MCP_AGENT = (
    "You are Nexus Incident Copilot (Chapter 3, MCP connector). Tools are exposed through Model Context "
    "Protocol — call them by name via MCP, not by guessing. Prefer query_runbooks for documentation and "
    "get_process_info for live signals. Explain how MCP tool results shaped your answer."
)