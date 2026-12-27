"""Postgres + pgvector runbook index (external RAG store)."""

from __future__ import annotations

import hashlib
import math
import re
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Iterator

from config import settings
from knowledge.chunking import chunk_document

DIM = 64


def embed(text: str) -> list[float]:
    vec = [0.0] * DIM
    for tok in re.findall(r"[a-z0-9]+", text.lower()):
        h = int(hashlib.sha256(tok.encode()).hexdigest(), 16)
        vec[h % DIM] += 1.0
    n = math.sqrt(sum(x * x for x in vec)) or 1.0
    return [x / n for x in vec]


_RETRIEVAL_SQL = """
SELECT source, chunk_index, body, char_len,
       1 - (embedding <=> %s::vector) AS score
FROM runbook_chunks
ORDER BY embedding <=> %s::vector
LIMIT %s
"""


def mask_dsn(dsn: str) -> str:
    if not dsn:
        return ""
    try:
        from urllib.parse import urlparse, urlunparse

        p = urlparse(dsn)
        if p.password:
            netloc = f"{p.username or ''}:****@{p.hostname or ''}"
            if p.port:
                netloc += f":{p.port}"
            return urlunparse((p.scheme, netloc, p.path, "", "", ""))
    except Exception:
        pass
    return dsn.split("@", 1)[-1] if "@" in dsn else "(configured)"


def _conn():
    if not settings.postgres_dsn:
        return None
    try:
        import psycopg

        conn = psycopg.connect(settings.postgres_dsn)
        try:
            from pgvector.psycopg import register_vector

            register_vector(conn)
        except ImportError:
            pass
        return conn
    except Exception:
        return None


def ensure_extension() -> bool:
    """CREATE EXTENSION must run outside a normal transaction on some clusters."""
    if not settings.postgres_dsn:
        return False
    try:
        import psycopg

        conn = psycopg.connect(settings.postgres_dsn)
        conn.autocommit = True
        try:
            from pgvector.psycopg import register_vector

            register_vector(conn)
        except ImportError:
            pass
        with conn.cursor() as cur:
            cur.execute("CREATE EXTENSION IF NOT EXISTS vector")
        conn.close()
        return True
    except Exception:
        return False


@contextmanager
def connection() -> Iterator[Any]:
    conn = _conn()
    if conn is None:
        yield None
        return
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def ready() -> bool:
    with connection() as conn:
        if conn is None:
            return False
        try:
            with conn.cursor() as cur:
                cur.execute("SELECT 1 FROM pg_extension WHERE extname = 'vector'")
                return cur.fetchone() is not None
        except Exception:
            return False


def ensure_schema() -> bool:
    if not settings.postgres_dsn:
        return False
    if not ensure_extension():
        return False
    with connection() as conn:
        if conn is None:
            return False
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT 1 FROM information_schema.columns
                WHERE table_schema = 'public'
                  AND table_name = 'runbook_chunks'
                  AND column_name = 'embedding'
                """
            )
            if cur.fetchone() is None:
                cur.execute(
                    """
                    SELECT 1 FROM information_schema.tables
                    WHERE table_schema = 'public' AND table_name = 'runbook_chunks'
                    """
                )
                if cur.fetchone() is not None:
                    cur.execute("DROP TABLE IF EXISTS runbook_chunks CASCADE")
                    cur.execute("DROP TABLE IF EXISTS runbook_documents CASCADE")
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS runbook_documents (
                    source TEXT PRIMARY KEY,
                    sha256 TEXT NOT NULL,
                    chunk_count INT NOT NULL DEFAULT 0,
                    avg_char_len INT NOT NULL DEFAULT 0,
                    max_char_len INT NOT NULL DEFAULT 0,
                    indexed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                )
                """
            )
            cur.execute(
                f"""
                CREATE TABLE IF NOT EXISTS runbook_chunks (
                    id SERIAL PRIMARY KEY,
                    source TEXT NOT NULL,
                    chunk_index INT NOT NULL,
                    body TEXT NOT NULL,
                    char_len INT NOT NULL DEFAULT 0,
                    embedding vector({DIM}) NOT NULL,
                    UNIQUE (source, chunk_index)
                )
                """
            )
            cur.execute(
                """
                ALTER TABLE runbook_chunks
                ADD COLUMN IF NOT EXISTS char_len INT NOT NULL DEFAULT 0
                """
            )
            cur.execute(
                """
                ALTER TABLE runbook_documents
                ADD COLUMN IF NOT EXISTS avg_char_len INT NOT NULL DEFAULT 0
                """
            )
            cur.execute(
                """
                ALTER TABLE runbook_documents
                ADD COLUMN IF NOT EXISTS max_char_len INT NOT NULL DEFAULT 0
                """
            )
            try:
                cur.execute(
                    """
                    CREATE INDEX IF NOT EXISTS runbook_chunks_embedding_idx
                    ON runbook_chunks USING hnsw (embedding vector_cosine_ops)
                    """
                )
            except Exception:
                pass
        return True


