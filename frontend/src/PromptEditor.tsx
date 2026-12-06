import { useCallback, useEffect, useState } from "react";

type Settings = {
  defaults: Record<string, string>;
  effective: Record<string, string>;
  sources: Record<string, string>;
};

const FIELDS: Array<{ key: keyof Settings["effective"]; label: string; hint: string; rows: number }> = [
  { key: "role", label: "Role (A)", hint: "Who the agent is", rows: 4 },
  { key: "domain_knowledge", label: "Domain knowledge (C)", hint: "Stable rules the model must follow", rows: 5 },
  { key: "few_shot", label: "Few-shot (D)", hint: "Format and tone examples", rows: 8 },
  { key: "behavior", label: "Behavior (E)", hint: "Style, refusals, length", rows: 5 },
];

export function PromptEditor({
  apiBase,
  ticketId,
  draftMessage,
  layout = "rail",
  onSavedAndRerun,
}: {
  apiBase: string;
  ticketId: string;
  draftMessage: string;
  layout?: "rail" | "modal";
  onSavedAndRerun?: () => void;
}) {
  const [fields, setFields] = useState<Record<string, string>>({});
  const [defaults, setDefaults] = useState<Record<string, string>>({});
  const [sources, setSources] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [preview, setPreview] = useState<string | null>(null);

  const url = (path: string) => `${apiBase}${path}`;

  const load = useCallback(async () => {
    const r = await fetch(url("/v1/prompt/settings"));
    if (!r.ok) throw new Error(`Settings ${r.status}`);
    const data: Settings = await r.json();
    setDefaults(data.defaults);
    setFields({ ...data.effective });
    setSources(data.sources);
  }, [apiBase]);

  useEffect(() => {
    void load().catch((e) => setMsg(String(e)));
  }, [load]);

  const save = async (opts?: { quiet?: boolean }) => {
    setBusy(true);
    if (!opts?.quiet) setMsg("");
    try {
      const r = await fetch(url("/v1/prompt/settings"), {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(fields),
      });
      if (!r.ok) {
        const err = await r.json().catch(() => ({}));
        throw new Error(typeof err.detail === "string" ? err.detail : `Save failed ${r.status}`);
      }
      const data = await r.json();
      setFields({ ...data.effective });
      setSources(data.sources);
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
      const r = await fetch(url("/v1/prompt/settings/reset"), {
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

  const revertField = (key: string) => {
    setFields((f) => ({ ...f, [key]: defaults[key] ?? "" }));
  };

  const refreshPreview = async () => {
    setBusy(true);
    try {
      const q = new URLSearchParams({ ticket_id: ticketId, message: draftMessage });
      const r = await fetch(url(`/v1/prompt/template?${q}`));
      const data = await r.json();
      setPreview(JSON.stringify({ system: data.system, user: data.user }, null, 2));
    } catch (e) {
      setMsg(String(e));
    } finally {
      setBusy(false);
    }
  };

  const isModal = layout === "modal";

  return (
    <div className={`prompt-editor${isModal ? " prompt-editor--modal" : ""}`}>
      <p className="prompt-editor-lede">
        Task context (B) still comes from the ticket each turn. Edit A, C, D, and E below.
      </p>
      {FIELDS.map(({ key, label, hint, rows }) => (
        <div className="prompt-field" key={key}>
          <div className="prompt-field-head">
            <label htmlFor={`prompt-${key}`}>
              {label}
              {sources[key] === "override" ? <span className="prompt-override-tag">custom</span> : null}
            </label>
            <button type="button" className="prompt-revert" disabled={busy} onClick={() => revertField(key)}>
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
    </div>
  );
}