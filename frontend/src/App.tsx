import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { RagKnowledgePanel } from "./RagKnowledgePanel";
import { SettingsDrawer, type SettingsSection } from "./SettingsDrawer";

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
  orchestration?: string;
  rag_store?: string;
  pgvector?: boolean;
  runbooks?: number;
  tool_connectors?: string[];
};

type WorkspaceTab = "copilot" | "knowledge" | "diagnostics";

const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/$/, "") ?? "";
const api = (path: string, init?: RequestInit) => fetch(`${API_BASE}${path}`, init).then((r) => r.json());

function severityClass(sev: string) {
  const s = sev.toUpperCase();
  if (s.includes("1")) return "nx-sev nx-sev--1";
  if (s.includes("2")) return "nx-sev nx-sev--2";
  if (s.includes("3")) return "nx-sev nx-sev--3";
  return "nx-sev nx-sev--4";
}

function DiagnosticsPanel({
  health,
  evalReport,
  traces,
  showObservability,
  onRunEvals,
}: {
  health: Health | null;
  evalReport: unknown;
  traces: unknown[];
  showObservability: boolean;
  onRunEvals: () => void;
}) {
  if (!health) return <p className="nx-panel-lede">Loading API health…</p>;
  const rows: [string, string][] = [
    ["Chapter", String(health.chapter ?? "—")],
    ["Orchestration", health.orchestration ?? "—"],
    ["RAG store", health.rag_store ?? "—"],
    ["pgvector", health.pgvector == null ? "—" : health.pgvector ? "ready" : "off"],
    ["Runbook chunks", health.runbooks == null ? "—" : String(health.runbooks)],
  ];
  return (
    <div className="nx-diagnostics">
      <p className="nx-panel-lede">Live values from <code>GET /health</code>. Use this pane to confirm chapter tag and data layer before marking the lab complete.</p>
      <dl className="nx-kv">
        {rows.map(([k, v]) => (
          <div key={k} className="nx-kv-row">
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {showObservability ? (
        <>
          <p className="nx-panel-lede">Guardrails and traces (Chapter 4+).</p>
          <button type="button" className="nx-btn nx-btn--secondary" onClick={() => void onRunEvals()}>
            Run evals
          </button>
          {evalReport ? (
            <>
              <h3 className="nx-panel-h3">Eval report</h3>
              <pre className="nx-code-block">{JSON.stringify(evalReport, null, 2)}</pre>
            </>
          ) : null}
          <h3 className="nx-panel-h3">Traces</h3>
          <pre className="nx-code-block">{JSON.stringify(traces.slice(0, 8), null, 2)}</pre>
        </>
      ) : null}
    </div>
  );
}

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
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>("copilot");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState<SettingsSection>("instructions");
  const [knowledgeIndex, setKnowledgeIndex] = useState<{
    store?: string;
    documents?: {
      source: string;
      chunks: number;
      avg_char_len?: number;
      max_char_len?: number;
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
      const q = new URLSearchParams({ ticket_id: ticketId, message: draft });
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
    if (!showKnowledge && workspaceTab === "knowledge") setWorkspaceTab("copilot");
  }, [showKnowledge, workspaceTab]);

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

  const runEvals = async () => {
    const report = await api("/v1/evals/run?model=" + model, { method: "POST" });
    setEvalReport(report);
    setTraces(await api("/v1/traces"));
  };

  const openSettings = (section: SettingsSection = showPromptEditor ? "instructions" : "models") => {
    setSettingsSection(section);
    setSettingsOpen(true);
  };

  const tabs: { id: WorkspaceTab; label: string; show: boolean }[] = [
    { id: "copilot", label: "Copilot", show: true },
    { id: "knowledge", label: "Knowledge", show: showKnowledge },
    { id: "diagnostics", label: "Diagnostics", show: true },
  ];

  return (
    <div className="nx-app">
      <header className="nx-topbar">
        <div className="nx-topbar-start">
          <div className="nx-logo" aria-hidden>
            <span className="nx-logo-mark" />
          </div>
          <nav className="nx-crumb" aria-label="Breadcrumb">
            <span className="nx-crumb-muted">Workspace</span>
            <span className="nx-crumb-sep">/</span>
            <span className="nx-crumb-current">Incident Copilot</span>
          </nav>
          <span className="nx-badge">{chapterLabel}</span>
        </div>
        <div className="nx-topbar-end">
          <button type="button" className="nx-btn nx-btn--ghost" onClick={() => openSettings()}>
            Settings
          </button>
        </div>
      </header>

      <div className="nx-shell">
        <aside className="nx-sidebar">
          <div className="nx-sidebar-head">
            <p className="nx-sidebar-label">Incidents</p>
            <p className="nx-sidebar-meta">{tickets.length} tickets · lab corpus</p>
          </div>
          <div className="nx-ticket-list">
            {tickets.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`nx-ticket${t.id === ticketId ? " is-active" : ""}`}
                onClick={() => {
                  setTicketId(t.id);
                  void load(t.id);
                }}
              >
                <div className="nx-ticket-top">
                  <span className={severityClass(t.severity)}>{t.severity}</span>
                  <span className="nx-ticket-id">{t.id}</span>
                  {t.kind === "change" ? <span className="nx-ticket-tag">CHG</span> : null}
                </div>
                <span className="nx-ticket-title">{t.title}</span>
                <span className="nx-ticket-sub">
                  {t.category ? `${t.category} · ` : ""}
                  {t.runbook ?? t.status}
                </span>
              </button>
            ))}
          </div>
        </aside>

        <section className="nx-main">
          <nav className="nx-workspace-tabs" aria-label="Workspace views">
            {tabs
              .filter((t) => t.show)
              .map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`nx-workspace-tab${workspaceTab === t.id ? " is-active" : ""}`}
                  onClick={() => setWorkspaceTab(t.id)}
                >
                  {t.label}
                </button>
              ))}
          </nav>

          {workspaceTab === "copilot" ? (
            <>
              <div className="nx-toolbar">
                <label className="nx-field nx-field--grow">
                  <span className="nx-field-label">Model</span>
                  <select className="nx-select" value={model} onChange={(e) => setModel(e.target.value)}>
                    {models.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                        {m.live ? "" : " · mock"}
                      </option>
                    ))}
                  </select>
                </label>
                {showAgent ? (
                  <label className="nx-check">
                    <input type="checkbox" checked={useAgent} onChange={(e) => setUseAgent(e.target.checked)} />
                    <span>Pydantic AI agent</span>
                  </label>
                ) : null}
                {showToolConnectors && useAgent ? (
                  <label className="nx-field">
                    <span className="nx-field-label">Tools</span>
                    <select
                      className="nx-select"
                      value={toolConnection}
                      onChange={(e) => setToolConnection(e.target.value as "api" | "mcp")}
                    >
                      <option value="api">HTTP API</option>
                      <option value="mcp">MCP</option>
                    </select>
                  </label>
                ) : null}
                <label className="nx-check">
                  <input type="checkbox" checked={compare} onChange={(e) => setCompare(e.target.checked)} />
                  <span>Compare both</span>
                </label>
              </div>
              {err ? <div className="nx-alert nx-alert--error">{err}</div> : null}
              <div className="nx-thread" ref={threadRef}>
                {messages.length === 0 ? (
                  <div className="nx-empty-thread">
                    <h2>What do you want to investigate?</h2>
                    <p>Ask about the selected incident. Answers use the ticket context and chapter prompt policy.</p>
                  </div>
                ) : null}
                {messages.map((m, i) => (
                  <div className={`nx-bubble nx-bubble--${m.role}`} key={i}>
                    <div className="nx-bubble-body">{m.content}</div>
                    {m.citations?.length ? (
                      <div className="nx-bubble-meta">Citations: {m.citations.join(", ")}</div>
                    ) : null}
                    {m.tools?.length ? (
                      <div className="nx-bubble-meta">
                        Tools: {m.tools.map((t) => `${t.tool}${t.connection ? `·${t.connection}` : ""}`).join(", ")}
                      </div>
                    ) : null}
                    <div className="nx-bubble-meta">{m.model || m.role}</div>
                  </div>
                ))}
              </div>
              <div className="nx-composer">
                <textarea
                  className="nx-composer-input"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Describe what you need from the copilot…"
                  rows={3}
                />
                <button type="button" className="nx-btn nx-btn--primary nx-composer-send" disabled={busy} onClick={() => void send()}>
                  {busy ? "Sending…" : "Send"}
                </button>
              </div>
            </>
          ) : null}

          {workspaceTab === "knowledge" && showKnowledge ? (
            <div className="nx-panel-scroll">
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
            </div>
          ) : null}

          {workspaceTab === "diagnostics" ? (
            <div className="nx-panel-scroll">
              <DiagnosticsPanel
                health={health}
                evalReport={evalReport}
                traces={traces}
                showObservability={showObservability}
                onRunEvals={() => void runEvals()}
              />
            </div>
          ) : null}
        </section>
      </div>

      <SettingsDrawer
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        section={settingsSection}
        onSectionChange={setSettingsSection}
        showInstructions={showPromptEditor}
        apiBase={API_BASE}
        ticketId={ticketId}
        draftMessage={draft}
        onRefresh={() => void load(ticketId)}
        onSavedAndRerun={() => {
          setSettingsOpen(false);
          void send();
        }}
      />
    </div>
  );
}