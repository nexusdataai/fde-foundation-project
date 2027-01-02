/** AI Stack → Connectors — external connectors (HTTP tools-api, MCP, …). */

export const TOOLS_PAGE_DESCRIPTION =
  "Connect Incident Copilot to ITSM, CRM, collaboration, and observability. Runbooks stay on Knowledge (Chapter 2 RAG) — connectors here are for live systems only.";

export type ToolsTabId = "overview" | "catalog" | "http" | "mcp" | "registry" | "activity";

export type ToolsTabConfig = {
  id: ToolsTabId;
  label: string;
  enabled: boolean;
};

export const TOOLS_TABS: ToolsTabConfig[] = [
  { id: "overview", label: "Overview", enabled: true },
  { id: "catalog", label: "Catalog", enabled: true },
  { id: "http", label: "HTTP connectors", enabled: true },
  { id: "mcp", label: "MCP", enabled: true },
  // Hidden for now: the catalogue and HTTP connectors cover what is needed. Set enabled: true to bring them back.
  { id: "registry", label: "Connector registry", enabled: false },
  { id: "activity", label: "Activity", enabled: false },
];

export function defaultToolsTab(): ToolsTabId {
  return "overview";
}