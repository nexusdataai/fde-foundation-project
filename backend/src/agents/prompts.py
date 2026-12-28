"""Agent instructions per chapter — Chapter 1 teaches the full prompt shape."""

from __future__ import annotations

from typing import Any

# --- Chapter 1: A Role · B Task context (user) · C Reasoning · D Few-shot · E Behavioral ---

CH1_ROLE = """You are Nexus Incident Copilot — a production SRE assistant embedded in the ticketing console.

Your responsibility is to:
- Analyze open incidents from ticket context.
- Identify plausible root causes and blast radius.
- Correlate symptoms, severity, and error-budget signals in the summary.
- Recommend corrective actions for the on-call operator.

You must not independently execute configuration changes, deploys, or ticket updates."""

CH1_DOMAIN_KNOWLEDGE = """Reasoning instructions:
1. Identify relevant facts from Task context (B) and the operator question.
2. Correlate symptoms using severity, status, and summary signals (use timestamps only if present in context).
3. Identify potential root causes; label each as a hypothesis, not a confirmed fact.
4. Evaluate confidence (high / medium / low) and state what evidence is missing.
5. Recommend appropriate next actions for the operator — numbered and concrete.

Chapter 1 limits: NO tools, NO runbook retrieval, NO invented metrics, pager IDs, or on-call names."""

CH1_FEW_SHOT = """For example:

Input:
- API gateway 5xx spike in prod-west.
- Error budget burn 14% in 20 minutes.
- Latency p99 rose from 180ms to 2.4s.

Expected output:
- Potential root cause: recent deploy or upstream dependency regression (hypothesis).
- Impact: elevated 5xx and latency in prod-west.
- Business consequence: SEV-2 degradation; error budget at risk.
- Recommendation: confirm blast radius, compare deploy time vs spike start, roll back if correlated."""

CH1_BEHAVIOR = """Behavioral instructions:
Examples:
- Ask for clarification when ticket context is thin.
- Explain uncertainty and missing evidence.
- Avoid unsupported assumptions about owners, dashboards, or live metrics.
- Keep recommendations concise — lead with about three numbered checks unless the operator asks for depth.

Remember: These instructions improve model behaviour, but they do not guarantee it."""


def ch1_system_prompt() -> str:
    """System message: Role, reasoning, few-shot examples, behavioral instructions."""
    import prompt_settings

    f = prompt_settings.effective_fields()
    return "\n\n".join(
        [
            "## A. Role and responsibility\n" + f["role"],
            "## C. Reasoning instructions\n" + f["domain_knowledge"],
            "## D. Few-shot examples\n" + f["few_shot"],
            "## E. Behavioral instructions\n" + f["behavior"],
        ],
    )


def ch1_context_body(ticket: dict[str, Any]) -> str:
    """Task context (B) — incident fields on the user turn."""
    tid = ticket.get("id", "unknown")
    return (
        "Task context instruction:\n"
        "Use only the incident facts below for this turn. Correlate severity, symptoms, and business "
        "impact before you answer. Do not invent owners, dashboards, or live metrics.\n"
        "\n"
        f"Incident: {tid}\n"
        "\n"
        "Service impact:\n"
        f"- Title: {ticket.get('title', '')}\n"
        f"- Severity: {ticket.get('severity', 'unknown')}\n"
        f"- Status: {ticket.get('status', 'unknown')}\n"
        f"- Assignee key: {ticket.get('assignee', 'unassigned')}\n"
        f"- Summary: {ticket.get('summary', '')}\n"
        "\n"
        "Your task: Analyze the relationship between these signals and the operator question."
    )


def ch1_user_prompt(ticket: dict[str, Any], question: str) -> str:
    """User message: Task context + operator question."""
    import prompt_settings

    ctx = prompt_settings.effective_context(ticket)
    return (
        "## B. Task context\n"
        f"{ctx}\n\n"
        "## Operator question\n"
        f"{question.strip()}"
    )


