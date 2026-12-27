import { useCallback, useEffect, useState } from "react";

type MatrixRow = {
  topic: string;
  chapter_1: string;
  chapter_2: string;
  change: "unchanged" | "extended" | "new" | "moved";
};

type Comparison = {
  headline?: string;
  matrix?: MatrixRow[];
  system?: {
    chapter_1?: string;
    chapter_2?: string;
    added_in_chapter_2?: string;
    shared_prefix?: string;
  };
  user?: {
    chapter_1?: string;
    chapter_2?: string;
  };
  retrieval?: {
    query?: string;
    store_note?: string;
    citations?: string[];
    hits?: {
      source: string;
      chunk_index: number;
      score?: number;
      preview?: string;
    }[];
    rag_settings?: { chunk_max_chars: number; chunk_overlap_chars: number; retrieve_top_k: number };
  };
};

type Preview = {
  system?: string;
  user?: string;
  comparison?: Comparison;
  error?: string;
};

const CHANGE_LABEL: Record<MatrixRow["change"], string> = {
  unchanged: "Same",
  extended: "Extended",
  new: "New in Ch2",
  moved: "Recomposed",
};

function ChangeBadge({ change }: { change: MatrixRow["change"] }) {
  return <span className={`nx-instr-diff-badge nx-instr-diff-badge--${change}`}>{CHANGE_LABEL[change]}</span>;
}

