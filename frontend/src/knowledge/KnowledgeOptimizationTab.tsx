import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";

import { INCIDENT_PROMPT_GROUPS } from "../incidentPrompts";

type VariantSide = {
  label: string;
  settings: { chunk_max_chars: number; chunk_overlap_chars: number; retrieve_top_k: number };
  chunks_indexed: number;
  hits: { source: string; chunk_index: number; char_len: number; score?: number; preview: string }[];
};

type CompareResult = {
  retrieve_query?: string;
  comparisons?: VariantSide[];
  note?: string;
  error?: string;
};

type VariantForm = {
  label: string;
  chunk_max_chars: number;
  chunk_overlap_chars: number;
  retrieve_top_k: number;
};

function defaultVariant(label: string, base?: Partial<VariantForm>): VariantForm {
  return {
    label,
    chunk_max_chars: base?.chunk_max_chars ?? 520,
    chunk_overlap_chars: base?.chunk_overlap_chars ?? 0,
    retrieve_top_k: base?.retrieve_top_k ?? 3,
  };
}

function VariantColumn({
  slot,
  value,
  onChange,
  result,
  busy,
  onApply,
  applyDisabled,
  onResetLive,
  showResetLive,
}: {
  slot: "A" | "B";
  value: VariantForm;
  onChange: (v: VariantForm) => void;
  result: VariantSide | null;
  busy: boolean;
  onApply?: () => void;
  applyDisabled?: boolean;
  onResetLive?: () => void;
  showResetLive?: boolean;
}) {
  return (
    <section className="nx-knowledge-opt-card" aria-labelledby={`nx-opt-${slot}-title`}>
      <header className="nx-knowledge-opt-card__head">
        <div>
          <span className="nx-knowledge-opt-card__slot">Variant {slot}</span>
          <h3 id={`nx-opt-${slot}-title`} className="nx-knowledge-opt-card__title">
            {value.label}
          </h3>
        </div>
        {slot === "B" && showResetLive ? (
          <button type="button" className="nx-btn nx-btn--ghost nx-btn--sm" onClick={onResetLive}>
            Reset to live
          </button>
        ) : null}
        {slot === "A" && onApply ? (
          <button type="button" className="nx-btn nx-btn--secondary nx-btn--sm" disabled={applyDisabled} onClick={onApply}>
            Apply &amp; reindex
          </button>
        ) : null}
      </header>

      <div className="nx-knowledge-opt-card__form">
        <label className="nx-knowledge-opt-field nx-knowledge-opt-field--full">
          <span className="nx-knowledge-opt-field__label">Display label</span>
          <input
            type="text"
            className="nx-knowledge-opt-field__input"
            value={value.label}
            onChange={(e) => onChange({ ...value, label: e.target.value })}
          />
        </label>
        <div className="nx-knowledge-opt-field-grid">
          <label className="nx-knowledge-opt-field">
            <span className="nx-knowledge-opt-field__label">Max chunk</span>
            <input
              type="number"
              className="nx-knowledge-opt-field__input"
              min={120}
              max={20000}
              step={20}
              value={value.chunk_max_chars}
              onChange={(e) => onChange({ ...value, chunk_max_chars: Number(e.target.value) })}
            />
            <span className="nx-knowledge-opt-field__hint">characters</span>
          </label>
          <label className="nx-knowledge-opt-field">
            <span className="nx-knowledge-opt-field__label">Overlap</span>
            <input
              type="number"
              className="nx-knowledge-opt-field__input"
              min={0}
              max={5000}
              step={10}
              value={value.chunk_overlap_chars}
              onChange={(e) => onChange({ ...value, chunk_overlap_chars: Number(e.target.value) })}
            />
            <span className="nx-knowledge-opt-field__hint">characters</span>
          </label>
          <label className="nx-knowledge-opt-field">
            <span className="nx-knowledge-opt-field__label">Top-k</span>
            <input
              type="number"
              className="nx-knowledge-opt-field__input"
              min={1}
              max={8}
              value={value.retrieve_top_k}
              onChange={(e) => onChange({ ...value, retrieve_top_k: Number(e.target.value) })}
            />
            <span className="nx-knowledge-opt-field__hint">hits</span>
          </label>
        </div>
      </div>

      <div className="nx-knowledge-opt-card__results">
        <h4 className="nx-knowledge-opt-card__results-title">Retrieval results</h4>
        {busy && !result ? (
          <p className="nx-knowledge-opt-empty">Testing…</p>
        ) : null}
        {!busy && !result ? (
          <p className="nx-knowledge-opt-empty">Run a query below to compare relevance scores.</p>
        ) : null}
        {result ? (
          <>
            <p className="nx-knowledge-opt-card__stats">
              {result.chunks_indexed} chunks indexed · max {result.settings.chunk_max_chars} · overlap{" "}
              {result.settings.chunk_overlap_chars} · top-k {result.settings.retrieve_top_k}
            </p>
            <ol className="nx-knowledge-hit-list nx-knowledge-hit-list--compact">
              {result.hits.map((h, i) => (
                <li key={`${h.source}-${h.chunk_index}`}>
                  <span className="nx-knowledge-hit-list__head">
                    <span className="nx-knowledge-hit-rank">#{i + 1}</span>
                    {h.source}:{h.chunk_index}
                    {h.score != null ? (
                      <span className="nx-knowledge-hit-score">score {h.score}</span>
                    ) : null}
                  </span>
                  <p className="nx-knowledge-hit-list__preview">{h.preview}</p>
                </li>
              ))}
            </ol>
          </>
        ) : null}
      </div>
    </section>
  );
}

