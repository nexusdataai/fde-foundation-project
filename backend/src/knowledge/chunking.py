"""Runbook chunking for RAG — tunable size/overlap for Foundation labs."""

from __future__ import annotations

import re
from typing import Any


def _split_long(text: str, max_chars: int, overlap_chars: int) -> list[str]:
    if len(text) <= max_chars:
        return [text]
    parts: list[str] = []
    start = 0
    while start < len(text):
        end = min(start + max_chars, len(text))
        if end < len(text):
            slice_ = text[start:end]
            break_at = max(slice_.rfind(". "), slice_.rfind("\n"), slice_.rfind("; "))
            if break_at > max_chars // 3:
                end = start + break_at + 1
        chunk = text[start:end].strip()
        if chunk:
            parts.append(chunk)
        if end >= len(text):
            break
        start = max(end - overlap_chars, start + 1) if overlap_chars else end
    return parts


def chunk_text(text: str, max_chars: int, overlap_chars: int = 0) -> list[str]:
    """
    Split markdown/plain runbook text into retrieval chunks.

    - Paragraphs (blank-line separated) are merged up to max_chars.
    - Oversized paragraphs are split with optional character overlap.
  - max_chars >= 50_000 → one chunk per paragraph (legacy paragraph mode).
    """
    if max_chars >= 50_000:
        return [p.strip() for p in re.split(r"\n\s*\n", text.strip()) if p.strip()]

    max_chars = max(120, min(max_chars, 20_000))
    overlap_chars = max(0, min(overlap_chars, max_chars // 2))

    paras = [p.strip() for p in re.split(r"\n\s*\n", text.strip()) if p.strip()]
    chunks: list[str] = []
    buf = ""

    for para in paras:
        if len(para) > max_chars:
            if buf.strip():
                chunks.append(buf.strip())
                buf = ""
            chunks.extend(_split_long(para, max_chars, overlap_chars))
            continue
        candidate = f"{buf}\n\n{para}".strip() if buf else para
        if len(candidate) <= max_chars:
            buf = candidate
        else:
            if buf.strip():
                chunks.append(buf.strip())
            buf = para

    if buf.strip():
        chunks.append(buf.strip())
    return chunks


def chunk_document(text: str, max_chars: int, overlap_chars: int = 0) -> list[dict[str, Any]]:
    """Chunks with metadata for indexing UI and retrieve preview."""
    out: list[dict[str, Any]] = []
    for i, body in enumerate(chunk_text(text, max_chars, overlap_chars)):
        preview = body.replace("\n", " ")
        if len(preview) > 160:
            preview = preview[:157] + "…"
        out.append(
            {
                "chunk_index": i,
                "char_len": len(body),
                "preview": preview,
                "body": body,
            }
        )
    return out