def ch1_prompt_preview(ticket: dict[str, Any], question: str) -> dict[str, Any]:
    """Teaching shape returned by GET /v1/prompt/template."""
    import prompt_settings

    return {
        "structure": [
            {"key": "role", "where": "system", "summary": "A. Role and responsibility — identity and what the agent may not do alone"},
            {"key": "context", "where": "user", "summary": "B. Task context — incident facts and what to analyze this turn"},
            {"key": "domain_knowledge", "where": "system", "summary": "C. Reasoning instructions — steps for correlate, hypothesize, and recommend"},
            {"key": "few_shot_examples", "where": "system", "summary": "D. Few-shot examples — input vs expected output shape"},
            {"key": "behavior", "where": "system", "summary": "E. Behavioral instructions — tone, uncertainty, and limits"},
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

CH2_RAG_ADDENDUM = """## Chapter 2 — Runbook grounding
You have NO external tools or MCP servers. Answer only from the ticket, session memory, and runbook excerpts in the user message.
Cite runbook filenames when you use them. Be concise and action-oriented."""


def ch2_rag_system_prompt() -> str:
    """Chapter 2 system message = tuned Chapter 1 blocks (A,C,D,E) + RAG policy."""
    return ch1_system_prompt() + "\n\n" + CH2_RAG_ADDENDUM


def ch2_prompt_preview(ticket: dict[str, Any], question: str) -> dict[str, Any]:
    """Chapter 2 teaching shape — explicit diff vs Chapter 1 when RAG is enabled."""
    from data.memory import recall
    from knowledge.retrieve import context_builder, preview_retrieval

    base = ch1_prompt_preview(ticket, question)
    tid = str(ticket.get("id") or "INC-1042")
    q = question.strip()
    ch1_system = ch1_system_prompt()
    ch1_user = ch1_user_prompt(ticket, q)
    ch2_system = ch2_rag_system_prompt()
    memory = recall(tid)
    ch2_user, citations = context_builder(ticket, q, memory)
    retrieval = preview_retrieval(tid, q)

    base["chapter"] = 2
    base["system"] = ch2_system
    base["user"] = ch2_user
    base["comparison"] = {
        "headline": (
            "Chapter 2 keeps your tuned instruction blocks on the system message and adds runbook "
            "grounding rules plus retrieved chunks on the user message."
        ),
        "matrix": [
            {
                "topic": "Instruction blocks A–E",
                "chapter_1": "Editable on Instruction tuning; unchanged in meaning.",
                "chapter_2": "Same saved blocks — still drive role, reasoning, few-shot, and behavior.",
                "change": "unchanged",
            },
            {
                "topic": "System message",
                "chapter_1": "A + C + D + E (no runbooks).",
                "chapter_2": "A + C + D + E + Chapter 2 runbook grounding addendum.",
                "change": "extended",
            },
            {
                "topic": "Block B (task context)",
                "chapter_1": "Structured incident fields in the user turn only.",
                "chapter_2": "Still used for teaching shape; live Ch2 user turn uses context_builder ticket block instead of raw B alone.",
                "change": "moved",
            },
            {
                "topic": "User message",
                "chapter_1": "B + operator question.",
                "chapter_2": "Ticket + session memory + Runbooks (top-k from pgvector) + operator question.",
                "change": "extended",
            },
            {
                "topic": "Runbook index",
                "chapter_1": "Not consulted.",
                "chapter_2": "Embedded search over data/runbooks → chunks injected under Runbooks:",
                "change": "new",
            },
            {
                "topic": "Tools / MCP",
                "chapter_1": "None.",
                "chapter_2": "None — retrieval is pre-injected; agent must cite filenames from the user message.",
                "change": "unchanged",
            },
        ],
        "system": {
            "chapter_1": ch1_system,
            "chapter_2": ch2_system,
            "added_in_chapter_2": CH2_RAG_ADDENDUM,
            "shared_prefix": ch1_system,
        },
        "user": {
            "chapter_1": ch1_user,
            "chapter_2": ch2_user,
            "chapter_2_sections": [
                {"id": "ticket", "label": "Ticket + summary", "starts_with": "Ticket "},
                {"id": "memory", "label": "Recent memory", "starts_with": "Recent memory:"},
                {"id": "runbooks", "label": "Runbooks (retrieved)", "starts_with": "Runbooks:"},
                {"id": "question", "label": "Operator question", "starts_with": "Operator question:"},
            ],
        },
        "retrieval": {
            "query": retrieval.get("retrieve_query", ""),
            "store_note": "Chunks come from the Knowledge index (Postgres pgvector or lab fallback).",
            "citations": citations,
            "hits": retrieval.get("hits") or [],
            "rag_settings": retrieval.get("rag_settings"),
        },
    }
    base["rag"] = {
        "addendum": CH2_RAG_ADDENDUM,
        "user_turn": base["comparison"]["matrix"][3]["chapter_2"],
    }
    return base

CH3_TOOL_POLICY = """## Chapter 3 — External tools (not runbooks)
Runbook excerpts are already in the user message from Chapter 2 RAG. Cite those filenames; do NOT call a runbook search tool.
Use tools for live systems only: telemetry (get_process_info), on-call (lookup_user), CRM (get_crm_context), bridge context (get_collaboration_context), similar incidents (search_similar_incidents), ticket updates (update_ticket), bridge posts (post_collaboration_update), changes (create_change_request).
Mention which tools you called and what they returned."""

CH3_API_ADDENDUM = """## Chapter 3 — HTTP tools-api connector
External capabilities are reached only through HTTP tool-api endpoints. Call tools when facts are missing from the ticket or RAG context."""

CH3_MCP_ADDENDUM = """## Chapter 3 — MCP connector
Tools are exposed through Model Context Protocol — invoke by tool name via MCP. Explain how tool results shaped your answer."""


def ch3_api_system_prompt() -> str:
    return ch1_system_prompt() + "\n\n" + CH3_TOOL_POLICY + "\n\n" + CH3_API_ADDENDUM


def ch3_mcp_system_prompt() -> str:
    return ch1_system_prompt() + "\n\n" + CH3_TOOL_POLICY + "\n\n" + CH3_MCP_ADDENDUM


# Back-compat aliases
CH3_API_AGENT = CH3_API_ADDENDUM
CH3_MCP_AGENT = CH3_MCP_ADDENDUM