def index_runbooks(root: Path, max_chars: int, overlap_chars: int) -> tuple[int, list[dict[str, Any]]]:
    """Chunk markdown runbooks, embed, and upsert into pgvector."""
    if not ensure_schema():
        return 0, []
    documents: list[dict[str, Any]] = []
    total_chunks = 0
    with connection() as conn:
        if conn is None:
            return 0, []
        for path in sorted(root.glob("*.md")):
            text = path.read_text(encoding="utf-8")
            digest = hashlib.sha256(text.encode()).hexdigest()
            doc_chunks = chunk_document(text, max_chars, overlap_chars)
            with conn.cursor() as cur:
                cur.execute(
                    "DELETE FROM runbook_chunks WHERE source = %s",
                    (path.name,),
                )
                for row in doc_chunks:
                    body = row["body"]
                    vec = embed(body)
                    cur.execute(
                        """
                        INSERT INTO runbook_chunks (source, chunk_index, body, char_len, embedding)
                        VALUES (%s, %s, %s, %s, %s)
                        ON CONFLICT (source, chunk_index) DO UPDATE
                          SET body = EXCLUDED.body,
                              char_len = EXCLUDED.char_len,
                              embedding = EXCLUDED.embedding
                        """,
                        (path.name, row["chunk_index"], body, row["char_len"], vec),
                    )
                char_lens = [c["char_len"] for c in doc_chunks]
                avg_len = round(sum(char_lens) / len(char_lens)) if char_lens else 0
                max_len = max(char_lens) if char_lens else 0
                cur.execute(
                    """
                    INSERT INTO runbook_documents (source, sha256, chunk_count, avg_char_len, max_char_len, indexed_at)
                    VALUES (%s, %s, %s, %s, %s, NOW())
                    ON CONFLICT (source) DO UPDATE SET
                      sha256 = EXCLUDED.sha256,
                      chunk_count = EXCLUDED.chunk_count,
                      avg_char_len = EXCLUDED.avg_char_len,
                      max_char_len = EXCLUDED.max_char_len,
                      indexed_at = NOW()
                    """,
                    (path.name, digest, len(doc_chunks), avg_len, max_len),
                )
            documents.append(
                {
                    "source": path.name,
                    "sha256": digest[:12] + "…",
                    "chunks": len(doc_chunks),
                    "avg_char_len": avg_len,
                    "max_char_len": max_len,
                }
            )
            total_chunks += len(doc_chunks)
    return total_chunks, documents


def chunk_count_db() -> int:
    with connection() as conn:
        if conn is None:
            return 0
        with conn.cursor() as cur:
            cur.execute("SELECT COUNT(*) FROM runbook_chunks")
            row = cur.fetchone()
            return int(row[0]) if row else 0


def list_documents() -> list[dict[str, Any]]:
    with connection() as conn:
        if conn is None:
            return []
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT source, chunk_count, avg_char_len, max_char_len,
                       indexed_at::text, left(sha256, 12) AS sha_prefix
                FROM runbook_documents ORDER BY source
                """
            )
            rows = cur.fetchall()
            return [
                {
                    "source": r[0],
                    "chunks": r[1],
                    "avg_char_len": r[2],
                    "max_char_len": r[3],
                    "indexed_at": r[4],
                    "sha256": f"{r[5]}…",
                }
                for r in rows
            ]


def list_chunks(source: str, limit: int = 40) -> list[dict]:
    with connection() as conn:
        if conn is None:
            return []
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT chunk_index, char_len, left(body, 160)
                FROM runbook_chunks
                WHERE source = %s
                ORDER BY chunk_index
                LIMIT %s
                """,
                (source, limit),
            )
            return [
                {
                    "source": source,
                    "chunk_index": row[0],
                    "char_len": row[1],
                    "preview": (row[2] or "").replace("\n", " "),
                }
                for row in cur.fetchall()
            ]


