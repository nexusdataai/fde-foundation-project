import { useCallback, useEffect, useMemo, useState } from "react";

import {
  DEFAULT_MONITORING_SECTION,
  DEFAULT_TAB_ID,
  MONITORING_SECTIONS,
  OPERATIONS_PAGE_DESCRIPTION,
  OPERATIONS_VIEWS,
  getTabLabel,
  getTabsForContext,
  resolveNavigationFromView,
  type MonitoringSection,
  type OperationsView,
} from "./operationsConfig";
import type { Health } from "./types";
import { OpsIcon } from "./operations/OpsIcon";
import { OpsComingSoon } from "./operations/OperationsParts";
import { OperationsMonitoringSection } from "./operations/OperationsMonitoringSection";
import {
  AppDiagnosticsSection,
  ApprovalsQueueSection,
  CampaignsPipelineSection,
  CopilotSessionsSection,
  CostSection,
  DataProtectionSection,
  IncidentStoreSection,
  InfraDiagnosticsSection,
  KnowledgeStoreSection,
  ResourcesSection,
  RunbooksToolSection,
  WorkspaceSearchSection,
} from "./operations/OperationsTabPanels";

const STORAGE_KEY = "nexus-foundation-operations-nav";

type StoredNav = { view: OperationsView; section: MonitoringSection | null; tab: string };

function loadNav(chapter: number): StoredNav {
  const fallback = resolveNavigationFromView("monitoring", DEFAULT_MONITORING_SECTION, chapter);
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as StoredNav;
    if (!OPERATIONS_VIEWS.some((v) => v.id === parsed.view)) return fallback;
    const tabs = getTabsForContext(parsed.view, parsed.section, chapter);
    if (parsed.view !== "ai-governance" && !tabs.some((t) => t.id === parsed.tab)) {
      return resolveNavigationFromView(parsed.view, parsed.section, chapter);
    }
    return parsed;
  } catch {
    return fallback;
  }
}

export function OperationsPanel({
  apiBase,
  chapter,
  ticketId,
  health,
  traces,
  evalReport,
  showObservability,
  onRunEvals,
}: {
  apiBase: string;
  chapter: number;
  ticketId: string;
  health: Health | null;
  traces: unknown[];
  evalReport: unknown;
  showObservability: boolean;
  onRunEvals: () => void;
}) {
  const initial = useMemo(() => loadNav(chapter), [chapter]);
  const [activeView, setActiveView] = useState<OperationsView>(initial.view);
  const [activeSection, setActiveSection] = useState<MonitoringSection | null>(initial.section);
  const [activeTab, setActiveTab] = useState(initial.tab);

  const sectionTabs = useMemo(
    () => getTabsForContext(activeView, activeSection, chapter),
    [activeView, activeSection, chapter],
  );

  const persist = useCallback((view: OperationsView, section: MonitoringSection | null, tab: string) => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ view, section, tab }));
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    persist(activeView, activeSection, activeTab);
  }, [activeView, activeSection, activeTab, persist]);

  const handleViewChange = (view: OperationsView) => {
    const next = resolveNavigationFromView(view, view === "monitoring" ? DEFAULT_MONITORING_SECTION : null, chapter);
    setActiveView(next.view);
    setActiveSection(next.section);
    setActiveTab(next.tab);
  };

  const handleSectionChange = (section: MonitoringSection) => {
    const tabs = getTabsForContext("monitoring", section, chapter);
    const tab = tabs[0]?.id ?? DEFAULT_TAB_ID;
    setActiveSection(section);
    setActiveTab(tab);
  };

  const showSections = activeView === "monitoring" && !!activeSection;
  const hasRail = showSections || sectionTabs.length > 0;

  const renderContent = () => {
    switch (activeTab) {
      case "monitoring":
        return <OperationsMonitoringSection apiBase={apiBase} />;
      case "resources":
        return <ResourcesSection apiBase={apiBase} />;
      case "incident-store":
        return <IncidentStoreSection apiBase={apiBase} />;
      case "knowledge-store":
        return <KnowledgeStoreSection apiBase={apiBase} />;
      case "workspace-search":
        return <WorkspaceSearchSection apiBase={apiBase} />;
      case "cost":
        return <CostSection />;
      case "data-protection":
        return <DataProtectionSection chapter={chapter} health={health} />;
      case "copilot-sessions":
        return <CopilotSessionsSection apiBase={apiBase} ticketId={ticketId} />;
      case "campaigns-pipeline":
        return <CampaignsPipelineSection apiBase={apiBase} />;
      case "approvals-queue":
        return <ApprovalsQueueSection apiBase={apiBase} />;
      case "infrastructure":
        return <InfraDiagnosticsSection health={health} />;
      case "app-health":
        return (
          <AppDiagnosticsSection
            health={health}
            traces={traces}
            evalReport={evalReport}
            showObservability={showObservability}
            onRunEvals={onRunEvals}
          />
        );
      case "stale-incidents":
      case "dlq":
      case "trace-analyzer":
        return <RunbooksToolSection tab={activeTab} apiBase={apiBase} />;
      default:
        if (activeView === "ai-governance") {
          return <OpsComingSoon title="AI Governance" />;
        }
        return <OpsComingSoon title={getTabLabel(activeTab)} />;
    }
  };

  return (
    <div className="nx-operations">
      <p className="nx-ops-page-lede">{OPERATIONS_PAGE_DESCRIPTION}</p>

      <nav className="nx-ops-views" aria-label="Operation views">
        {OPERATIONS_VIEWS.map((view) => {
          const active = activeView === view.id;
          return (
            <button
              key={view.id}
              type="button"
              aria-current={active ? "page" : undefined}
              className={`nx-ops-view-tab${active ? " is-active" : ""}`}
              onClick={() => handleViewChange(view.id)}
            >
              <OpsIcon name={view.icon} />
              {view.label}
            </button>
          );
        })}
      </nav>

      <div className={`nx-ops-layout${hasRail ? " has-rail" : ""}`}>
        {hasRail ? (
          <aside className="nx-ops-rail">
            {showSections ? (
              <div className="nx-ops-section-toggle" role="group" aria-label="Section">
                {MONITORING_SECTIONS.map((section) => {
                  const active = activeSection === section.id;
                  return (
                    <button
                      key={section.id}
                      type="button"
                      aria-pressed={active}
                      className={`nx-ops-section-toggle__btn${active ? " is-active" : ""}`}
                      onClick={() => handleSectionChange(section.id)}
                    >
                      <OpsIcon name={section.icon} />
                      {section.label}
                    </button>
                  );
                })}
              </div>
            ) : null}

            {sectionTabs.length > 0 ? (
              <nav
                className="nx-ops-rail-nav"
                aria-label={`${OPERATIONS_VIEWS.find((v) => v.id === activeView)?.label ?? "Operations"} pages`}
              >
                {sectionTabs.map((tab) => {
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      aria-current={active ? "page" : undefined}
                      className={`nx-ops-rail-item${active ? " is-active" : ""}`}
                      onClick={() => setActiveTab(tab.id)}
                    >
                      <OpsIcon name={tab.icon} />
                      {tab.label}
                    </button>
                  );
                })}
              </nav>
            ) : null}
          </aside>
        ) : null}

        <div className="nx-ops-main">{renderContent()}</div>
      </div>
    </div>
  );
}