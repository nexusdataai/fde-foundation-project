import { useCallback, useEffect, useState, type FormEvent, type KeyboardEvent } from "react";

type PgMeta = {
  store?: string;
  store_reason?: string | null;
  postgres_ready?: boolean;
  total_chunks?: number;
  pgvector?: {
    configured?: boolean;
    dsn?: string;
    ready?: boolean;
    embedding_dimensions?: number;
    extension_version?: string | null;
    chunk_count?: number;
    document_count?: number;
    distance_operator?: string;
    index?: string;
    ingest_pipeline?: string[];
    tables?: { name: string; role: string }[];
    indexes?: { name: string; definition: string }[];
    retrieval_sql?: string;
  };
  error?: string;
};

type SearchPreview = {
  query_text?: string;
  top_k?: number;
  active_store?: string;
  postgres_ready?: boolean;
  embedding?: { dimensions?: number; method?: string; preview?: number[] };
  sql?: string;
  sql_params?: string[];
  distance?: string;
  score?: string;
  psql_hint?: string;
  explain_plan?: string;
  hits?: {
    source: string;
    chunk_index: number;
    char_len: number;
    score?: number;
    preview: string;
  }[];
  error?: string;
};

function storeLabel(store?: string): string {
  if (store === "postgres_pgvector") return "Postgres + pgvector";
  if (store === "in_memory_lexical") return "In-memory (fallback)";
  return store ?? "—";
}

