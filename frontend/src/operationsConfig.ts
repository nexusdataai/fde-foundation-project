export type OperationsView = "monitoring" | "diagnostics" | "runbooks" | "ai-governance";
export type MonitoringSection = "infra" | "app";

export type OperationsTabDef = {
  id: string;
  label: string;
  icon: string;
  view: OperationsView;
  section?: MonitoringSection;
  chapterMin?: number;
};

export const OPERATIONS_VIEWS: { id: OperationsView; label: string; icon: string }[] = [
  { id: "monitoring", label: "Monitoring", icon: "heartbeat" },
  { id: "diagnostics", label: "Diagnostics", icon: "stethoscope" },
  { id: "runbooks", label: "Runbooks", icon: "clipboard" },
  { id: "ai-governance", label: "AI Governance", icon: "shield" },
];

export const MONITORING_SECTIONS: { id: MonitoringSection; label: string; icon: string }[] = [
  { id: "app", label: "App", icon: "apps" },
  { id: "infra", label: "Infra", icon: "server" },
];

export const DEFAULT_MONITORING_SECTION: MonitoringSection = "infra";
export const DEFAULT_TAB_ID = "monitoring";

export const OPERATIONS_TABS: OperationsTabDef[] = [
  { id: "monitoring", label: "System SLAs", icon: "target", view: "monitoring", section: "infra" },
  { id: "resources", label: "Resource Monitoring", icon: "chart", view: "monitoring", section: "infra" },
  { id: "incident-store", label: "Incident store", icon: "bolt", view: "monitoring", section: "infra" },
  { id: "knowledge-store", label: "Knowledge index", icon: "table", view: "monitoring", section: "infra", chapterMin: 2 },
  { id: "workspace-search", label: "Workspace search", icon: "database", view: "monitoring", section: "infra" },
  { id: "cost", label: "Cost", icon: "trend", view: "monitoring", section: "infra" },
  { id: "data-protection", label: "Data Protection", icon: "lock", view: "monitoring", section: "infra" },
  { id: "copilot-sessions", label: "Copilot sessions", icon: "play", view: "monitoring", section: "app" },
  { id: "campaigns-pipeline", label: "Campaigns", icon: "layers", view: "monitoring", section: "app", chapterMin: 1 },
  { id: "approvals-queue", label: "Approvals", icon: "calendar", view: "monitoring", section: "app" },
  { id: "infrastructure", label: "Infra", icon: "server", view: "diagnostics" },
  { id: "app-health", label: "App", icon: "apps", view: "diagnostics" },
  { id: "stale-incidents", label: "Stale Incident Manager", icon: "clock", view: "runbooks" },
  { id: "dlq", label: "Dead Letter Queue", icon: "box", view: "runbooks" },
  { id: "trace-analyzer", label: "Trace Analyzer", icon: "alert", view: "runbooks", chapterMin: 4 },
];

export function getTabsForContext(
  view: OperationsView,
  section: MonitoringSection | null,
  chapter: number,
): OperationsTabDef[] {
  if (view === "ai-governance") return [];
  return OPERATIONS_TABS.filter((tab) => {
    if (tab.chapterMin != null && chapter < tab.chapterMin) return false;
    if (tab.view !== view) return false;
    if (view === "monitoring") return tab.section === section;
    return true;
  });
}

export function resolveNavigationFromView(
  view: OperationsView,
  sectionParam: MonitoringSection | null,
  chapter: number,
): { view: OperationsView; section: MonitoringSection | null; tab: string } {
  if (view === "ai-governance") {
    return { view, section: null, tab: "" };
  }
  const section: MonitoringSection | null =
    view === "monitoring"
      ? sectionParam === "app" || sectionParam === "infra"
        ? sectionParam
        : DEFAULT_MONITORING_SECTION
      : null;
  const tabsInContext = getTabsForContext(view, section, chapter);
  const tab = tabsInContext[0]?.id ?? DEFAULT_TAB_ID;
  return { view, section, tab };
}

export function getTabLabel(tabId: string): string {
  return OPERATIONS_TABS.find((t) => t.id === tabId)?.label ?? tabId;
}

export const OPERATIONS_PAGE_DESCRIPTION =
  "Monitor lab health, retrieval, and AI safety hooks for this Incident Copilot deployment.";