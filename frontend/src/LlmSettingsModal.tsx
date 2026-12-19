import { useCallback, useEffect, useState } from "react";

type ProviderState = {
  configured: boolean;
  masked_key: string;
  model: string;
  default_model: string;
  source: string;
  has_file_override: boolean;
};

type LlmSettings = {
  anthropic: ProviderState;
  openai: ProviderState;
  path: string;
};

export function LlmSettingsModal({
  apiBase,
  open,
  onClose,
  onSaved,
}: {
  apiBase: string;
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  const [meta, setMeta] = useState<LlmSettings | null>(null);
  const [anthropicKey, setAnthropicKey] = useState("");
  const [openaiKey, setOpenaiKey] = useState("");
  const [anthropicModel, setAnthropicModel] = useState("");
  const [openaiModel, setOpenaiModel] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      const res = await fetch(`${apiBase}/v1/llm/settings`);
      const body = (await res.json()) as LlmSettings;
      setMeta(body);
      setAnthropicModel(body.anthropic.model);
      setOpenaiModel(body.openai.model);
      setAnthropicKey("");
      setOpenaiKey("");
    } catch (e) {
      setErr(String(e));
    } finally {
      setLoading(false);
    }
  }, [apiBase]);

  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  async function save() {
    setSaving(true);
    setErr("");
    try {
      const body: Record<string, string> = {
        anthropic_model: anthropicModel.trim(),
        openai_model: openaiModel.trim(),
      };
      if (anthropicKey.trim()) body.anthropic_api_key = anthropicKey.trim();
      if (openaiKey.trim()) body.openai_api_key = openaiKey.trim();
      const res = await fetch(`${apiBase}/v1/llm/settings`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(`Save failed (${res.status})`);
      await load();
      onSaved();
      onClose();
    } catch (e) {
      setErr(String(e));
    } finally {
      setSaving(false);
    }
  }

  async function clearStoredKeys() {
    setSaving(true);
    setErr("");
    try {
      const res = await fetch(`${apiBase}/v1/llm/settings/reset`, { method: "POST" });
      if (!res.ok) throw new Error(`Reset failed (${res.status})`);
      await load();
      onSaved();
    } catch (e) {
      setErr(String(e));
    } finally {
      setSaving(false);
    }
  }

  if (!open) return null;

  return (
    <div
      className="prompt-modal-backdrop"
      role="presentation"
      onClick={onClose}
      onKeyDown={(e) => e.key === "Escape" && onClose()}
    >
      <div
        className="prompt-modal llm-settings-modal"
        role="dialog"
        aria-labelledby="llm-settings-title"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="prompt-modal-head">
          <h2 id="llm-settings-title">Model & API settings</h2>
          <button type="button" className="prompt-modal-close" onClick={onClose}>
            Close
          </button>
        </header>
        <div className="prompt-modal-body">
          <p className="llm-settings-lede">
            Keys are saved in your lab workspace only (not committed to git). When a key is set, the model dropdown
            switches from <strong>mock</strong> to <strong>live</strong> for that provider.
          </p>
          {loading ? <p className="muted">Loading…</p> : null}
          {err ? <div className="err">{err}</div> : null}
          {meta && !loading ? (
            <div className="llm-settings-grid">
              <fieldset className="llm-fieldset">
                <legend>Anthropic (Claude)</legend>
                <label className="llm-label">
                  API key
                  <input
                    type="password"
                    autoComplete="off"
                    placeholder={meta.anthropic.masked_key ? `Current: ${meta.anthropic.masked_key}` : "sk-ant-…"}
                    value={anthropicKey}
                    onChange={(e) => setAnthropicKey(e.target.value)}
                    disabled={meta.anthropic.source === "env"}
                  />
                </label>
                {meta.anthropic.source === "env" ? (
                  <p className="llm-hint">Key loaded from server environment (.env).</p>
                ) : (
                  <p className="llm-hint">Leave blank to keep the saved key.</p>
                )}
                <label className="llm-label">
                  Model ID
                  <input
                    type="text"
                    value={anthropicModel}
                    onChange={(e) => setAnthropicModel(e.target.value)}
                    placeholder={meta.anthropic.default_model}
                  />
                </label>
                <p className="llm-hint">
                  Status: {meta.anthropic.configured ? "live API" : "mock"} · default{" "}
                  {meta.anthropic.default_model}
                </p>
              </fieldset>

              <fieldset className="llm-fieldset">
                <legend>OpenAI (GPT)</legend>
                <label className="llm-label">
                  API key
                  <input
                    type="password"
                    autoComplete="off"
                    placeholder={meta.openai.masked_key ? `Current: ${meta.openai.masked_key}` : "sk-…"}
                    value={openaiKey}
                    onChange={(e) => setOpenaiKey(e.target.value)}
                    disabled={meta.openai.source === "env"}
                  />
                </label>
                {meta.openai.source === "env" ? (
                  <p className="llm-hint">Key loaded from server environment (.env).</p>
                ) : (
                  <p className="llm-hint">Leave blank to keep the saved key.</p>
                )}
                <label className="llm-label">
                  Model ID
                  <input
                    type="text"
                    value={openaiModel}
                    onChange={(e) => setOpenaiModel(e.target.value)}
                    placeholder={meta.openai.default_model}
                  />
                </label>
                <p className="llm-hint">
                  Status: {meta.openai.configured ? "live API" : "mock"} · default {meta.openai.default_model}
                </p>
              </fieldset>
            </div>
          ) : null}

          <div className="llm-settings-actions">
            <button type="button" className="primary" disabled={saving || loading} onClick={() => void save()}>
              {saving ? "Saving…" : "Save settings"}
            </button>
            <button
              type="button"
              disabled={
                saving ||
                loading ||
                (!meta?.anthropic.has_file_override && !meta?.openai.has_file_override)
              }
              onClick={() => void clearStoredKeys()}
            >
              Clear saved keys
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}