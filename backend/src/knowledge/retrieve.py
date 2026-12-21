"""Chapter 2 — runbook RAG backed by Postgres pgvector (in-memory fallback offline)."""

from __future__ import annotations

import hashlib
import re
from pathlib import Path
from typing import Any

from config import settings
from data import pgvector
from knowledge.chunking import chunk_document
import rag_settings

_CHUNKS: list[dict] = []
_LAST_INDEX: dict[str, Any] = {"store": "unknown", "documents": [], "total_chunks": 0}


def _runbooks_dir() -> Path:
    if settings.runbooks_dir:
        return Path(settings.runbooks_dir)
    here = Path(__file__).resolve()
    return here.parents[3] / "data" / "runbooks"


def _cosine(a: list[float], b: list[float]) -> float:
    return sum(x * y for x, y in zip(a, b, strict=True))


def _chunk_params() -> tuple[int, int]:
    eff = rag_settings.effective()
    return eff["chunk_max_chars"], eff["chunk_overlap_chars"]


def _ingest_memory(root: Path) -> int:
    global _CHUNKS
    _CHUNKS = []
    max_chars, overlap = _chunk_params()
    documents: list[dict[str, Any]] = []
    for path in sorted(root.glob("*.md")):
        text = path.read_text(encoding="utf-8")
        digest = hashlib.sha256(text.encode()).hexdigest()
        doc_chunks = chunk_document(text, max_chars, overlap)
        for row in doc_chunks:
            body = row["body"]
            _CHUNKS.append(
                {
                    "id": f"{path.stem}-{row['chunk_index']}",
                    "source": path.name,
                    "chunk_index": row["chunk_index"],
                    "text": body,
                    "char_len": row["char_len"],
                    "vector": pgvector.embed(body),
                }
            )
        char_lens = [c["char_len"] for c in doc_chunks]
        documents.append(
            {
                "source": path.name,
                "sha256": digest[:12] + "…",
                "chunks": len(doc_chunks),
                "avg_char_len": round(sum(char_lens) / len(char_lens)) if char_lens else 0,
                "max_char_len": max(char_lens) if char_lens else 0,
            }
        )
    _LAST_INDEX["documents"] = documents
    return len(_CHUNKS)


def ingest() -> int:
    global _LAST_INDEX
    root = _runbooks_dir()
    eff = rag_settings.effective()
    _LAST_INDEX = {
        "store": "in_memory_lexical",
        "documents": [],
        "total_chunks": 0,
        "rag_settings": eff,
    }
    if not root.exists():
        return 0

    if settings.postgres_dsn and pgvector.ensure_schema():
        count, docs = pgvector.index_runbooks(root, eff["chunk_max_chars"], eff["chunk_overlap_chars"])
        if count > 0 or docs:
            _LAST_INDEX = {
                "store": "postgres_pgvector",
                "documents": docs,
                "total_chunks": count,
                "rag_settings": eff,
            }
            return count

    total = _ingest_memory(root)
    _LAST_INDEX["total_chunks"] = total
    return total


def indexing_status() -> dict[str, Any]:
    store = _LAST_INDEX.get("store", "unknown")
    docs = _LAST_INDEX.get("documents") or []
    total = _LAST_INDEX.get("total_chunks", 0)
    if store == "postgres_pgvector":
        total = pgvector.chunk_count_db() or total
        docs = pgvector.list_documents() or docs
    return {
        "store": store,
        "documents": docs,
        "total_chunks": total,
        "rag_settings": rag_settings.effective(),
    }


def chunk_count() -> int:
    if _LAST_INDEX.get("store") == "postgres_pgvector":
        n = pgvector.chunk_count_db()
        if n:
            return n
    return len(_CHUNKS)


def retrieve(query: str, k: int | None = None) -> list[dict]:
    """Top-k chunks with similarity score (higher is better for cosine)."""
    top_k = k if k is not None else rag_settings.effective()["retrieve_top_k"]
    if _LAST_INDEX.get("store") == "postgres_pgvector" and pgvector.ready():
        hits = pgvector.retrieve_db(query, top_k)
        if hits:
            return hits
    if not _CHUNKS:
        ingest()
    q = pgvector.embed(query)
    ranked = sorted(_CHUNKS, key=lambda c: _cosine(q, c["vector"]), reverse=True)
    out: list[dict] = []
    for c in ranked[:top_k]:
        score = _cosine(q, c["vector"])
        out.append(
            {
                "source": c["source"],
                "text": c["text"],
                "chunk_index": c.get("chunk_index", 0),
                "char_len": c.get("char_len", len(c["text"])),
                "score": round(score, 4),
            }
        )
    return out