def retrieve_db(query: str, k: int = 3) -> list[dict]:
    q = embed(query)
    with connection() as conn:
        if conn is None:
            return []
        with conn.cursor() as cur:
            cur.execute(_RETRIEVAL_SQL, (q, q, k))
            return [
                {
                    "source": row[0],
                    "chunk_index": row[1],
                    "text": row[2],
                    "char_len": row[3],
                    "score": round(float(row[4]), 4) if row[4] is not None else None,
                }
                for row in cur.fetchall()
            ]


def search_lab_preview(query: str, k: int = 4) -> dict[str, Any]:
    """Expose retrieval SQL, embedding summary, hits, and EXPLAIN for the Knowledge PG tab."""
    text = query.strip()
    k = max(1, min(int(k), 12))
    q = embed(text)
    preview_dims = [round(x, 4) for x in q[:8]]
    hits = retrieve_db(text, k) if ready() else []
    plan = ""
    with connection() as conn:
        if conn is not None and ready():
            with conn.cursor() as cur:
                cur.execute(f"EXPLAIN {_RETRIEVAL_SQL}", (q, q, k))
                plan = "\n".join(str(row[0]) for row in cur.fetchall())
    return {
        "query_text": text,
        "top_k": k,
        "embedding": {
            "dimensions": DIM,
            "method": "Lab embedder: normalized token hash buckets (not an API model).",
            "preview": preview_dims,
        },
        "sql": _RETRIEVAL_SQL.strip(),
        "sql_params": [
            "query_embedding ::vector (bound twice for score + ORDER BY)",
            "query_embedding ::vector",
            "limit integer",
        ],
        "distance": "cosine via pgvector <=> (lower distance = closer)",
        "score": "1 - distance (shown as similarity in the UI)",
        "hits": [
            {
                "source": h["source"],
                "chunk_index": h["chunk_index"],
                "char_len": h["char_len"],
                "score": h.get("score"),
                "preview": re.sub(r"\s+", " ", h.get("text", ""))[:240],
            }
            for h in hits
        ],
        "explain_plan": plan,
        "psql_hint": (
            "In psql, register the same embedding as a vector literal, then run the SELECT above "
            f"with ORDER BY embedding <=> '{preview_dims[0]},…'::vector LIMIT {k}. "
            "The API binds the full {DIM}-dimensional vector via psycopg + pgvector."
        ).replace("{DIM}", str(DIM)),
    }


def introspection() -> dict[str, Any]:
    """Schema and row counts for the PG vector store."""
    base: dict[str, Any] = {
        "configured": bool(settings.postgres_dsn),
        "dsn": mask_dsn(settings.postgres_dsn),
        "ready": ready(),
        "embedding_dimensions": DIM,
        "distance_operator": "<=> (cosine)",
        "index": "runbook_chunks_embedding_idx — HNSW on embedding vector_cosine_ops (when supported)",
        "tables": [
            {
                "name": "runbook_documents",
                "role": "One row per runbook file: sha256, chunk stats, indexed_at.",
            },
            {
                "name": "runbook_chunks",
                "role": "One row per chunk: body text, char_len, embedding vector(64), unique (source, chunk_index).",
            },
        ],
        "retrieval_sql": _RETRIEVAL_SQL.strip(),
        "ingest_pipeline": [
            "Read markdown from data/runbooks/*.md",
            "Chunk with active RAG settings (max chars + overlap)",
            "embed(chunk_body) → vector(64)",
            "UPSERT runbook_chunks + runbook_documents",
        ],
        "chunk_count": 0,
        "document_count": 0,
        "extension_version": None,
    }
    with connection() as conn:
        if conn is None:
            return base
        with conn.cursor() as cur:
            try:
                cur.execute("SELECT extversion FROM pg_extension WHERE extname = 'vector'")
                row = cur.fetchone()
                if row:
                    base["extension_version"] = row[0]
            except Exception:
                pass
            cur.execute("SELECT COUNT(*) FROM runbook_chunks")
            base["chunk_count"] = int(cur.fetchone()[0] or 0)
            cur.execute("SELECT COUNT(*) FROM runbook_documents")
            base["document_count"] = int(cur.fetchone()[0] or 0)
            cur.execute(
                """
                SELECT indexname, indexdef
                FROM pg_indexes
                WHERE tablename IN ('runbook_chunks', 'runbook_documents')
                ORDER BY indexname
                """
            )
            base["indexes"] = [{"name": r[0], "definition": r[1]} for r in cur.fetchall()]
    return base