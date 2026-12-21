import { useState } from "react";

type DocRow = {
  source: string;
  chunks: number;
  avg_char_len?: number;
  max_char_len?: number;
};

export function RagKnowledgePanel({
  apiBase,
  ticketId,
  draftMessage,
  knowledgeIndex,
  ragSettings,
  retrievePreview,
  ragBusy,
  onPreset,
  onReindex,
  onPreview,
}: {
  apiBase: string;
  ticketId: string;
  draftMessage: string;
  knowledgeIndex: {
    store?: string;
    documents?: DocRow[];
    total_chunks?: number;
    rag_settings?: { chunk_max_chars: number; chunk_overlap_chars: number; retrieve_top_k: number };
  } | null;
  ragSettings: {
    effective?: { chunk_max_chars: number; chunk_overlap_chars: number; retrieve_top_k: number };
    presets?: Record<string, { chunk_max_chars: number; chunk_overlap_chars?: number; retrieve_top_k?: number }>;
  } | null;
  retrievePreview: {
    retrieve_query?: string;
    hits?: {
      source: string;
      chunk_index: number;
      char_len: number;
      score?: number;
      preview: string;
    }[];
  } | null;
  ragBusy: boolean;
  onPreset: (name: string) => void;
  onReindex: () => void;
  onPreview: () => void;
}) {
  const [policy, setPolicy] = useState<string | null>(null);
  const [assembledUser, setAssembledUser] = useState<string | null>(null);
  const [extraBusy, setExtraBusy] = useState(false);

  const eff = ragSettings?.effective ?? knowledgeIndex?.rag_settings;
  const presets = ragSettings?.presets ?? {
    fine: { chunk_max_chars: 280 },
    balanced: { chunk_max_chars: 520 },
    coarse: { chunk_max_chars: 1400 },
    paragraph: { chunk_max_chars: 60_000 },
  };

  const loadPolicy = async () => {
    setExtraBusy(true);
    try {
      const res = await fetch(`${apiBase}/v1/agent/policy`);
      const data = await res.json();
      setPolicy(typeof data.system_prompt === "string" ? data.system_prompt : JSON.stringify(data, null, 2));
    } finally {
      setExtraBusy(false);
    }
  };

  const loadAssembled = async () => {
    setExtraBusy(true);
    try {
      const q = new URLSearchParams({ ticket_id: ticketId, message: draftMessage });
      const res = await fetch(`${apiBase}/v1/knowledge/assembled-context?${q}`);
      const data = await res.json();
      setAssembledUser(typeof data.user === "string" ? data.user : JSON.stringify(data, null, 2));
    } finally {
      setExtraBusy(false);
    }
  };

  return (
    <div className="rag-panel">
      <h2>RAG and vectors</h2>
      <p className="rag-panel__lede">
        Chunk size trades retrieval precision against context per hit. Reindex after changing presets. Runbook text is
        injected into the <strong>user</strong> message before the Pydantic AI agent runs.
      </p>

      <div className="rag-panel__controls">
        <span className="rag-panel__label">Chunk preset</span>
        <div className="rag-panel__preset-row">
          {Object.keys(presets).map((name) => (
            <button
              key={name}
              type="button"
              className={`rag-preset${eff?.chunk_max_chars === presets[name].chunk_max_chars ? " is-on" : ""}`}
              disabled={ragBusy}
              onClick={() => onPreset(name)}
              title={`~${presets[name].chunk_max_chars} chars max`}
            >
              {name}
            </button>
          ))}
        </div>
        {eff ? (
          <small className="rag-panel__meta">
            max {eff.chunk_max_chars} chars · overlap {eff.chunk_overlap_chars} · top-k {eff.retrieve_top_k}
          </small>
        ) : null}
        <div className="rag-panel__btn-row">
          <button type="button" disabled={ragBusy} onClick={onReindex}>
            Reindex
          </button>
          <button type="button" className="primary" disabled={ragBusy} onClick={onPreview}>
            Preview retrieval
          </button>
        </div>
        <div className="rag-panel__btn-row">
          <button type="button" disabled={extraBusy} onClick={() => void loadPolicy()}>
            Agent policy
          </button>
          <button type="button" disabled={extraBusy} onClick={() => void loadAssembled()}>
            Assembled user context
          </button>
        </div>
      </div>

      {policy ? (
        <>
          <h3>Agent policy (system)</h3>
          <pre className="rag-policy-pre">{policy}</pre>
        </>
      ) : null}

      {assembledUser ? (
        <>
          <h3>Assembled user message</h3>
          <pre className="rag-policy-pre">{assembledUser}</pre>
        </>
      ) : null}

      <h3>Document index</h3>
      <p className="rag-panel__meta">
        {knowledgeIndex?.store ?? "—"} · {knowledgeIndex?.total_chunks ?? 0} chunks total
      </p>
      <ul className="rag-doc-list">
        {(knowledgeIndex?.documents ?? []).slice(0, 12).map((d) => (
          <li key={d.source}>
            <b>{d.source}</b> — {d.chunks} chunks
            {d.avg_char_len ? (
              <span>
                {" "}
                (avg {d.avg_char_len} chars, max {d.max_char_len})
              </span>
            ) : null}
          </li>
        ))}
      </ul>
      {(knowledgeIndex?.documents?.length ?? 0) > 12 ? (
        <p className="rag-panel__meta">+ {(knowledgeIndex?.documents?.length ?? 0) - 12} more runbooks</p>
      ) : null}

      {retrievePreview?.hits?.length ? (
        <>
          <h3>Retrieve preview</h3>
          <p className="rag-panel__meta">Query: {retrievePreview.retrieve_query}</p>
          <ol className="rag-hit-list">
            {retrievePreview.hits.map((h, i) => (
              <li key={`${h.source}-${h.chunk_index}-${i}`}>
                <b>
                  #{i + 1} {h.source}:{h.chunk_index}
                </b>{" "}
                · {h.char_len} chars
                {h.score != null ? <> · score {h.score}</> : null}
                <div className="rag-hit-preview">{h.preview}</div>
              </li>
            ))}
          </ol>
        </>
      ) : null}
    </div>
  );
}