def list_chunks_for_source(source: str, limit: int = 40) -> list[dict]:
    if _LAST_INDEX.get("store") == "postgres_pgvector" and pgvector.ready():
        return pgvector.list_chunks(source, limit)
    if not _CHUNKS:
        ingest()
    rows = [c for c in _CHUNKS if c["source"] == source][:limit]
    return [
        {
            "source": r["source"],
            "chunk_index": r.get("chunk_index", 0),
            "char_len": r.get("char_len", len(r["text"])),
            "preview": r["text"].replace("\n", " ")[:160],
        }
        for r in rows
    ]


def context_builder(ticket: dict, query: str, memory: list[str]) -> tuple[str, list[str]]:
    runbook_hint = ticket.get("runbook") or ""
    category = ticket.get("category") or ""
    retrieve_query = (
        f"{category} {ticket.get('title', '')} {ticket.get('summary', '')} "
        f"{runbook_hint} {query}"
    )
    hits = retrieve(retrieve_query)
    citations: list[str] = []
    for h in hits:
        label = h["source"]
        if label not in citations:
            citations.append(label)
    parts = [
        f"Ticket {ticket.get('id')} [{ticket.get('kind', 'incident')}]: {ticket.get('title')}\n"
        f"{ticket.get('summary')}",
        "Recent memory:\n" + ("\n".join(memory[-5:]) or "(none)"),
        "Runbooks:\n"
        + "\n\n".join(
            f"[{h['source']}#{h.get('chunk_index', 0)} · {h.get('char_len', len(h['text']))} chars] {h['text']}"
            for h in hits
        ),
        f"Operator question: {query}",
    ]
    return "\n\n".join(parts), citations


def assembled_context(ticket_id: str, query: str) -> dict[str, Any]:
    from agents import prompts
    from store import get_ticket
    from data.memory import recall

    ticket = get_ticket(ticket_id) or {"id": ticket_id, "title": query, "summary": ""}
    mem = recall(ticket_id)
    user_prompt, citations = context_builder(ticket, query, mem)
    hits = retrieve(
        f"{ticket.get('category', '')} {ticket.get('title', '')} {ticket.get('summary', '')} "
        f"{ticket.get('runbook', '')} {query}"
    )
    system = prompts.CH2_RAG_AGENT if hasattr(prompts, "CH2_RAG_AGENT") else ""
    return {
        "ticket_id": ticket_id,
        "chapter": 2,
        "system": system,
        "user": user_prompt,
        "citations": citations,
        "hits": [
            {
                "source": h["source"],
                "chunk_index": h.get("chunk_index", 0),
                "char_len": h.get("char_len", len(h.get("text", ""))),
                "score": h.get("score"),
            }
            for h in hits
        ],
        "notes": (
            "Runbook excerpts are injected into the user message by context_builder; "
            "the system prompt sets agent policy only (no tools in Chapter 2)."
        ),
    }


def preview_retrieval(ticket_id: str, query: str, k: int | None = None) -> dict[str, Any]:
    from store import get_ticket

    ticket = get_ticket(ticket_id) or {"id": ticket_id, "title": query, "summary": ""}
    retrieve_query = f"{ticket.get('title', '')} {ticket.get('summary', '')} {query}"
    hits = retrieve(retrieve_query, k=k)
    return {
        "ticket_id": ticket_id,
        "retrieve_query": retrieve_query.strip(),
        "rag_settings": rag_settings.effective(),
        "hits": [
            {
                "source": h["source"],
                "chunk_index": h.get("chunk_index", 0),
                "char_len": h.get("char_len", len(h["text"])),
                "score": h.get("score"),
                "preview": re.sub(r"\s+", " ", h["text"])[:220],
            }
            for h in hits
        ],
    }