"""RAG chunking and retrieval settings."""

from knowledge.chunking import chunk_text
from knowledge import ingest, preview_retrieval
import rag_settings


def test_fine_chunks_exceed_coarse_for_long_doc():
    long = "word " * 800
    fine = chunk_text(long, max_chars=280, overlap_chars=0)
    coarse = chunk_text(long, max_chars=1400, overlap_chars=0)
    assert len(fine) > len(coarse) >= 1


def test_paragraph_mode_one_chunk_per_para():
    text = "Para one.\n\nPara two.\n\nPara three."
    chunks = chunk_text(text, max_chars=60_000, overlap_chars=0)
    assert len(chunks) == 3


def test_ingest_respects_preset(as_chapter, monkeypatch):
    as_chapter(2)
    monkeypatch.setattr(rag_settings, "effective", lambda: {**rag_settings.DEFAULTS, "chunk_max_chars": 280})
    n_fine = ingest()
    monkeypatch.setattr(
        rag_settings,
        "effective",
        lambda: {**rag_settings.DEFAULTS, "chunk_max_chars": 1400, "chunk_overlap_chars": 0},
    )
    n_coarse = ingest()
    assert n_fine > n_coarse
    assert n_coarse > 0


def test_retrieve_preview_inc_1042(as_chapter):
    as_chapter(2)
    ingest()
    out = preview_retrieval("INC-1042", "first five minutes gateway")
    assert out["hits"]
    assert any("api-gateway-5xx" in h["source"] for h in out["hits"])