export function KnowledgePgVectorTab({
  apiBase,
  busy,
  onReindex,
}: {
  apiBase: string;
  busy: boolean;
  onReindex: () => Promise<void>;
}) {
  const [meta, setMeta] = useState<PgMeta | null>(null);
  const [metaErr, setMetaErr] = useState("");
  const [draft, setDraft] = useState("What should I check in the first five minutes?");
  const [searchBusy, setSearchBusy] = useState(false);
  const [preview, setPreview] = useState<SearchPreview | null>(null);
  const [searchErr, setSearchErr] = useState("");

  const loadMeta = useCallback(async () => {
    setMetaErr("");
    try {
      const res = await fetch(`${apiBase}/v1/knowledge/pgvector`);
      const data = (await res.json()) as PgMeta;
      if (!res.ok || data.error) throw new Error(data.error ?? `HTTP ${res.status}`);
      setMeta(data);
    } catch (e) {
      setMetaErr(String(e));
    }
  }, [apiBase]);

  useEffect(() => {
    void loadMeta();
  }, [loadMeta]);

  const runSearch = useCallback(
    async (text: string) => {
      const q = text.trim();
      if (!q) return;
      setDraft(q);
      setSearchBusy(true);
      setSearchErr("");
      try {
        const res = await fetch(`${apiBase}/v1/knowledge/pgvector/search`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ query: q }),
        });
        const data = (await res.json()) as SearchPreview;
        if (!res.ok || data.error) throw new Error(data.error ?? `HTTP ${res.status}`);
        setPreview(data);
      } catch (e) {
        setSearchErr(String(e));
      } finally {
        setSearchBusy(false);
      }
    },
    [apiBase],
  );

  const pg = meta?.pgvector;
  const livePg = meta?.store === "postgres_pgvector";

  return (
    <div className="nx-knowledge-tab nx-knowledge-pg-page">
      <header className="nx-knowledge-pg-hero">
        <h2 className="nx-reasoning-title">Postgres pgvector store</h2>
        <p className="nx-reasoning-lede">
          Runbook chunks are embedded into <code>vector(64)</code> rows and ranked with cosine distance. Copilot
          retrieval uses the same query path whether you inspect it here or on the Query tab.
        </p>
      </header>

      {metaErr ? <div className="nx-alert nx-alert--error">{metaErr}</div> : null}
      {searchErr ? <div className="nx-alert nx-alert--error">{searchErr}</div> : null}

      <section className="nx-knowledge-pg-status" aria-label="Store status">
        <span className={`nx-knowledge-pg-badge${livePg ? " is-live" : ""}`}>{storeLabel(meta?.store)}</span>
        <span className="nx-knowledge-summary__pill">
          Postgres <strong>{pg?.ready ? "ready" : "offline"}</strong>
        </span>
        <span className="nx-knowledge-summary__pill">
          Chunks in DB <strong>{pg?.chunk_count ?? meta?.total_chunks ?? "—"}</strong>
        </span>
        {pg?.extension_version ? (
          <span className="nx-knowledge-summary__pill">
            pgvector <strong>v{pg.extension_version}</strong>
          </span>
        ) : null}
        <div className="nx-knowledge-pg-actions">
          <button type="button" className="nx-btn nx-btn--ghost nx-btn--sm" onClick={() => void loadMeta()}>
            Refresh
          </button>
          <button
            type="button"
            className="nx-btn nx-btn--secondary nx-btn--sm"
            disabled={busy}
            onClick={async () => {
              await onReindex();
              await loadMeta();
            }}
          >
            {busy ? "Reindexing…" : "Reindex into Postgres"}
          </button>
        </div>
        {!livePg && meta?.store_reason ? (
          <p className="nx-knowledge-pg-fallback">{meta.store_reason}</p>
        ) : null}
        {pg?.dsn ? <p className="nx-knowledge-pg-dsn">DSN target: {pg.dsn}</p> : null}
      </section>

      <div className="nx-knowledge-pg-grid">
        <section className="nx-knowledge-pg-card">
          <h3 className="nx-knowledge-pg-card__title">How rows are stored</h3>
          <ul className="nx-knowledge-pg-list">
            {(pg?.ingest_pipeline ?? []).map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ul>
          <dl className="nx-knowledge-pg-dl">
            <div>
              <dt>Embedding</dt>
              <dd>
                {pg?.embedding_dimensions ?? 64}-d · {pg?.distance_operator ?? "<=>"}
              </dd>
            </div>
            <div>
              <dt>Documents table</dt>
              <dd>{pg?.document_count ?? 0} runbooks</dd>
            </div>
          </dl>
          {(pg?.tables ?? []).map((t) => (
            <p key={t.name} className="nx-knowledge-pg-table-note">
              <strong>{t.name}</strong> — {t.role}
            </p>
          ))}
        </section>

        <section className="nx-knowledge-pg-card">
          <h3 className="nx-knowledge-pg-card__title">Native retrieval SQL</h3>
          <p className="nx-knowledge-pg-card__lede">
            The API embeds your question, binds it as <code>%s::vector</code>, and orders by cosine distance.
          </p>
          <pre className="nx-code-block nx-knowledge-pg-code">{preview?.sql ?? pg?.retrieval_sql ?? metaSqlPlaceholder}</pre>
          <p className="nx-knowledge-pg-card__lede">
            Parameters: query vector (twice), then <code>LIMIT top_k</code>.
          </p>
        </section>
      </div>

      <form
        className="nx-model-compare-composer nx-knowledge-opt-composer"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          void runSearch(draft);
        }}
      >
        <label className="nx-knowledge-opt-composer__label" htmlFor="pgvector-query">
          Test pgvector retrieval
        </label>
        <textarea
          id="pgvector-query"
          className="nx-model-compare-composer__input"
          rows={2}
          value={draft}
          disabled={searchBusy}
          placeholder="Natural-language query — embedded server-side, then matched in Postgres…"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e: KeyboardEvent<HTMLTextAreaElement>) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void runSearch(draft);
            }
          }}
        />
        <div className="nx-model-compare-composer__actions">
          <button type="submit" className="nx-btn nx-btn--primary" disabled={searchBusy || !draft.trim()}>
            {searchBusy ? "Running SQL…" : "Run vector search"}
          </button>
        </div>
      </form>

      {preview ? (
        <div className="nx-knowledge-pg-results">
          <div className="nx-model-compare-asked">
            <p className="nx-model-compare-asked__label">Embedded query text</p>
            <p className="nx-model-compare-asked__text">{preview.query_text}</p>
          </div>
          {preview.embedding ? (
            <p className="nx-knowledge-pg-embed">
              Vector preview (first dims): [{preview.embedding.preview?.join(", ")}] · {preview.embedding.method}
            </p>
          ) : null}
          {preview.explain_plan ? (
            <>
              <p className="nx-knowledge-pg-card__title">EXPLAIN plan</p>
              <pre className="nx-code-block nx-knowledge-pg-code">{preview.explain_plan}</pre>
            </>
          ) : null}
          {preview.psql_hint ? <p className="nx-knowledge-pg-hint">{preview.psql_hint}</p> : null}
          <h4 className="nx-knowledge-pg-card__title">Ranked hits from Postgres</h4>
          <ol className="nx-knowledge-hit-list">
            {(preview.hits ?? []).map((h, i) => (
              <li key={`${h.source}-${h.chunk_index}`}>
                <span className="nx-knowledge-hit-list__head">
                  <span className="nx-knowledge-hit-rank">#{i + 1}</span>
                  {h.source}:{h.chunk_index}
                  {h.score != null ? <span className="nx-knowledge-hit-score">score {h.score}</span> : null}
                </span>
                <p className="nx-knowledge-hit-list__preview">{h.preview}</p>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </div>
  );
}

const metaSqlPlaceholder = `SELECT source, chunk_index, body, char_len,
       1 - (embedding <=> $1::vector) AS score
FROM runbook_chunks
ORDER BY embedding <=> $1::vector
LIMIT $2`;