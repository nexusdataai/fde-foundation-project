import { ModelCompareTool } from "./ModelCompareTool";
import type { UtilitiesTabId } from "./utilitiesConfig";
import type { Model, Ticket } from "./types";

export function UtilitiesPanel({
  tab,
  apiBase,
  ticketId,
  ticket,
  models,
}: {
  tab: UtilitiesTabId;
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