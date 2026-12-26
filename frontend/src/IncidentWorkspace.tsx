import { IncidentDetailPanel } from "./IncidentDetailPanel";
import { IncidentTable } from "./IncidentTable";
import type { Ticket } from "./types";

export function IncidentWorkspace({
  chapter,
  tickets,
  selectedId,
  openTabs,
  activePane,
  expandRequestId,
  onExpandRequestHandled,
  activityRefresh,
  onSelect,
  onOpenCopilot,
  onOpenInTab,
  onCloseTab,
  onSelectPane,
}: {
  chapter: number;
  tickets: Ticket[];
  selectedId: string;
  openTabs: string[];
  activePane: "list" | string;
  expandRequestId?: string | null;
  onExpandRequestHandled?: () => void;
  activityRefresh: number;
  onSelect: (id: string) => void;
  onOpenCopilot: (id: string) => void;
  onOpenInTab: (id: string) => void;
  onCloseTab: (id: string) => void;
  onSelectPane: (pane: "list" | string) => void;
}) {
  const showRunbook = chapter >= 2;
  const paneTicket = activePane !== "list" ? tickets.find((t) => t.id === activePane) : undefined;

  return (
    <div className="nx-incident-workspace">
      {openTabs.length > 0 ? (
        <div className="nx-incident-pane-tabs" role="tablist" aria-label="Open incidents">
          <button
            type="button"
            role="tab"
            aria-selected={activePane === "list"}
            className={`nx-incident-pane-tab${activePane === "list" ? " is-active" : ""}`}
            onClick={() => onSelectPane("list")}
          >
            All incidents
          </button>
          {openTabs.map((id) => (
            <span
              key={id}
              className={`nx-incident-pane-tab nx-incident-pane-tab--closable${activePane === id ? " is-active" : ""}`}
            >
              <button
                type="button"
                role="tab"
                aria-selected={activePane === id}
                className="nx-incident-pane-tab__label"
                onClick={() => onSelectPane(id)}
              >
                {id}
              </button>
              <button
                type="button"
                className="nx-incident-pane-tab__close"
                aria-label={`Close ${id}`}
                onClick={() => onCloseTab(id)}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      ) : null}

      {activePane === "list" || !paneTicket ? (
        <IncidentTable
          chapter={chapter}
          tickets={tickets}
          selectedId={selectedId}
          expandRequestId={expandRequestId}
          onExpandRequestHandled={onExpandRequestHandled}
          activityRefresh={activityRefresh}
          onSelect={onSelect}
          onOpenCopilot={onOpenCopilot}
          onOpenInTab={onOpenInTab}
        />
      ) : (
        <div className="nx-incident-detail-page">
          <IncidentDetailPanel
            ticket={paneTicket}
            showRunbook={showRunbook}
            activityRefresh={activityRefresh}
            onOpenCopilot={onOpenCopilot}
            variant="page"
          />
        </div>
      )}
    </div>
  );
}