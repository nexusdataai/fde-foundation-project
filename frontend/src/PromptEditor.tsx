import { useCallback, useEffect, useState } from "react";

import { PromptSampleDialog } from "./PromptSampleDialog";
import type { PromptSamplePack } from "./promptInstructionSamples";

type Settings = {
  defaults: Record<string, string>;
  effective: Record<string, string>;
  sources: Record<string, string>;
  operator_question?: string;
  context_from_ticket?: string;
};

const PROMPT_LETTERS = ["A", "B", "C", "D", "E"] as const;

const FIELDS: Array<{ key: keyof Settings["effective"]; letter: (typeof PROMPT_LETTERS)[number]; label: string; hint: string; rows: number }> = [
  {
    key: "role",
    letter: "A",
    label: "Role and responsibility",
    hint: "Identity, scope, and what the agent must not do alone (system message)",
    rows: 6,
  },
  {
    key: "context",
    letter: "B",
    label: "Task context",
    hint: "Incident facts on the user turn. Defaults from the selected ticket; Revert reloads ticket context.",
    rows: 8,
  },
  {
    key: "domain_knowledge",
    letter: "C",
    label: "Reasoning instructions",
    hint: "Numbered steps: identify, correlate, hypothesize, confidence, recommend",
    rows: 7,
  },
  { key: "few_shot", letter: "D", label: "Few-shot examples", hint: "Input vs expected output — format anchors, not copy-paste facts", rows: 10 },
  {
    key: "behavior",
    letter: "E",
    label: "Behavioral instructions",
    hint: "Clarifications, uncertainty, concision, and the behaviour disclaimer",
    rows: 7,
  },
];