export function KnowledgeOptimizationTab({
  apiBase,
  ticketId,
  effectiveSettings,
  busy,
  onApplySettings,
}: {
  apiBase: string;
  ticketId: string;
  effectiveSettings?: { chunk_max_chars: number; chunk_overlap_chars: number; retrieve_top_k: number };
  busy: boolean;
  onApplySettings: (settings: {
    chunk_max_chars: number;
    chunk_overlap_chars: number;
    retrieve_top_k: number;
  }) => Promise<void>;
}) {
  const liveSynced = useRef(false);
  const [left, setLeft] = useState<VariantForm>(() =>
    defaultVariant("Fine chunks", { chunk_max_chars: 280, chunk_overlap_chars: 40, retrieve_top_k: 4 }),
  );
  const [right, setRight] = useState<VariantForm>(() =>
    defaultVariant("Coarse chunks", { chunk_max_chars: 1400, chunk_overlap_chars: 0, retrieve_top_k: 2 }),
  );

  useEffect(() => {
    if (!effectiveSettings || liveSynced.current) return;
    liveSynced.current = true;
    setRight(defaultVariant("Current live index", { ...effectiveSettings }));
  }, [effectiveSettings]);

  const [draft, setDraft] = useState("What should I check in the first five minutes?");
  const [compareBusy, setCompareBusy] = useState(false);
  const [result, setResult] = useState<CompareResult | null>(null);
  const [err, setErr] = useState("");

  const runCompare = useCallback(
    async (message: string) => {
      const text = message.trim();
      if (!text) return;
      setDraft(text);
      setCompareBusy(true);
      setErr("");
      try {
        const res = await fetch(`${apiBase}/v1/knowledge/compare-presets`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ticket_id: ticketId,
            message: text,
            variants: [left, right],
          }),
        });
        const data = (await res.json()) as CompareResult;
        if (!res.ok || data.error) throw new Error(data.error ?? `HTTP ${res.status}`);
        setResult(data);
      } catch (e) {
        setErr(String(e));
      } finally {
        setCompareBusy(false);
      }
    },
    [apiBase, left, right, ticketId],
  );

  const leftResult = result?.comparisons?.[0] ?? null;
  const rightResult = result?.comparisons?.[1] ?? null;
  const hasRun = Boolean(result?.retrieve_query);

  return (
    <div className="nx-knowledge-tab nx-knowledge-opt-page">
      <header className="nx-knowledge-opt-hero">
        <h2 className="nx-reasoning-title">Tune chunking &amp; test relevance</h2>
        <p className="nx-reasoning-lede">
          Configure two chunking profiles, run the same incident query, and compare embedding scores. Changes are
          simulated until you apply and reindex on the live store.
        </p>
      </header>

      {err ? <div className="nx-alert nx-alert--error">{err}</div> : null}

      {hasRun && result?.retrieve_query ? (
        <div className="nx-model-compare-asked nx-knowledge-opt-query-bar">
          <p className="nx-model-compare-asked__label">Retrieval query</p>
          <p className="nx-model-compare-asked__text">{result.retrieve_query}</p>
          {result.note ? <p className="nx-knowledge-opt-query-bar__note">{result.note}</p> : null}
        </div>
      ) : null}

      <div className="nx-knowledge-opt-columns">
        <VariantColumn
          slot="A"
          value={left}
          onChange={setLeft}
          result={leftResult}
          busy={compareBusy}
          applyDisabled={busy}
          onApply={() =>
            void onApplySettings({
              chunk_max_chars: left.chunk_max_chars,
              chunk_overlap_chars: left.chunk_overlap_chars,
              retrieve_top_k: left.retrieve_top_k,
            })
          }
        />
        <VariantColumn
          slot="B"
          value={right}
          onChange={setRight}
          result={rightResult}
          busy={compareBusy}
          showResetLive={Boolean(effectiveSettings)}
          onResetLive={() =>
            effectiveSettings &&
            setRight(defaultVariant("Current live index", { ...effectiveSettings }))
          }
        />
      </div>

      {!hasRun ? (
        <div className="nx-knowledge-opt-starters-wrap">
          <p className="nx-knowledge-opt-starters-label">Quick test queries</p>
          <div className="nx-knowledge-opt-starters">
            {INCIDENT_PROMPT_GROUPS.flatMap((g) => g.questions)
              .slice(0, 4)
              .map((q) => (
                <button
                  key={q}
                  type="button"
                  className="nx-reasoning-card"
                  disabled={compareBusy}
                  onClick={() => void runCompare(q)}
                >
                  <span>{q}</span>
                  <span className="nx-reasoning-card-icon" aria-hidden>
                    ↗
                  </span>
                </button>
              ))}
          </div>
        </div>
      ) : null}

      <form
        className="nx-model-compare-composer nx-knowledge-opt-composer"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          void runCompare(draft);
        }}
      >
        <label className="nx-knowledge-opt-composer__label" htmlFor="knowledge-opt-query">
          Test query
        </label>
        <textarea
          id="knowledge-opt-query"
          className="nx-model-compare-composer__input"
          rows={2}
          value={draft}
          disabled={compareBusy}
          placeholder="Ask what an operator would query against runbooks for this incident…"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e: KeyboardEvent<HTMLTextAreaElement>) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void runCompare(draft);
            }
          }}
        />
        <div className="nx-model-compare-composer__actions">
          <button type="submit" className="nx-btn nx-btn--primary" disabled={compareBusy || !draft.trim()}>
            {compareBusy ? "Testing retrieval…" : "Test retrieval"}
          </button>
        </div>
      </form>
    </div>
  );
}