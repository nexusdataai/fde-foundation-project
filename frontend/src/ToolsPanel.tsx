import { ModelCompareTool } from "./ModelCompareTool";
import type { ToolsTabId } from "./toolsConfig";
import type { Model, Ticket } from "./types";

export function ToolsPanel({
  tab,
  apiBase,
  ticketId,
  ticket,
  models,
}: {
  tab: ToolsTabId;
  apiBase: string;
  ticketId: string;
  ticket?: Ticket;
  models: Model[];
}) {
  return (
    <div className="nx-tools-shell">
      <div className="nx-tools-content">
        {tab === "model-compare" ? (
          <ModelCompareTool apiBase={apiBase} ticketId={ticketId} ticket={ticket} models={models} />
        ) : null}
      </div>
    </div>
  );
}