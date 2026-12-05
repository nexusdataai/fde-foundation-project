"""Chapter 2 — chunk runbooks, embed (hash fallback), retrieve from Qdrant or in-memory."""

from __future__ import annotations

import hashlib
import math
import re
from pathlib import Path

from incident_copilot.config import settings

DIM = 64
_CHUNKS: list[dict] = []


def _runbooks_dir() -> Path:
    if settings.runbooks_dir:
        return Path(settings.runbooks_dir)
    here = Path(__file__).resolve()
    return here.parents[4] / "data" / "runbooks"


def _embed(text: str) -> list[float]:
    vec = [0.0] * DIM
    for tok in re.findall(r"[a-z0-9]+", text.lower()):
        h = int(hashlib.sha256(tok.encode()).hexdigest(), 16)
        vec[h % DIM] += 1.0
    n = math.sqrt(sum(x * x for x in vec)) or 1.0
    return [x / n for x in vec]


def _cosine(a: list[float], b: list[float]) -> float:
    return sum(x * y for x, y in zip(a, b, strict=True))


def ingest() -> int:
    global _CHUNKS
    _CHUNKS = []
    root = _runbooks_dir()
    if not root.exists():
        return 0
    for path in sorted(root.glob("*.md")):
        text = path.read_text(encoding="utf-8")
        paras = [p.strip() for p in re.split(r"\n\s*\n", text) if p.strip()]
        for i, para in enumerate(paras):
            _CHUNKS.append(
                {
                    "id": f"{path.stem}-{i}",
                    "source": path.name,
                    "text": para,
                    "vector": _embed(para),
                }
            )
    _push_qdrant()
    return len(_CHUNKS)


def chunk_count() -> int:
    return len(_CHUNKS)


def _push_qdrant() -> None:
    if not settings.qdrant_url or not _CHUNKS:
        return
    try:
        import httpx

        col = "runbooks"
        httpx.put(
            f"{settings.qdrant_url}/collections/{col}",
            json={"vectors": {"size": DIM, "distance": "Cosine"}},
            timeout=10,
        )
        httpx.put(
            f"{settings.qdrant_url}/collections/{col}/points",
            json={
                "points": [
                    {"id": i, "vector": c["vector"], "payload": {"source": c["source"], "text": c["text"]}}
                    for i, c in enumerate(_CHUNKS)
                ]
            },
            timeout=20,
        )
    except Exception:
        pass


def retrieve(query: str, k: int = 3) -> list[dict]:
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