export function PromptEditor({
  apiBase,
  ticketId,
  draftMessage,
  layout = "rail",
  chapter = 1,
  onSavedAndRerun,
}: {
  apiBase: string;
  ticketId: string;
  draftMessage: string;
  layout?: "rail" | "modal" | "page";
  chapter?: number;
  onSavedAndRerun?: () => void;
}) {
  const [fields, setFields] = useState<Record<string, string>>({});
  const [defaults, setDefaults] = useState<Record<string, string>>({});
  const [sources, setSources] = useState<Record<string, string>>({});
  const [operatorQuestion, setOperatorQuestion] = useState("");
  const [contextFromTicket, setContextFromTicket] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [samplesOpen, setSamplesOpen] = useState(false);

  const url = (path: string) => `${apiBase}${path}`;

  const settingsQuery = useCallback(() => {
    const q = new URLSearchParams({ ticket_id: ticketId || "INC-1042" });
    if (draftMessage.trim()) q.set("message", draftMessage.trim());
    return q;
  }, [ticketId, draftMessage]);

  const applySettings = (data: Settings) => {
    const fromTicket = data.context_from_ticket ?? "";
    const ctx =
      (data.effective.context ?? "").trim() ||
      (data.sources.context === "ticket" ? fromTicket : "") ||
      fromTicket;
    setDefaults(data.defaults);
    setFields({ ...data.effective, context: ctx });
    setSources(data.sources);
    setOperatorQuestion(data.operator_question ?? draftMessage.trim());
    setContextFromTicket(fromTicket);
  };

  const load = useCallback(async () => {
    const r = await fetch(url(`/v1/prompt/settings?${settingsQuery()}`));
    if (!r.ok) throw new Error(`Settings ${r.status}`);
    const data: Settings = await r.json();
    applySettings(data);
  }, [apiBase, settingsQuery]);

  useEffect(() => {
    void load().catch((e) => setMsg(String(e)));
  }, [load]);

  const save = async (opts?: { quiet?: boolean }) => {
    setBusy(true);
    if (!opts?.quiet) setMsg("");
    try {
      const body: Record<string, string | null> = { ...fields };
      const ctx = (body.context ?? "").trim();
      if (!ctx || (contextFromTicket && ctx === contextFromTicket.trim())) {
        body.context = null;
      } else {
        body.context = ctx;
      }
      const r = await fetch(url(`/v1/prompt/settings?${settingsQuery()}`), {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!r.ok) {
        const err = await r.json().catch(() => ({}));
        throw new Error(typeof err.detail === "string" ? err.detail : `Save failed ${r.status}`);
      }
      await load();
      if (!opts?.quiet) setMsg("Saved — next chat uses these instructions.");
      return true;
    } catch (e) {
      setMsg(String(e));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const saveAndRerun = async () => {
    const ok = await save({ quiet: true });
    if (ok) {
      setMsg("Saved — rerunning chat…");
      onSavedAndRerun?.();
    }
  };

  const resetAll = async () => {
    setBusy(true);
    setMsg("");
    try {
      const r = await fetch(url(`/v1/prompt/settings/reset?${settingsQuery()}`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      if (!r.ok) throw new Error(`Reset failed ${r.status}`);
      await load();
      setPreview(null);
      setMsg("Reset to repo defaults.");
    } catch (e) {
      setMsg(String(e));
    } finally {
      setBusy(false);
    }
  };

  const revertField = async (key: string) => {
    if (key === "context") {
      setBusy(true);
      try {
        const r = await fetch(url(`/v1/prompt/settings?${settingsQuery()}`), {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ context: null }),
        });
        if (!r.ok) throw new Error(`Revert failed ${r.status}`);
        await load();
        setMsg("Task context reloaded from ticket.");
      } catch (e) {
        setMsg(String(e));
      } finally {
        setBusy(false);
      }
      return;
    }
    setFields((f) => ({ ...f, [key]: defaults[key] ?? "" }));
  };

  const refreshPreview = async () => {
    setBusy(true);
    try {
      const q = new URLSearchParams({ ticket_id: ticketId, message: draftMessage || operatorQuestion });
      const r = await fetch(url(`/v1/prompt/template?${q}`));
      const data = await r.json();
      setPreview(JSON.stringify({ system: data.system, user: data.user, blocks: data.blocks }, null, 2));
    } catch (e) {
      setMsg(String(e));
    } finally {
      setBusy(false);
    }
  };

  const sourceTag = (key: string) => {
    const s = sources[key];
    if (key === "context" && s === "ticket") return "ticket";
    if (s === "override") return "custom";
    return null;
  };

  const applySamplePack = (pack: PromptSamplePack) => {
    setFields((f) => ({
      ...f,
      role: pack.role,
      domain_knowledge: pack.domain_knowledge,
      few_shot: pack.few_shot,
      behavior: pack.behavior,
    }));
    setSources((s) => ({
      ...s,
      role: "override",
      domain_knowledge: "override",
      few_shot: "override",
      behavior: "override",
    }));
    setPreview(null);
    setMsg(`Applied “${pack.title}” — Save to persist for this lab session.`);
  };

  const layoutClass =
    layout === "modal" ? " prompt-editor--modal" : layout === "page" ? " prompt-editor--page" : "";

  return (
    <div className={`prompt-editor${layoutClass}`}>
      <div className="prompt-editor-toolbar">
        <button type="button" className="nx-btn nx-btn--ghost nx-btn--sm" disabled={busy} onClick={() => setSamplesOpen(true)}>
          Load sample instructions…
        </button>
      </div>
      <p className="prompt-editor-lede">
        {chapter >= 2 ? (
          <>
            Chapter 2 keeps the Chapter 1 five-block policy: <strong>A</strong> role, <strong>B</strong> task context,{" "}
            <strong>C</strong> reasoning, <strong>D</strong> few-shot, <strong>E</strong> behavioural guardrails. Copilot
            system = A + C + D + E + RAG addendum; runbook excerpts are injected on the user turn (see{" "}
            <strong>RAG + instructions</strong>).
          </>
        ) : (
          <>
            Chapter 1 incident prompt — same five-block shape as production agent design: <strong>A</strong> role,{" "}
            <strong>B</strong> task context (per ticket), <strong>C</strong> reasoning, <strong>D</strong> few-shot,{" "}
            <strong>E</strong> behavioural guardrails. System message = A + C + D + E; user turn = B + operator question.
          </>
        )}
      </p>
      <nav className="prompt-block-nav" aria-label="Prompt blocks A through E">
        {FIELDS.map(({ letter, key, label }) => (
          <a key={letter} className="prompt-block-nav-item" href={`#prompt-${key}`}>
            <span className="prompt-block-nav-letter">{letter}</span>
            <span className="prompt-block-nav-label">{label}</span>
          </a>
        ))}
      </nav>
      {FIELDS.map(({ key, letter, label, hint, rows }) => (
        <div className="prompt-field" key={key} id={`prompt-field-${key}`}>
          <div className="prompt-field-head">
            <label htmlFor={`prompt-${key}`}>
              <span className="prompt-field-letter">{letter}</span>
              {label}
              {sourceTag(key) ? <span className="prompt-override-tag">{sourceTag(key)}</span> : null}
            </label>
            <button type="button" className="prompt-revert" disabled={busy} onClick={() => void revertField(key)}>
              Revert
            </button>
          </div>
          <span className="prompt-hint">{hint}</span>
          <textarea
            id={`prompt-${key}`}
            value={fields[key] ?? ""}
            onChange={(e) => setFields((f) => ({ ...f, [key]: e.target.value }))}
            rows={rows}
          />
        </div>
      ))}
      <div className="prompt-operator-turn">
        <div className="prompt-field-head">
          <label htmlFor="prompt-operator-question">Operator question (user turn)</label>
        </div>
        <span className="prompt-hint">Sent with Task context (B) on each chat — edit in the composer, not here.</span>
        <textarea id="prompt-operator-question" readOnly value={operatorQuestion || draftMessage} rows={2} />
      </div>
      <div className="prompt-actions">
        {onSavedAndRerun ? (
          <button type="button" className="primary" disabled={busy} onClick={() => void saveAndRerun()}>
            {busy ? "…" : "Save & rerun chat"}
          </button>
        ) : null}
        <button type="button" className={onSavedAndRerun ? undefined : "primary"} disabled={busy} onClick={() => void save()}>
          {busy ? "…" : "Save"}
        </button>
        <button type="button" disabled={busy} onClick={() => void resetAll()}>
          Reset all
        </button>
        <button type="button" disabled={busy} onClick={() => void refreshPreview()}>
          Preview API
        </button>
      </div>
      {msg ? <p className="prompt-msg">{msg}</p> : null}
      {preview ? (
        <details className="prompt-preview">
          <summary>Prompt template preview</summary>
          <pre>{preview}</pre>
        </details>
      ) : null}
      <PromptSampleDialog
        open={samplesOpen}
        onClose={() => setSamplesOpen(false)}
        onApply={applySamplePack}
        busy={busy}
      />
    </div>
  );
}