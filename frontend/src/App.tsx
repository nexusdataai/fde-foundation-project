import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { LlmSettingsModal } from "./LlmSettingsModal";
import { PromptEditor } from "./PromptEditor";
import { RagKnowledgePanel } from "./RagKnowledgePanel";

type Ticket = {
  id: string;
  title: string;
  severity: string;
  status: string;
  assignee: string;
  summary: string;
  kind?: string;
  category?: string;
  runbook?: string;
};
type RagSettingsPayload = {
  effective?: { chunk_max_chars: number; chunk_overlap_chars: number; retrieve_top_k: number };
  presets?: Record<string, { chunk_max_chars: number; chunk_overlap_chars: number; retrieve_top_k: number }>;
};
type RetrievePreview = {
  retrieve_query?: string;
  hits?: {
    source: string;
    chunk_index: number;
    char_len: number;
    score?: number;
    preview: string;
  }[];
};
type ToolTrace = { tool: string; connection?: string };
type Msg = {
  role: string;
  content: string;
  model?: string | null;
  citations?: string[];
  tools?: ToolTrace[];
};
type Model = { id: string; label: string; live: boolean };
type Health = {
  chapter?: number;
  tool_connectors?: string[];
};

const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/$/, "") ?? "";
const api = (path: string, init?: RequestInit) => fetch(`${API_BASE}${path}`, init).then((r) => r.json());

