import { useCallback, useState, type FormEvent, type KeyboardEvent } from "react";

import { INCIDENT_PROMPT_GROUPS } from "./incidentPrompts";
import { NexusLogoMark } from "./NexusLogo";
import type { Model, Ticket } from "./types";

type ComparePayload = {
  answer: string;
  citations?: string[];
};

type ModelCompareResponse = {
  question?: string;
  claude?: ComparePayload;
  gpt?: ComparePayload;
  error?: string;
  detail?: string;
};

function modelLabel(models: Model[], id: string) {
  const m = models.find((x) => x.id === id);
  if (!m) return id;
  return m.live ? m.label : `${m.label} · mock`;
}

function ComparePane({
  title,
  side,
  busy,
}: {
  title: string;
  side: ComparePayload | null;
  busy: boolean;
}) {
  return (
    <section className="nx-model-compare-pane llm-card">
      <header className="nx-model-compare-pane__head">
        <h3 className="nx-model-compare-pane__title">{title}</h3>
      </header>
      <div className="nx-model-compare-pane__body">
        {busy && !side ? <p className="nx-empty-copy">Running…</p> : null}
        {!busy && !side ? (
          <p className="nx-empty-copy">Answer will appear here after you send a question.</p>
        ) : null}
        {side ? (
          <>
            <p className="nx-model-compare-pane__answer">{side.answer}</p>
            {side.citations?.length ? (
              <p className="nx-model-compare-pane__meta">Citations: {side.citations.join(", ")}</p>
            ) : null}
          </>
        ) : null}
      </div>
    </section>
  );
}

export function ModelCompareTool({
  apiBase,
  ticketId,
  ticket,
  models,
}: {
  apiBase: string;
  ticketId: string;
  ticket?: Ticket;
  models: Model[];
}) {
  const [draft, setDraft] = useState("");
  const [asked, setAsked] = useState<string | null>(null);
  const [claude, setClaude] = useState<ComparePayload | null>(null);
  const [gpt, setGpt] = useState<ComparePayload | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const runCompare = useCallback(
    async (message: string) => {
      const text = message.trim();
      if (!text || busy) return;
      setDraft(text);
      setBusy(true);
      setErr("");
      setClaude(null);
      setGpt(null);
      setAsked(text);
      try {
        const res = await fetch(`${apiBase}/v1/tools/model-compare`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ticket_id: ticketId, message: text }),
        });
        const data = (await res.json()) as ModelCompareResponse;
        if (!res.ok || data.error) {
          throw new Error(data.detail ?? data.error ?? `HTTP ${res.status}`);
        }
        setAsked(data.question ?? text);
        setClaude(data.claude ?? null);
        setGpt(data.gpt ?? null);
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
    void runCompare(draft);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void runCompare(draft);
    }
  };

  const hasResults = Boolean(claude || gpt || busy);

  return (
    <div className="nx-model-compare">
      {!hasResults ? (
        <div className="nx-reasoning-hero nx-model-compare-hero">
          <NexusLogoMark className="nx-reasoning-logo" />
          <h2 className="nx-reasoning-title">Compare models on the same incident</h2>
          <p className="nx-reasoning-lede">
            Both providers answer the <strong>same</strong> question with ticket <strong>{ticketId}</strong>
            {ticket?.title ? ` — ${ticket.title}` : ""}. Outputs render side by side so you can contrast tone,
            structure, and grounding.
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
                      onClick={() => void runCompare(q)}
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
      ) : (
        <div className="nx-model-compare-asked">
          <p className="nx-model-compare-asked__label">Question</p>
          <p className="nx-model-compare-asked__text">{asked}</p>
          <button
            type="button"
            className="nx-btn nx-btn--ghost nx-btn--sm"
            disabled={busy}
            onClick={() => {
              setClaude(null);
              setGpt(null);
              setAsked(null);
              setDraft("");
            }}
          >
            New question
          </button>
        </div>
      )}

      {err ? <div className="nx-alert nx-alert--error">{err}</div> : null}

      <div className="nx-model-compare-split">
        <ComparePane title={modelLabel(models, "claude")} side={claude} busy={busy} />
        <ComparePane title={modelLabel(models, "gpt")} side={gpt} busy={busy} />
      </div>

      <form className="nx-model-compare-composer" onSubmit={onSubmit}>
        <textarea
          id="model-compare-input"
          className="nx-model-compare-composer__input"
          aria-label="Question for both models"
          rows={3}
          placeholder="Or type a custom question for both models…"
          value={draft}
          disabled={busy}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
        />
        <div className="nx-model-compare-composer__actions">
          <button type="submit" className="nx-btn nx-btn--primary" disabled={busy || !draft.trim()}>
            {busy ? "Comparing…" : "Compare both models"}
          </button>
        </div>
      </form>
    </div>
  );
}