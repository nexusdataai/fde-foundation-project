"""Chapter 2 — runbook RAG backed by Postgres pgvector (in-memory fallback offline)."""

from __future__ import annotations

import hashlib
import math
import re
from pathlib import Path
from typing import Any

from incident_copilot.config import settings
from incident_copilot.data import pgvector

DIM = 64
_CHUNKS: list[dict] = []
_LAST_INDEX: dict[str, Any] = {"store": "unknown", "documents": [], "total_chunks": 0}


def _runbooks_dir() -> Path:
    if settings.runbooks_dir:
        return Path(settings.runbooks_dir)
    here = Path(__file__).resolve()
    return here.parents[4] / "data" / "runbooks"


def _embed(text: str) -> list[float]:
    return pgvector.embed(text)


def _cosine(a: list[float], b: list[float]) -> float:
    return sum(x * y for x, y in zip(a, b, strict=True))


def _ingest_memory(root: Path) -> int:
    global _CHUNKS
    _CHUNKS = []
    for path in sorted(root.glob("*.md")):
        text = path.read_text(encoding="utf-8")
        paras = [p.strip() for p in re.split(r"\n\s*\n", text) if p.strip()]
        digest = hashlib.sha256(text.encode()).hexdigest()
        for i, para in enumerate(paras):
            _CHUNKS.append(
                {
                    "id": f"{path.stem}-{i}",
                    "source": path.name,
                    "text": para,
                    "vector": _embed(para),
                }
            )
        _LAST_INDEX["documents"].append(
            {"source": path.name, "sha256": digest[:12] + "…", "chunks": len(paras)}
        )
    return len(_CHUNKS)


def ingest() -> int:
    global _LAST_INDEX
    root = _runbooks_dir()
    _LAST_INDEX = {"store": "in_memory_lexical", "documents": [], "total_chunks": 0}
    if not root.exists():
        return 0

    if settings.postgres_dsn and pgvector.ensure_schema():
        count, docs = pgvector.index_runbooks(root)
        if count > 0 or docs:
            _LAST_INDEX = {
                "store": "postgres_pgvector",
                "documents": docs,
                "total_chunks": count,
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
    return {"store": store, "documents": docs, "total_chunks": total}


def chunk_count() -> int:
    if _LAST_INDEX.get("store") == "postgres_pgvector":
        n = pgvector.chunk_count_db()
        if n:
            return n
    return len(_CHUNKS)


def retrieve(query: str, k: int = 3) -> list[dict]:
    if _LAST_INDEX.get("store") == "postgres_pgvector" and pgvector.ready():
        hits = pgvector.retrieve_db(query, k)
        if hits:
            return hits
    if not _CHUNKS:
        ingest()
    q = _embed(query)
    ranked = sorted(_CHUNKS, key=lambda c: _cosine(q, c["vector"]), reverse=True)
    return [{"source": c["source"], "text": c["text"]} for c in ranked[:k]]


def context_builder(ticket: dict, query: str, memory: list[str]) -> tuple[str, list[str]]:
    hits = retrieve(f"{ticket.get('title', '')} {ticket.get('summary', '')} {query}")
    citations = [h["source"] for h in hits]
    parts = [
        f"Ticket {ticket.get('id')}: {ticket.get('title')}\n{ticket.get('summary')}",
        "Recent memory:\n" + ("\n".join(memory[-5:]) or "(none)"),
        "Runbooks:\n" + "\n\n".join(f"[{h['source']}] {h['text']}" for h in hits),
        f"Operator question: {query}",
    ]
    return "\n\n".join(parts), citations