export function App() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [models, setModels] = useState<Model[]>([]);
  const [ticketId, setTicketId] = useState("INC-1042");
  const [model, setModel] = useState("claude");
  const [compare, setCompare] = useState(false);
  const [useAgent, setUseAgent] = useState(true);
  const [toolConnection, setToolConnection] = useState<"api" | "mcp">("api");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [draft, setDraft] = useState("What should I do in the first five minutes?");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [traces, setTraces] = useState<unknown[]>([]);
  const [evalReport, setEvalReport] = useState<unknown>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [promptModalOpen, setPromptModalOpen] = useState(false);
  const [llmSettingsOpen, setLlmSettingsOpen] = useState(false);
  const [knowledgeIndex, setKnowledgeIndex] = useState<{
    store?: string;
    documents?: {
      source: string;
      chunks: number;
      avg_char_len?: number;
      max_char_len?: number;
      sha256?: string;
      indexed_at?: string;
    }[];
    total_chunks?: number;
    rag_settings?: { chunk_max_chars: number; chunk_overlap_chars: number; retrieve_top_k: number };
  } | null>(null);
  const [ragSettings, setRagSettings] = useState<RagSettingsPayload | null>(null);
  const [retrievePreview, setRetrievePreview] = useState<RetrievePreview | null>(null);
  const [ragBusy, setRagBusy] = useState(false);

  const chapter = health?.chapter ?? 1;
  const showAgent = chapter >= 2;
  const showKnowledge = chapter >= 2;
  const showToolConnectors = chapter >= 3;
  const showObservability = chapter >= 4;
  const showPromptEditor = chapter === 1;

  const chapterLabel = useMemo(() => `Foundation · Chapter ${chapter}`, [chapter]);
  const ch1PromptModal = showPromptEditor;
  const threadRef = useRef<HTMLDivElement>(null);

  const load = async (id = ticketId) => {
    const [t, m, msgs, h] = await Promise.all([
      api("/v1/tickets"),
      api("/v1/models"),
      api(`/v1/tickets/${id}/messages`),
      api("/health"),
    ]);
    setTickets(t);
    setModels(m);
    setMessages(msgs);
    setHealth(h);
    const ch = (h as Health).chapter ?? 1;
    if (ch >= 4) {
      setTraces(await api("/v1/traces"));
    } else {
      setTraces([]);
    }
    if (ch >= 2) {
      const [idx, rag] = await Promise.all([api("/v1/knowledge/index"), api("/v1/knowledge/settings")]);
      setKnowledgeIndex(idx);
      setRagSettings(rag);
    } else {
      setKnowledgeIndex(null);
      setRagSettings(null);
      setRetrievePreview(null);
    }
  };

  const reindex = async () => {
    setKnowledgeIndex(await api("/v1/knowledge/reindex", { method: "POST" }));
    await load(ticketId);
  };

  const applyRagPreset = async (name: string) => {
    setRagBusy(true);
    try {
      const rag = await api(`/v1/knowledge/settings/preset/${name}`, { method: "POST" });
      setRagSettings(rag);
      setKnowledgeIndex(await api("/v1/knowledge/reindex", { method: "POST" }));
    } finally {
      setRagBusy(false);
    }
  };

  const previewRetrieval = async () => {
    setRagBusy(true);
    try {
      const q = new URLSearchParams({
        ticket_id: ticketId,
        message: draft,
      });
      setRetrievePreview(await api(`/v1/knowledge/retrieve-preview?${q}`));
    } finally {
      setRagBusy(false);
    }
  };

  useEffect(() => {
    void load().catch((e) => setErr(String(e)));
  }, []);

  useEffect(() => {
    if (chapter === 1) setUseAgent(false);
    if (chapter >= 2) setUseAgent(true);
  }, [chapter]);

  useEffect(() => {
    const el = threadRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: messages.length > 1 ? "smooth" : "auto" });
  }, [messages]);

  const send = useCallback(async () => {
    setBusy(true);
    setErr("");
    try {
      const body: Record<string, unknown> = {
        ticket_id: ticketId,
        message: draft,
        model,
        compare,
        use_agent: showAgent ? useAgent : false,
      };
      if (showToolConnectors && useAgent) {
        body.tool_connection = toolConnection;
      }
      const res = await fetch(`${API_BASE}/v1/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(`API ${res.status}`);
      const reader = res.body?.getReader();
      const dec = new TextDecoder();
      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          dec.decode(value, { stream: true });
        }
      }
      await load(ticketId);
    } catch (e) {
      setErr(String(e));
    } finally {
      setBusy(false);
    }
  }, [ticketId, draft, model, compare, showAgent, useAgent, showToolConnectors, toolConnection]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type !== "incident-copilot:send") return;
      void send();
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [send]);

  useEffect(() => {
    if (!promptModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPromptModalOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [promptModalOpen]);

  const runEvals = async () => {
    const report = await api("/v1/evals/run?model=" + model, { method: "POST" });
    setEvalReport(report);
    setTraces(await api("/v1/traces"));
  };

  return (
    <div className={`app${ch1PromptModal ? " app--no-prompt-rail" : ""}`}>
      <aside className="side">
        <div className="brand">
          <h1>Incident Copilot</h1>
          <p>{chapterLabel}</p>
        </div>
        <div className="side-tickets">
          {tickets.map((t) => (
            <button
              key={t.id}
              className={`ticket${t.id === ticketId ? " is-on" : ""}`}
              onClick={() => {
                setTicketId(t.id);
                void load(t.id);
              }}
            >
              <b>
                {t.id} · {t.severity}
                {t.kind === "change" ? " · CHG" : ""}
              </b>
              <small>
                {t.category ? `${t.category} · ` : ""}
                {t.title}
                {t.runbook ? ` · ${t.runbook}` : ""}
              </small>
            </button>
          ))}
        </div>
        {ch1PromptModal ? (
          <div className="side-foot side-foot--stack">
            <button type="button" className="side-agent-btn" onClick={() => setPromptModalOpen(true)}>
              Agent instructions
            </button>
            <button type="button" className="side-agent-btn side-agent-btn--ghost" onClick={() => setLlmSettingsOpen(true)}>
              Model & API settings
            </button>
          </div>
        ) : null}
      </aside>
      <main className="main">
        <div className="bar">
          <select value={model} onChange={(e) => setModel(e.target.value)}>
            {models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
                {m.live ? "" : " · mock"}
              </option>
            ))}
          </select>
          {showAgent ? (
            <label>
              <input type="checkbox" checked={useAgent} onChange={(e) => setUseAgent(e.target.checked)} /> Pydantic AI
              agent
            </label>
          ) : null}
          {showToolConnectors && useAgent ? (
            <label>
              Tools via{" "}
              <select value={toolConnection} onChange={(e) => setToolConnection(e.target.value as "api" | "mcp")}>
                <option value="api">HTTP API</option>
                <option value="mcp">MCP</option>
              </select>
            </label>
          ) : null}
          <label>
            <input type="checkbox" checked={compare} onChange={(e) => setCompare(e.target.checked)} /> compare both
          </label>
          <button type="button" className="bar-settings-btn" onClick={() => setLlmSettingsOpen(true)}>
            Settings
          </button>
          {showKnowledge ? (
            <button type="button" onClick={() => void reindex()}>
              Reindex runbooks
            </button>
          ) : null}
          {showObservability ? (
            <button type="button" onClick={() => void runEvals()}>
              Run evals
            </button>
          ) : null}
        </div>
        {err ? <div className="err">{err}</div> : null}
        <div className="thread" ref={threadRef}>
          {messages.map((m, i) => (
            <div className={`bubble ${m.role}`} key={i}>
              {m.content}
              {m.citations?.length ? (
                <div className="meta">citations: {m.citations.join(", ")}</div>
              ) : null}
              {m.tools?.length ? (
                <div className="meta">
                  tools ({m.tools.map((t) => `${t.tool}${t.connection ? `·${t.connection}` : ""}`).join(", ")})
                </div>
              ) : null}
              <div className="meta">{m.model || m.role}</div>
            </div>
          ))}
        </div>
        <div className="composer">
          <textarea value={draft} onChange={(e) => setDraft(e.target.value)} />
          <button className="primary" type="button" disabled={busy} onClick={() => void send()}>
            {busy ? "…" : "Send"}
          </button>
        </div>
      </main>
      <aside className="rail">
        {!showPromptEditor ? (
          <>
            <h2>Health</h2>
            <pre>{JSON.stringify(health, null, 2)}</pre>
          </>
        ) : null}
        {showKnowledge ? (
          <RagKnowledgePanel
            apiBase={API_BASE}
            ticketId={ticketId}
            draftMessage={draft}
            knowledgeIndex={knowledgeIndex}
            ragSettings={ragSettings}
            retrievePreview={retrievePreview}
            ragBusy={ragBusy}
            onPreset={(name) => void applyRagPreset(name)}
            onReindex={() => void reindex()}
            onPreview={() => void previewRetrieval()}
          />
        ) : null}
        {showObservability ? (
          <>
            <h2>Eval report</h2>
            <pre>{evalReport ? JSON.stringify(evalReport, null, 2) : "Run evals to score golden tickets."}</pre>
            <h2>Traces</h2>
            <pre>{JSON.stringify(traces.slice(0, 8), null, 2)}</pre>
          </>
        ) : null}
      </aside>

      <LlmSettingsModal
        apiBase={API_BASE}
        open={llmSettingsOpen}
        onClose={() => setLlmSettingsOpen(false)}
        onSaved={() => void load(ticketId)}
      />

      {promptModalOpen && ch1PromptModal ? (
        <div
          className="prompt-modal-backdrop"
          role="presentation"
          onClick={() => setPromptModalOpen(false)}
          onKeyDown={(e) => e.key === "Escape" && setPromptModalOpen(false)}
        >
          <div
            className="prompt-modal"
            role="dialog"
            aria-labelledby="prompt-modal-title"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="prompt-modal-head">
              <h2 id="prompt-modal-title">Agent instructions</h2>
              <button type="button" className="prompt-modal-close" onClick={() => setPromptModalOpen(false)}>
                Close
              </button>
            </header>
            <div className="prompt-modal-body">
              <PromptEditor
                apiBase={API_BASE}
                ticketId={ticketId}
                draftMessage={draft}
                layout="modal"
                onSavedAndRerun={() => {
                  setPromptModalOpen(false);
                  void send();
                }}
              />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}