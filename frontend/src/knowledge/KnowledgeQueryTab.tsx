import { useCallback, useState, type FormEvent, type KeyboardEvent } from "react";

import { INCIDENT_PROMPT_GROUPS } from "../incidentPrompts";
import { NexusLogoMark } from "../NexusLogo";

type Hit = {
  source: string;
  chunk_index: number;
  char_len: number;
  score?: number;
  preview: string;
};

type QueryResult = {
  retrieve_query?: string;
  rag_settings?: { chunk_max_chars: number; chunk_overlap_chars: number; retrieve_top_k: number };
  hits?: Hit[];
  citations?: string[];
  copilot_answer?: string;
  context_char_len?: number;
  error?: string;
};

export function KnowledgeQueryTab({
  apiBase,
  ticketId,
  ticketTitle,
}: {
  apiBase: string;
  ticketId: string;
  ticketTitle?: string;
}) {
  const [draft, setDraft] = useState("What should I check in the first five minutes?");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [result, setResult] = useState<QueryResult | null>(null);

  const runQuery = useCallback(
    async (message: string) => {
      const text = message.trim();
      if (!text || busy) return;
      setDraft(text);
      setBusy(true);
      setErr("");
      setResult(null);
      try {
        const res = await fetch(`${apiBase}/v1/knowledge/query`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ticket_id: ticketId, message: text }),
        });
        const data = (await res.json()) as QueryResult;
        if (!res.ok || data.error) throw new Error(data.error ?? `HTTP ${res.status}`);
        setResult(data);
      } catch (e) {
        setErr(String(e));
      } finally {
        setBusy(false);
      }
    },
    [apiBase, busy, ticketId],
  );

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runQuery(draft);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void runQuery(draft);
    }
  };

  const hasResult = Boolean(result || busy);

  return (
    <div className="nx-knowledge-tab nx-knowledge-query">
      {!hasResult ? (
        <div className="nx-reasoning-hero">
          <NexusLogoMark className="nx-reasoning-logo" />
          <h2 className="nx-reasoning-title">Query the runbook index</h2>
          <p className="nx-reasoning-lede">
            See retrieval against ticket <strong>{ticketId}</strong>
            {ticketTitle ? ` — ${ticketTitle}` : ""}: embedded search, ranked chunks, then the Copilot answer built
            from that context.
          </p>
          <div className="nx-reasoning-groups">
            {INCIDENT_PROMPT_GROUPS.map((group) => (
              <section key={group.title} className="nx-reasoning-group">
                <h3 className="nx-reasoning-group-title">{group.title}</h3>
                <div className="nx-reasoning-group-cards">
                  {group.questions.map((q) => (
                    <button
                      key={q}
                      type="button"
                      className="nx-reasoning-card"
                      disabled={busy}
                      onClick={() => void runQuery(q)}
                    >
                      <span>{q}</span>
                      <span className="nx-reasoning-card-icon" aria-hidden>
                        ↗
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </div>
      ) : null}

      {err ? <div className="nx-alert nx-alert--error">{err}</div> : null}

      {result ? (
        <div className="nx-knowledge-query-flow">
          <section className="nx-knowledge-flow-step">
            <h3 className="nx-knowledge-flow-step__title">1 · Retrieval query</h3>
            <p className="nx-knowledge-flow-step__body">{result.retrieve_query}</p>
            {result.rag_settings ? (
              <p className="nx-knowledge-flow-step__meta">
                top-k {result.rag_settings.retrieve_top_k} · max chunk {result.rag_settings.chunk_max_chars} chars
              </p>
            ) : null}
          </section>

          <section className="nx-knowledge-flow-step">
            <h3 className="nx-knowledge-flow-step__title">2 · Ranked chunks</h3>
            <ol className="nx-knowledge-hit-list">
              {(result.hits ?? []).map((h, i) => (
                <li key={`${h.source}-${h.chunk_index}`}>
                  <span className="nx-knowledge-hit-list__head">
                    #{i + 1} {h.source}:{h.chunk_index} · {h.char_len} chars
                    {h.score != null ? ` · score ${h.score}` : ""}
                  </span>
                  <p className="nx-knowledge-hit-list__preview">{h.preview}</p>
                </li>
              ))}
            </ol>
          </section>

          <section className="nx-knowledge-flow-step">
            <h3 className="nx-knowledge-flow-step__title">3 · Copilot response</h3>
            {result.citations?.length ? (
              <p className="nx-knowledge-flow-step__meta">Citations: {result.citations.join(", ")}</p>
            ) : null}
            <div className="nx-knowledge-answer llm-card">{result.copilot_answer}</div>
            {result.context_char_len != null ? (
              <p className="nx-knowledge-flow-step__meta">Context size: {result.context_char_len} characters</p>
            ) : null}
          </section>

          <button
            type="button"
            className="nx-btn nx-btn--ghost nx-btn--sm"
            onClick={() => {
              setResult(null);
              setDraft("");
            }}
          >
            New query
          </button>
        </div>
      ) : null}

      <form className="nx-model-compare-composer" onSubmit={onSubmit}>
        <textarea
          className="nx-model-compare-composer__input"
          aria-label="RAG query"
          rows={3}
          value={draft}
          disabled={busy}
          placeholder="Ask a question grounded on this incident…"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
        />
        <div className="nx-model-compare-composer__actions">
          <button type="submit" className="nx-btn nx-btn--primary" disabled={busy || !draft.trim()}>
            {busy ? "Running RAG…" : "Run query"}
          </button>
        </div>
      </form>
    </div>
  );
}