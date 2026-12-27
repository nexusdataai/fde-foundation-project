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


def _ingest_memory_with_params(root: Path, max_chars: int, overlap: int) -> int:
    global _CHUNKS
    _CHUNKS = []
    for path in sorted(root.glob("*.md")):
        text = path.read_text(encoding="utf-8")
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
    return len(_CHUNKS)


def _ingest_memory(root: Path) -> int:
    max_chars, overlap = _chunk_params()
    n = _ingest_memory_with_params(root, max_chars, overlap)
    documents: list[dict[str, Any]] = []
    by_source: dict[str, list[int]] = {}
    for c in _CHUNKS:
        by_source.setdefault(c["source"], []).append(c.get("char_len", len(c["text"])))
    for source, lens in sorted(by_source.items()):
        documents.append(
            {
                "source": source,
                "chunks": len(lens),
                "avg_char_len": round(sum(lens) / len(lens)) if lens else 0,
                "max_char_len": max(lens) if lens else 0,
            }
        )
    _LAST_INDEX["documents"] = documents
    return n


def ingest() -> int:
    global _LAST_INDEX
    root = _runbooks_dir()
    eff = rag_settings.effective()
    fallback_reason = "unknown"
    _LAST_INDEX = {
        "store": "in_memory_lexical",
        "documents": [],
        "total_chunks": 0,
        "rag_settings": eff,
        "store_reason": None,
    }
    if not root.exists():
        _LAST_INDEX["store_reason"] = "runbooks directory missing"
        return 0

    if settings.postgres_dsn:
        if not pgvector.ensure_schema():
            fallback_reason = "Postgres/pgvector schema not ready (check POSTGRES_DSN and vector extension)"
        else:
            count, docs = pgvector.index_runbooks(root, eff["chunk_max_chars"], eff["chunk_overlap_chars"])
            if count > 0 or docs:
                _LAST_INDEX = {
                    "store": "postgres_pgvector",
                    "documents": docs,
                    "total_chunks": count,
                    "rag_settings": eff,
                    "store_reason": None,
                }
                return count
            fallback_reason = "pgvector index returned no chunks"
    else:
        fallback_reason = "POSTGRES_DSN not set — using in-process vectors for offline labs"

    total = _ingest_memory(root)
    _LAST_INDEX["total_chunks"] = total
    _LAST_INDEX["store_reason"] = fallback_reason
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
        "store_reason": _LAST_INDEX.get("store_reason"),
        "postgres_ready": bool(settings.postgres_dsn and pgvector.ready()),
    }


def pgvector_store_lab() -> dict[str, Any]:
    status = indexing_status()
    return {
        **status,
        "pgvector": pgvector.introspection(),
    }


def pgvector_search_lab(query: str, k: int | None = None) -> dict[str, Any]:
    top_k = k if k is not None else rag_settings.effective()["retrieve_top_k"]
    preview = pgvector.search_lab_preview(query, top_k)
    preview["active_store"] = _LAST_INDEX.get("store", "unknown")
    preview["postgres_ready"] = bool(settings.postgres_dsn and pgvector.ready())
    return preview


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
    system = prompts.ch2_rag_system_prompt() if hasattr(prompts, "ch2_rag_system_prompt") else ""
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


def _format_hits(hits: list[dict]) -> list[dict[str, Any]]:
    return [
        {
            "source": h["source"],
            "chunk_index": h.get("chunk_index", 0),
            "char_len": h.get("char_len", len(h.get("text", ""))),
            "score": h.get("score"),
            "preview": re.sub(r"\s+", " ", h.get("text", ""))[:280],
        }
        for h in hits
    ]


def _safe_runbook_path(source: str) -> Path | None:
    name = Path(source).name
    if name != source or not name.endswith(".md"):
        return None
    root = _runbooks_dir().resolve()
    path = (root / name).resolve()
    if not str(path).startswith(str(root)):
        return None
    if not path.is_file():
        return None
    return path


def read_runbook_document(source: str) -> dict[str, Any]:
    path = _safe_runbook_path(source)
    if not path:
        return {"error": "document not found", "source": source}
    text = path.read_text(encoding="utf-8")
    return {
        "source": path.name,
        "char_len": len(text),
        "content": text,
    }


def _simulate_retrieval_variants(
    ticket_id: str,
    message: str,
    variant_specs: list[dict[str, Any]],
) -> dict[str, Any]:
    from store import get_ticket

    ticket = get_ticket(ticket_id) or {"id": ticket_id, "title": message, "summary": ""}
    retrieve_query = f"{ticket.get('title', '')} {ticket.get('summary', '')} {message}".strip()
    root = _runbooks_dir()
    if not root.exists():
        return {"retrieve_query": retrieve_query, "comparisons": [], "error": "no runbooks dir"}

    saved_chunks = list(_CHUNKS)
    saved_index = dict(_LAST_INDEX)
    comparisons: list[dict[str, Any]] = []
    try:
        for spec in variant_specs:
            label = str(spec.get("label") or "variant")
            max_chars = int(spec.get("chunk_max_chars") or 520)
            overlap = int(spec.get("chunk_overlap_chars") or 0)
            top_k = int(spec.get("retrieve_top_k") or 3)
            max_chars = max(120, min(max_chars, 20_000))
            overlap = max(0, min(overlap, max_chars // 2))
            top_k = max(1, min(top_k, 8))
            total = _ingest_memory_with_params(root, max_chars, overlap)
            hits = retrieve(retrieve_query, k=top_k)
            comparisons.append(
                {
                    "label": label,
                    "preset": spec.get("preset"),
                    "settings": {
                        "chunk_max_chars": max_chars,
                        "chunk_overlap_chars": overlap,
                        "retrieve_top_k": top_k,
                    },
                    "chunks_indexed": total,
                    "hits": _format_hits(hits),
                }
            )
    finally:
        _CHUNKS.clear()
        _CHUNKS.extend(saved_chunks)
        _LAST_INDEX.clear()
        _LAST_INDEX.update(saved_index)

    return {
        "ticket_id": ticket_id,
        "retrieve_query": retrieve_query,
        "comparisons": comparisons,
        "note": "Simulated in-memory re-chunk; save settings and Reindex on Document index to apply to the live store.",
    }


def compare_presets_for_query(
    ticket_id: str,
    message: str,
    preset_names: list[str] | None = None,
) -> dict[str, Any]:
    names = preset_names or ["fine", "coarse"]
    specs: list[dict[str, Any]] = []
    for name in names:
        preset = rag_settings.PRESETS.get(name)
        if not preset:
            continue
        specs.append({"label": name, "preset": name, **preset})
    return _simulate_retrieval_variants(ticket_id, message, specs)


def compare_custom_variants(
    ticket_id: str,
    message: str,
    variants: list[dict[str, Any]],
) -> dict[str, Any]:
    return _simulate_retrieval_variants(ticket_id, message, variants)


def knowledge_query_lab(ticket_id: str, message: str, *, model: str = "claude") -> dict[str, Any]:
    """Full RAG path for the Knowledge Query tab: retrieval + mock/live copilot answer."""
    from agents import prompts
    from data.memory import recall
    import llm
    from store import get_ticket

    preview = preview_retrieval(ticket_id, message)
    ticket = get_ticket(ticket_id) or {"id": ticket_id, "title": message, "summary": ""}
    user_prompt, citations = context_builder(ticket, message, recall(ticket_id))
    answer = llm.complete(model, user_prompt, prompts.ch2_rag_system_prompt())
    return {
        **preview,
        "citations": citations,
        "copilot_answer": answer,
        "context_char_len": len(user_prompt),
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
        "hits": _format_hits(hits),
    }