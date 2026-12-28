import type { ToolsTabId } from "./toolsConfig";
import {
  ToolsActivityTab,
  ToolsCatalogTab,
  ToolsHttpTab,
  ToolsMcpTab,
  ToolsOverviewTab,
  ToolsRegistryTab,
} from "./tools/ToolsConnectivityViews";

export function ToolsConnectivityPanel({
  tab,
  apiBase,
  ticketId,
  chapter,
}: {
  tab: ToolsTabId;
  apiBase: string;
  ticketId: string;
  chapter: number;
}) {
  return (
    <div className="nx-tools-shell">
      <div className="nx-tools-content">
        {tab === "overview" ? <ToolsOverviewTab chapter={chapter} /> : null}
        {tab === "catalog" ? <ToolsCatalogTab apiBase={apiBase} chapter={chapter} /> : null}
        {tab === "http" ? <ToolsHttpTab apiBase={apiBase} chapter={chapter} /> : null}
        {tab === "mcp" ? <ToolsMcpTab apiBase={apiBase} chapter={chapter} /> : null}
        {tab === "registry" ? <ToolsRegistryTab apiBase={apiBase} chapter={chapter} /> : null}
        {tab === "activity" ? <ToolsActivityTab apiBase={apiBase} ticketId={ticketId} chapter={chapter} /> : null}
      </div>
    </div>
  );
}