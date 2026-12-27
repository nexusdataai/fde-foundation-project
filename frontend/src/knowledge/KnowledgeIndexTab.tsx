import { Fragment, useCallback, useState } from "react";

import { KnowledgeDocModal } from "./KnowledgeDocModal";

type DocRow = {
  source: string;
  chunks: number;
  avg_char_len?: number;
  max_char_len?: number;
};

type ChunkRow = {
  chunk_index: number;
  char_len: number;
  preview: string;
};

export function KnowledgeIndexTab({
  apiBase,
  store,
  totalChunks,
  documents,
  ragSettings,
  busy,
  onReindex,
  onRefresh,
  storeReason,
}: {
  apiBase: string;
  store?: string;
  storeReason?: string | null;
  totalChunks: number;
  documents: DocRow[];
  ragSettings?: { chunk_max_chars: number; chunk_overlap_chars: number; retrieve_top_k: number };
  busy: boolean;
  onReindex: () => Promise<void>;
  onRefresh: () => Promise<void>;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const [chunks, setChunks] = useState<ChunkRow[]>([]);
  const [chunksBusy, setChunksBusy] = useState(false);
  const [modalSource, setModalSource] = useState<string | null>(null);
  const [modalContent, setModalContent] = useState<string | null>(null);
  const [modalCharLen, setModalCharLen] = useState<number | undefined>();
  const [modalBusy, setModalBusy] = useState(false);

  const toggleDoc = useCallback(
    async (source: string) => {
      if (expanded === source) {
        setExpanded(null);
        setChunks([]);
        return;
      }
      setExpanded(source);
      setChunksBusy(true);
      try {
        const res = await fetch(`${apiBase}/v1/knowledge/chunks/${encodeURIComponent(source)}?limit=48`);
        const data = await res.json();
        setChunks(Array.isArray(data.chunks) ? data.chunks : []);
      } finally {
        setChunksBusy(false);
      }
    },
    [apiBase, expanded],
  );

  const openSource = useCallback(
    async (source: string) => {
      setModalSource(source);
      setModalContent(null);
      setModalBusy(true);
      try {
        const res = await fetch(`${apiBase}/v1/knowledge/documents/${encodeURIComponent(source)}`);
        const data = await res.json();
        if (data.error) throw new Error(String(data.error));
        setModalContent(typeof data.content === "string" ? data.content : "");
        setModalCharLen(typeof data.char_len === "number" ? data.char_len : undefined);
      } catch {
        setModalContent("Could not load source file.");
      } finally {
        setModalBusy(false);
      }
    },
    [apiBase],
  );

  return (
    <div className="nx-knowledge-tab">
      <KnowledgeDocModal
        source={modalSource}
        content={modalContent}
        charLen={modalCharLen}
        loading={modalBusy}
        onClose={() => {
          setModalSource(null);
          setModalContent(null);
        }}
      />

      <div className="nx-knowledge-tab__head">
        <div>
          <h2 className="nx-reasoning-title">Document index</h2>
          <p className="nx-reasoning-lede">
            Every runbook in <code>data/runbooks</code> is chunked and embedded into Postgres pgvector when{" "}
            <code>POSTGRES_DSN</code> is available. Expand a row for indexed chunks, or open the original markdown
            source.
          </p>
        </div>
        <div className="nx-knowledge-tab__actions">
          <button type="button" className="nx-btn nx-btn--ghost nx-btn--sm" disabled={busy} onClick={() => void onRefresh()}>
            Refresh
          </button>
          <button type="button" className="nx-btn nx-btn--secondary nx-btn--sm" disabled={busy} onClick={() => void onReindex()}>
            {busy ? "Reindexing…" : "Reindex corpus"}
          </button>
        </div>
      </div>

      <div className="nx-knowledge-summary">
        <span className="nx-knowledge-summary__pill">
          Store{" "}
          <strong>
            {store === "postgres_pgvector"
              ? "Postgres + pgvector"
              : store === "in_memory_lexical"
                ? "In-memory (fallback)"
                : (store ?? "—")}
          </strong>
        </span>
        <span className="nx-knowledge-summary__pill">
          Chunks <strong>{totalChunks}</strong>
        </span>
        {ragSettings ? (
          <span className="nx-knowledge-summary__pill">
            Settings{" "}
            <strong>
              max {ragSettings.chunk_max_chars} · overlap {ragSettings.chunk_overlap_chars} · top-k{" "}
              {ragSettings.retrieve_top_k}
            </strong>
          </span>
        ) : null}
      </div>
      {storeReason && store !== "postgres_pgvector" ? (
        <p className="nx-knowledge-pg-fallback nx-knowledge-tab__fallback">{storeReason}</p>
      ) : null}

      <div className="nx-knowledge-table-wrap">
        <table className="nx-knowledge-table">
          <thead>
            <tr>
              <th className="nx-knowledge-table__col-expand" aria-label="Expand" />
              <th>Runbook</th>
              <th>Chunks</th>
              <th>Avg size</th>
              <th>Max size</th>
              <th className="nx-knowledge-table__col-actions" aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {documents.map((d) => {
              const open = expanded === d.source;
              return (
                <Fragment key={d.source}>
                  <tr className={`nx-knowledge-table__row${open ? " is-open" : ""}`}>
                    <td>
                      <button
                        type="button"
                        className={`nx-row-chevron${open ? " is-open" : ""}`}
                        aria-expanded={open}
                        onClick={() => void toggleDoc(d.source)}
                      >
                        <span aria-hidden>›</span>
                      </button>
                    </td>
                    <td className="nx-knowledge-table__source">{d.source}</td>
                    <td>{d.chunks}</td>
                    <td>{d.avg_char_len ?? "—"}</td>
                    <td>{d.max_char_len ?? "—"}</td>
                    <td>
                      <button
                        type="button"
                        className="nx-btn nx-btn--ghost nx-btn--sm"
                        onClick={() => void openSource(d.source)}
                      >
                        Source
                      </button>
                    </td>
                  </tr>
                  {open ? (
                    <tr className="nx-knowledge-table__detail">
                      <td colSpan={6}>
                        <div className="nx-knowledge-detail-toolbar">
                          <span className="nx-knowledge-detail-toolbar__label">Indexed chunks</span>
                          <button
                            type="button"
                            className="nx-btn nx-btn--secondary nx-btn--sm"
                            onClick={() => void openSource(d.source)}
                          >
                            View original document
                          </button>
                        </div>
                        {chunksBusy ? (
                          <p className="nx-empty-copy">Loading chunks…</p>
                        ) : (
                          <ul className="nx-knowledge-chunk-list">
                            {chunks.map((c) => (
                              <li key={c.chunk_index}>
                                <span className="nx-knowledge-chunk-list__meta">
                                  #{c.chunk_index} · {c.char_len} chars
                                </span>
                                <p className="nx-knowledge-chunk-list__preview">{c.preview}</p>
                              </li>
                            ))}
                          </ul>
                        )}
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              );
            })}
          </tbody>
        </table>
        {documents.length === 0 ? <p className="nx-empty-copy nx-knowledge-empty">No documents indexed yet. Run Reindex.</p> : null}
      </div>
    </div>
  );
}