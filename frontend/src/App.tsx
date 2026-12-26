import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";

import { AppNav } from "./AppNav";
import { PlatformSwitcher } from "./PlatformSwitcher";
import { WorkspacePageTabs } from "./WorkspacePageTabs";
import { useTheme } from "./useTheme";
import { CopilotChat } from "./CopilotChat";
import { CockpitPanel } from "./CockpitPanel";
import { LiveStatusPill } from "./LiveStatusPill";
import { ToolsPanel } from "./ToolsPanel";
import { defaultToolsTab, type ToolsTabId } from "./toolsConfig";
import { IncidentWorkspace } from "./IncidentWorkspace";
import { RagKnowledgePanel } from "./RagKnowledgePanel";
import { AgentInstructionsPanel } from "./AgentInstructionsPanel";
import { ApprovalsPanel } from "./ApprovalsPanel";
import { CampaignsPanel } from "./CampaignsPanel";
import { SettingsDrawer } from "./SettingsDrawer";
import { navGroupForView, NAV_PAGE_TITLE } from "./navConfig";
import { reloadTicketsFromServer } from "./campaignApi";
import { OperationsPanel } from "./OperationsPanel";
import { SearchPalette } from "./SearchPalette";
import type { SearchHit } from "./searchApi";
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

const STUDIO_VIEWS: NavView[] = ["copilot", "tools", "instructions", "campaigns", "approvals"];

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
  const [navView, setNavView] = useState<NavView>("cockpit");
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantLayout, setAssistantLayout] = useState<"docked" | "fullscreen">("docked");
  const [assistantWidth, setAssistantWidth] = useState(420);
  const assistantResizeRef = useRef<{ startX: number; startW: number } | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [knowledgeIndex, setKnowledgeIndex] = useState<{
    store?: string;
    documents?: { source: string; chunks: number; avg_char_len?: number; max_char_len?: number }[];
    total_chunks?: number;
    rag_settings?: { chunk_max_chars: number; chunk_overlap_chars: number; retrieve_top_k: number };
  } | null>(null);
  const [ragSettings, setRagSettings] = useState<RagSettingsPayload | null>(null);
  const [retrievePreview, setRetrievePreview] = useState<RetrievePreview | null>(null);
  const [ragBusy, setRagBusy] = useState(false);
  const [workspaceRefresh, setWorkspaceRefresh] = useState(0);
  const [toolsTab, setToolsTab] = useState<ToolsTabId>(defaultToolsTab());
  const [searchOpen, setSearchOpen] = useState(false);
  const [expandIncidentId, setExpandIncidentId] = useState<string | null>(null);
  const [incidentsRefreshing, setIncidentsRefreshing] = useState(false);
  const [incidentOpenTabs, setIncidentOpenTabs] = useState<string[]>([]);
  const [incidentActivePane, setIncidentActivePane] = useState<"list" | string>("list");

  const { theme, toggleTheme } = useTheme();
  const chapter = health?.chapter ?? 1;
  const showAgent = chapter >= 2;
  const showKnowledge = chapter >= 2;
  const showToolConnectors = chapter >= 3;
  const showObservability = chapter >= 4;
  const showPromptEditor = chapter === 1;

  const chapterLabel = useMemo(() => `Foundation · Chapter ${chapter}`, [chapter]);
  const selectedTicket = useMemo(() => tickets.find((t) => t.id === ticketId), [tickets, ticketId]);
  const threadRef = useRef<HTMLDivElement>(null);
  const navGroupLabel = navGroupForView(navView, chapter)?.label ?? "Workspace";
  const navPageLabel = NAV_PAGE_TITLE[navView];

  const studioView = STUDIO_VIEWS.includes(navView);
  const assistantDocked = assistantOpen && !studioView;
  const chatScrollActive = navView === "copilot" || assistantDocked;

  const refreshTickets = useCallback(async () => {
    try {
      await reloadTicketsFromServer();
    } catch {
      /* same-origin lab: reload optional if route unavailable */
    }
    const t = await api("/v1/tickets");
    setTickets(Array.isArray(t) ? t : []);
    return t as Ticket[];
  }, []);

  const load = async (id = ticketId) => {
    try {
      await reloadTicketsFromServer();
    } catch {
      /* optional */
    }
    const [t, m, msgs, h] = await Promise.all([
      api("/v1/tickets"),
      api("/v1/models"),
      api(`/v1/tickets/${id}/messages`),
      api("/health"),
    ]);
    setTickets(Array.isArray(t) ? t : []);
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

  const closeAssistant = () => {
    setAssistantOpen(false);
    setAssistantLayout("docked");
  };

  const onAssistantResizeStart = (e: PointerEvent<HTMLDivElement>) => {
    if (assistantLayout !== "docked") return;
    e.preventDefault();
    assistantResizeRef.current = { startX: e.clientX, startW: assistantWidth };
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.classList.add("is-dragging");
  };

  const onAssistantResizeMove = (e: PointerEvent<HTMLDivElement>) => {
    const snap = assistantResizeRef.current;
    if (!snap) return;
    const delta = snap.startX - e.clientX;
    const max = Math.min(960, Math.round(window.innerWidth * 0.88));
    setAssistantWidth(Math.min(Math.max(snap.startW + delta, 320), max));
  };

  const onAssistantResizeEnd = (e: PointerEvent<HTMLDivElement>) => {
    assistantResizeRef.current = null;
    e.currentTarget.classList.remove("is-dragging");
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleNavigate = (view: NavView) => {
    setNavView(view);
    if (STUDIO_VIEWS.includes(view)) setAssistantOpen(false);
    if (view === "incidents") void refreshTickets();
  };

  const openIncidentTab = (id: string) => {
    selectTicket(id);
    setIncidentOpenTabs((tabs) => (tabs.includes(id) ? tabs : [...tabs, id]));
    setIncidentActivePane(id);
  };

  const closeIncidentTab = (id: string) => {
    setIncidentOpenTabs((tabs) => {
      const next = tabs.filter((t) => t !== id);
      setIncidentActivePane((pane) => (pane === id ? (next[next.length - 1] ?? "list") : pane));
      return next;
    });
  };

  const onSearchHit = (hit: SearchHit) => {
    setSearchOpen(false);
    const tid = hit.ticket_id ?? (hit.kind === "incident" ? hit.id : undefined);
    if (hit.tools_tab) setToolsTab(hit.tools_tab as ToolsTabId);
    if (tid) {
      if (hit.kind === "incident" || hit.nav === "incidents") {
        openIncidentTab(tid);
      } else {
        selectTicket(tid);
        setExpandIncidentId(tid);
      }
    }
    if (hit.nav) handleNavigate(hit.nav as NavView);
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
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (chapter === 1) setUseAgent(false);
    if (chapter >= 2) setUseAgent(true);
  }, [chapter]);

  useEffect(() => {
    if (!showKnowledge && navView === "knowledge") setNavView("cockpit");
  }, [showKnowledge, navView]);

  useEffect(() => {
    if (!showPromptEditor && navView === "instructions") setNavView("copilot");
  }, [showPromptEditor, navView]);

  useEffect(() => {
    const el = threadRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: messages.length > 1 ? "smooth" : "auto" });
  }, [messages, chatScrollActive]);

  const send = useCallback(async (messageText?: string) => {
    const message = (messageText ?? draft).trim();
    if (!message) return;
    if (messageText) setDraft(messageText);
    setBusy(true);
    setErr("");
    try {
      const body: Record<string, unknown> = {
        ticket_id: ticketId,
        message,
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

  const openSettings = () => {
    setSettingsOpen(true);
  };

  const activeModel = models.find((m) => m.id === model);
  const modelLabel = activeModel
    ? `${activeModel.label}${activeModel.live ? "" : " · mock"}`
    : model;

  const chatProps = {
    ticketId,
    messages,
    draft,
    onDraftChange: setDraft,
    busy,
    err,
    onSend: () => void send(),
    onSendPrompt: (text: string) => void send(text),
    modelLabel,
    threadRef,
  };

  const appStyle =
    assistantDocked && assistantLayout === "docked"
      ? ({ ["--nx-assistant-w" as string]: `${assistantWidth}px` } as CSSProperties)
      : undefined;

  return (
    <div
      className={`nx-app${assistantDocked ? " nx-app--assistant-open" : ""}${
        assistantDocked && assistantLayout === "fullscreen" ? " nx-app--assistant-fullscreen" : ""
      }`}
      style={appStyle}
    >
      <div className="nx-shell">
        <AppNav
          active={navView}
          chapter={chapter}
          chapterLabel={chapterLabel}
          onNavigate={handleNavigate}
          onSettings={() => openSettings()}
          onHelp={() => window.open("https://fde.thenexusai.tech/foundation", "_blank", "noopener")}
        />

        <div className="nx-column">
          <header className="nx-topbar">
            <div className="nx-topbar-start">
              <nav className="nx-crumb" aria-label="Breadcrumb">
                <span className="nx-crumb-muted">Foundation</span>
                <span className="nx-crumb-sep">/</span>
                <span className="nx-crumb-muted">Incident Copilot</span>
                <span className="nx-crumb-sep">/</span>
                <span className="nx-crumb-muted">{navGroupLabel}</span>
                <span className="nx-crumb-sep">/</span>
                <span className="nx-crumb-current">{navPageLabel}</span>
              </nav>
            </div>
            <div className="nx-topbar-center">
              <LiveStatusPill />
            </div>
            <div className="nx-topbar-end">
              <button
                type="button"
                className="nx-topbar-search"
                onClick={() => setSearchOpen(true)}
              >
                <span className="nx-topbar-search__icon" aria-hidden>
                  ⌕
                </span>
                <span className="nx-topbar-search__label">Search or jump to…</span>
                <span className="nx-kbd-group">
                  <kbd>Ctrl</kbd>
                  <kbd>K</kbd>
                </span>
              </button>
              <PlatformSwitcher />
              <button
                type="button"
                className="nx-icon-btn"
                aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
                onClick={toggleTheme}
              >
                {theme === "dark" ? "☀" : "☽"}
              </button>
              <div className="nx-user-pill" title="Lab learner">
                <span>LD</span>
              </div>
            </div>
          </header>

          <WorkspacePageTabs
            chapter={chapter}
            active={navView}
            onChange={handleNavigate}
            toolsTab={navView === "tools" ? toolsTab : undefined}
            onToolsTabChange={navView === "tools" ? setToolsTab : undefined}
            actions={
              navView === "incidents" ? (
                <div className="nx-pagebar-incidents-meta">
                  <span className="nx-pagebar-incidents-meta__count">
                    <strong>{tickets.length}</strong> incidents
                  </span>
                  <button
                    type="button"
                    className="nx-btn nx-btn--ghost nx-btn--sm"
                    disabled={incidentsRefreshing}
                    onClick={() => {
                      setIncidentsRefreshing(true);
                      void refreshTickets().finally(() => setIncidentsRefreshing(false));
                    }}
                  >
                    {incidentsRefreshing ? "Refreshing…" : "Refresh"}
                  </button>
                </div>
              ) : undefined
            }
          />

          <div className="nx-workspace">
            <section className="nx-main">
            {navView === "cockpit" ? (
              <CockpitPanel
                chapter={chapter}
                health={health}
                tickets={tickets}
                selectedId={ticketId}
                messageCount={messages.length}
                showKnowledge={showKnowledge}
                onNavigate={handleNavigate}
                onSelectIncident={selectTicket}
              />
            ) : null}

            {navView === "incidents" ? (
              <IncidentWorkspace
                chapter={chapter}
                tickets={tickets}
                selectedId={ticketId}
                openTabs={incidentOpenTabs}
                activePane={incidentActivePane}
                expandRequestId={expandIncidentId}
                onExpandRequestHandled={() => setExpandIncidentId(null)}
                activityRefresh={messages.length}
                onSelect={selectTicket}
                onOpenCopilot={openAssistantFor}
                onOpenInTab={openIncidentTab}
                onCloseTab={closeIncidentTab}
                onSelectPane={(pane) => {
                  setIncidentActivePane(pane);
                  if (pane !== "list") selectTicket(pane);
                }}
              />
            ) : null}

            {navView === "campaigns" ? (
              <CampaignsPanel
                onTicketsChanged={() => {
                  void refreshTickets();
                  setWorkspaceRefresh((n) => n + 1);
                }}
                onOpenIncidents={() => handleNavigate("incidents")}
                onOpenApprovals={() => handleNavigate("approvals")}
                onOpenIncident={(id) => {
                  selectTicket(id);
                  handleNavigate("incidents");
                }}
              />
            ) : null}

            {navView === "approvals" ? (
              <ApprovalsPanel
                refreshToken={workspaceRefresh}
                onOpenCampaigns={() => handleNavigate("campaigns")}
                onSelectTicket={(id) => {
                  selectTicket(id);
                  handleNavigate("incidents");
                }}
              />
            ) : null}

            {navView === "copilot" ? (
              <CopilotChat {...chatProps} variant="workspace" ticket={selectedTicket} />
            ) : null}

            {navView === "instructions" && showPromptEditor ? (
              <AgentInstructionsPanel
                apiBase={API_BASE}
                ticketId={ticketId}
                draftMessage={draft}
                onSavedAndRerun={() => {
                  handleNavigate("copilot");
                  void send();
                }}
              />
            ) : null}

            {navView === "tools" ? (
              <ToolsPanel
                tab={toolsTab}
                apiBase={API_BASE}
                ticketId={ticketId}
                ticket={selectedTicket}
                models={models}
              />
            ) : null}

            {navView === "knowledge" && showKnowledge ? (
              <div className="nx-panel-scroll">
                <p className="nx-page-lede nx-page-lede--inset">RAG indexing and retrieval for runbooks (Chapter 2+).</p>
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
              <div className="nx-panel-scroll nx-panel-scroll--operations">
                <OperationsPanel
                  apiBase={API_BASE}
                  chapter={chapter}
                  ticketId={ticketId}
                  health={health}
                  traces={traces}
                  evalReport={evalReport}
                  showObservability={showObservability}
                  onRunEvals={() => void runEvals()}
                />
              </div>
            ) : null}
          </section>

          {assistantDocked ? (
            <aside
              className={`nx-assistant-dock${
                assistantLayout === "fullscreen" ? " nx-assistant-dock--fullscreen" : ""
              }`}
              aria-label="Nexus assistant"
            >
              {assistantLayout === "docked" ? (
                <div
                  className="nx-assistant-resize-handle"
                  role="separator"
                  aria-orientation="vertical"
                  aria-label="Resize assistant panel"
                  onPointerDown={onAssistantResizeStart}
                  onPointerMove={onAssistantResizeMove}
                  onPointerUp={onAssistantResizeEnd}
                  onPointerCancel={onAssistantResizeEnd}
                />
              ) : null}
              <CopilotChat
                {...chatProps}
                variant="dock"
                dockLayout={assistantLayout}
                onToggleDockLayout={() =>
                  setAssistantLayout((m) => (m === "fullscreen" ? "docked" : "fullscreen"))
                }
                onCollapse={closeAssistant}
              />
            </aside>
          ) : null}
          </div>
        </div>
      </div>

      {!assistantOpen && !studioView ? (
        <button type="button" className="nx-ask-fab" onClick={() => openAssistantFor(ticketId)}>
          <span className="nx-ask-fab-mark" aria-hidden />
          Ask Nexus
        </button>
      ) : null}

      <SearchPalette
        open={searchOpen}
        chapter={chapter}
        onClose={() => setSearchOpen(false)}
        onSelect={onSearchHit}
      />

      <SettingsDrawer
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        apiBase={API_BASE}
        onRefresh={() => void load(ticketId)}
        models={models}
        model={model}
        onModelChange={setModel}
        compare={compare}
        onCompareChange={setCompare}
        showAgent={showAgent}
        useAgent={useAgent}
        onUseAgentChange={setUseAgent}
        showToolConnectors={showToolConnectors}
        toolConnection={toolConnection}
        onToolConnectionChange={setToolConnection}
      />
    </div>
  );
}