export function InstructionsRagBridgeTab({
  apiBase,
  ticketId,
  draftMessage,
  chapter,
}: {
  apiBase: string;
  ticketId: string;
  draftMessage: string;
  chapter: number;
}) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [showFullSystem, setShowFullSystem] = useState(false);
  const [showFullUser, setShowFullUser] = useState(false);

  const load = useCallback(async () => {
    if (chapter < 2) return;
    setBusy(true);
    setErr("");
    try {
      const q = new URLSearchParams({
        ticket_id: ticketId || "INC-1042",
        message: draftMessage.trim() || "What should I check in the first five minutes?",
      });
      const res = await fetch(`${apiBase}/v1/prompt/template?${q}`);
      const data = (await res.json()) as Preview;
      if (!res.ok || data.error) throw new Error(data.error ?? `HTTP ${res.status}`);
      setPreview(data);
    } catch (e) {
      setErr(String(e));
    } finally {
      setBusy(false);
    }
  }, [apiBase, chapter, draftMessage, ticketId]);

  useEffect(() => {
    void load();
  }, [load]);

  const cmp = preview?.comparison;

  if (chapter < 2) {
    return (
      <div className="nx-knowledge-tab">
        <p className="nx-reasoning-lede">
          Open the Chapter 2 lab to compare instruction shape with runbook-backed answers.
        </p>
      </div>
    );
  }

  return (
    <div className="nx-knowledge-tab nx-instructions-diff">
      <header className="nx-instr-diff-hero">
        <h2 className="nx-reasoning-title">Chapter 1 → Chapter 2: what changes for RAG</h2>
        <p className="nx-reasoning-lede">
          {cmp?.headline ??
            "Chapter 2 does not replace your instruction tuning — it adds runbook retrieval so the model must answer from the indexed corpus."}
        </p>
      </header>

      {err ? <div className="nx-alert nx-alert--error">{err}</div> : null}
      {busy && !cmp ? <p className="nx-reasoning-lede">Loading live diff for this ticket…</p> : null}

      {cmp?.matrix ? (
        <div className="nx-instr-diff-table-wrap">
          <table className="nx-instr-diff-table">
            <thead>
              <tr>
                <th scope="col">Topic</th>
                <th scope="col">Chapter 1</th>
                <th scope="col">Chapter 2 (with RAG)</th>
                <th scope="col">Δ</th>
              </tr>
            </thead>
            <tbody>
              {cmp.matrix.map((row) => (
                <tr key={row.topic}>
                  <th scope="row">{row.topic}</th>
                  <td>{row.chapter_1}</td>
                  <td>{row.chapter_2}</td>
                  <td>
                    <ChangeBadge change={row.change} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      <div className="nx-instr-diff-columns">
        <section className="nx-instr-diff-pane">
          <header className="nx-instr-diff-pane__head">
            <h3 className="nx-instr-diff-pane__title">System message</h3>
            <span className="nx-instr-diff-pane__tag">Ch1 vs Ch2</span>
          </header>
          <div className="nx-instr-diff-compare">
            <div className="nx-instr-diff-slot">
              <p className="nx-instr-diff-slot__label">Chapter 1</p>
              <p className="nx-instr-diff-slot__meta">Blocks A + C + D + E only</p>
              {showFullSystem ? (
                <pre className="nx-code-block nx-instr-diff-code">{cmp?.system?.chapter_1 ?? "—"}</pre>
              ) : (
                <p className="nx-instr-diff-slot__summary">
                  Your tuned role, reasoning steps, few-shot shape, and behavioral guardrails — no runbook policy.
                </p>
              )}
            </div>
            <div className="nx-instr-diff-slot nx-instr-diff-slot--ch2">
              <p className="nx-instr-diff-slot__label">Chapter 2</p>
              <p className="nx-instr-diff-slot__meta">Same blocks + grounding addendum</p>
              <div className="nx-instr-diff-added">
                <span className="nx-instr-diff-added__tag">Added in Chapter 2</span>
                <pre className="nx-instr-diff-added__body">{cmp?.system?.added_in_chapter_2 ?? "—"}</pre>
              </div>
              <p className="nx-instr-diff-slot__summary">
                Tells the model to use only ticket, memory, and <strong>runbook excerpts in the user message</strong>,
                cite filenames, and stay tool-free.
              </p>
            </div>
          </div>
          <button
            type="button"
            className="nx-btn nx-btn--ghost nx-btn--sm"
            onClick={() => setShowFullSystem((v) => !v)}
          >
            {showFullSystem ? "Hide full Chapter 1 system text" : "Show full Chapter 1 system text"}
          </button>
        </section>

        <section className="nx-instr-diff-pane">
          <header className="nx-instr-diff-pane__head">
            <h3 className="nx-instr-diff-pane__title">User message</h3>
            <span className="nx-instr-diff-pane__tag nx-instr-diff-pane__tag--new">Ch2 adds Runbooks</span>
          </header>
          <div className="nx-instr-diff-flow">
            <div className="nx-instr-diff-flow__col">
              <p className="nx-instr-diff-slot__label">Chapter 1</p>
              <ol className="nx-instr-diff-flow__list">
                <li>
                  <strong>B</strong> Task context (incident fields)
                </li>
                <li>Operator question</li>
              </ol>
            </div>
            <div className="nx-instr-diff-flow__arrow" aria-hidden>
              →
            </div>
            <div className="nx-instr-diff-flow__col nx-instr-diff-flow__col--ch2">
              <p className="nx-instr-diff-slot__label">Chapter 2</p>
              <ol className="nx-instr-diff-flow__list">
                <li>Ticket + summary</li>
                <li>Recent memory</li>
                <li className="is-new">
                  <strong>Runbooks</strong> — top-k chunks from the index
                </li>
                <li>Operator question</li>
              </ol>
            </div>
          </div>
          <button
            type="button"
            className="nx-btn nx-btn--ghost nx-btn--sm"
            onClick={() => setShowFullUser((v) => !v)}
          >
            {showFullUser ? "Hide live Chapter 2 user message" : "Show live Chapter 2 user message"}
          </button>
          {showFullUser ? (
            <pre className="nx-code-block nx-instr-diff-code">{cmp?.user?.chapter_2 ?? preview?.user ?? "—"}</pre>
          ) : null}
        </section>
      </div>

      {cmp?.retrieval ? (
        <section className="nx-instr-diff-retrieval">
          <h3 className="nx-instr-diff-pane__title">What the runbook index supplies this turn</h3>
          <p className="nx-instr-diff-slot__meta">{cmp.retrieval.store_note}</p>
          {cmp.retrieval.rag_settings ? (
            <p className="nx-instr-diff-slot__meta">
              Index settings: max {cmp.retrieval.rag_settings.chunk_max_chars} chars · overlap{" "}
              {cmp.retrieval.rag_settings.chunk_overlap_chars} · top-k {cmp.retrieval.rag_settings.retrieve_top_k}
            </p>
          ) : null}
          <div className="nx-model-compare-asked">
            <p className="nx-model-compare-asked__label">Embedding search query</p>
            <p className="nx-model-compare-asked__text">{cmp.retrieval.query || "—"}</p>
          </div>
          {cmp.retrieval.citations?.length ? (
            <p className="nx-instr-diff-citations">
              Files cited:{" "}
              {cmp.retrieval.citations.map((c) => (
                <code key={c}>{c}</code>
              ))}
            </p>
          ) : null}
          <ol className="nx-knowledge-hit-list nx-instr-diff-hits">
            {(cmp.retrieval.hits ?? []).map((h, i) => (
              <li key={`${h.source}-${h.chunk_index}`}>
                <span className="nx-knowledge-hit-list__head">
                  <span className="nx-knowledge-hit-rank">#{i + 1}</span>
                  {h.source}:{h.chunk_index}
                  {h.score != null ? <span className="nx-knowledge-hit-score">score {h.score}</span> : null}
                </span>
                {h.preview ? <p className="nx-knowledge-hit-list__preview">{h.preview}</p> : null}
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <p className="nx-instructions-rag-hint">
        Edit blocks A–E on <strong>Instruction tuning</strong>. Change chunking or reindex on <strong>Knowledge</strong>{" "}
        when you want different runbook excerpts in the user message.
      </p>
    </div>
  );
}