import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { AppNav } from "./AppNav";
import { CopilotChat } from "./CopilotChat";
import { IncidentTable } from "./IncidentTable";
import { RagKnowledgePanel } from "./RagKnowledgePanel";
import { SettingsDrawer, type SettingsSection } from "./SettingsDrawer";
import type { Health, Msg, Model, NavView, Ticket } from "./types";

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

const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/$/, "") ?? "";
const api = (path: string, init?: RequestInit) => fetch(`${API_BASE}${path}`, init).then((r) => r.json());

const NAV_CRUMB: Record<NavView, string> = {
  incidents: "Incidents",
  copilot: "Copilot",
  knowledge: "Knowledge",
  diagnostics: "Diagnostics",
};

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
      <header className="nx-page-head">
        <h1 className="nx-page-title">Diagnostics</h1>
        <p className="nx-page-lede">Live API health and optional observability hooks.</p>
      </header>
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

function CopilotContextPane({
  ticket,
  onPrompt,
}: {
  ticket: Ticket | undefined;
  onPrompt: (text: string) => void;
}) {
  if (!ticket) return null;
  const prompts = [
    "What should I check in the first five minutes?",
    "Most likely root cause and evidence that would change your mind?",
    "Rollback vs keep investigating — risks of each?",
  ];
  return (
    <div className="nx-copilot-context">
      <h1 className="nx-page-title">Reasoning · {ticket.id}</h1>
      <p className="nx-page-lede">{ticket.summary}</p>
      <div className="nx-prompt-cards">
        {prompts.map((p) => (
          <button key={p} type="button" className="nx-prompt-card" onClick={() => onPrompt(p)}>
            <p>{p}</p>
          </button>
        ))}
      </div>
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
  const [navView, setNavView] = useState<NavView>("incidents");
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState<SettingsSection>("instructions");
  const [knowledgeIndex, setKnowledgeIndex] = useState<{
    store?: string;
    documents?: { source: string; chunks: number; avg_char_len?: number; max_char_len?: number }[];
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
  const selectedTicket = useMemo(() => tickets.find((t) => t.id === ticketId), [tickets, ticketId]);
  const threadRef = useRef<HTMLDivElement>(null);

  const chatInMain = navView === "copilot" && !assistantOpen;
  const chatInDock = assistantOpen;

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
    if (ch >= 4) setTraces(await api("/v1/traces"));
    else setTraces([]);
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

  const selectTicket = (id: string) => {
    setTicketId(id);
    void load(id);
  };

  const openAssistantFor = (id: string) => {
    selectTicket(id);
    setAssistantOpen(true);
  };

  const handleNavigate = (view: NavView) => {
    setNavView(view);
    if (view === "copilot") setAssistantOpen(true);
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
    if (!showKnowledge && navView === "knowledge") setNavView("incidents");
  }, [showKnowledge, navView]);

  useEffect(() => {
    const el = threadRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: messages.length > 1 ? "smooth" : "auto" });
  }, [messages, chatInMain, chatInDock]);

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
      if (showToolConnectors && useAgent) body.tool_connection = toolConnection;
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

  const chatProps = {
    ticketId,
    models,
    model,
    onModelChange: setModel,
    showAgent,
    useAgent,
    onUseAgentChange: setUseAgent,
    showToolConnectors,
    toolConnection,
    onToolConnectionChange: setToolConnection,
    compare,
    onCompareChange: setCompare,
    messages,
    draft,
    onDraftChange: setDraft,
    busy,
    err,
    onSend: () => void send(),
    threadRef,
  };

  return (
    <div className={`nx-app${assistantOpen ? " nx-app--assistant-open" : ""}`}>
      <header className="nx-topbar">
        <div className="nx-topbar-start">
          <nav className="nx-crumb" aria-label="Breadcrumb">
            <span className="nx-crumb-muted">Workspace</span>
            <span className="nx-crumb-sep">/</span>
            <span className="nx-crumb-muted">Incident Copilot</span>
            <span className="nx-crumb-sep">/</span>
            <span className="nx-crumb-current">{NAV_CRUMB[navView]}</span>
          </nav>
          <span className="nx-badge">{chapterLabel}</span>
        </div>
      </header>

      <div className="nx-shell">
        <AppNav
          active={navView}
          chapter={chapter}
          onNavigate={handleNavigate}
          onSettings={() => openSettings()}
        />

        <div className="nx-workspace">
          <section className="nx-main">
            {navView === "incidents" ? (
              <IncidentTable
                tickets={tickets}
                selectedId={ticketId}
                onSelect={selectTicket}
                onOpenCopilot={openAssistantFor}
              />
            ) : null}

            {navView === "copilot" && assistantOpen ? (
              <CopilotContextPane ticket={selectedTicket} onPrompt={setDraft} />
            ) : null}

            {navView === "copilot" && !assistantOpen ? (
              <CopilotChat {...chatProps} variant="main" />
            ) : null}

            {navView === "knowledge" && showKnowledge ? (
              <div className="nx-panel-scroll">
                <header className="nx-page-head nx-page-head--inset">
                  <h1 className="nx-page-title">Knowledge</h1>
                  <p className="nx-page-lede">RAG indexing and retrieval for runbooks (Chapter 2+).</p>
                </header>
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

            {navView === "diagnostics" ? (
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

          {assistantOpen ? (
            <aside className="nx-assistant-dock" aria-label="Nexus assistant">
              <CopilotChat
                {...chatProps}
                variant="dock"
                onCollapse={() => setAssistantOpen(false)}
              />
            </aside>
          ) : null}
        </div>
      </div>

      {!assistantOpen ? (
        <button
          type="button"
          className="nx-ask-fab"
          onClick={() => setAssistantOpen(true)}
        >
          <span className="nx-ask-fab-mark" aria-hidden />
          Ask Nexus
        </button>
      ) : null}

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