import { NAV_PAGE_TITLE } from "./navConfig";
import { INSTRUCTIONS_PAGE_DESCRIPTION, INSTRUCTIONS_TABS, type InstructionsTabId } from "./instructionsConfig";
import { KNOWLEDGE_PAGE_DESCRIPTION, KNOWLEDGE_TABS, type KnowledgeTabId } from "./knowledgeConfig";
import { PagebarInfoHint } from "./PagebarInfoHint";
import { TOOLS_PAGE_DESCRIPTION, TOOLS_TABS, type ToolsTabId } from "./toolsConfig";
import { UTILITIES_PAGE_DESCRIPTION, UTILITIES_TABS, type UtilitiesTabId } from "./utilitiesConfig";
import type { NavView } from "./types";

function SectionPagebar({
  title,
  hintLabel,
  hintText,
  tabs,
  activeTab,
  onTabChange,
  actions,
}: {
  title: string;
  hintLabel: string;
  hintText: string;
  tabs: { id: string; label: string }[];
  activeTab: string;
  onTabChange: (id: string) => void;
  actions?: React.ReactNode;
}) {
  return (
    <div className="nx-pagebar nx-pagebar--tools">
      <div className="nx-pagebar__row">
        <div className="nx-pagebar__title-wrap">
          <h1 className="nx-pagebar__title">{title}</h1>
          <PagebarInfoHint label={hintLabel} text={hintText} />
        </div>
        <nav className="nx-pagebar__sections" role="tablist" aria-label={`${title} sections`}>
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={activeTab === t.id}
              className={`nx-pagebar__section${activeTab === t.id ? " is-active" : ""}`}
              onClick={() => onTabChange(t.id)}
            >
              {t.label}
            </button>
          ))}
        </nav>
        {actions ? <div className="nx-pagebar__actions">{actions}</div> : null}
      </div>
    </div>
  );
}

/** Slim page header — Connectors / Knowledge use inline section tabs (Data Plane pattern). */
export function WorkspacePageTabs({
  chapter,
  active,
  actions,
  utilitiesTab,
  onUtilitiesTabChange,
  toolsTab,
  onToolsTabChange,
  knowledgeTab,
  onKnowledgeTabChange,
  instructionsTab,
  onInstructionsTabChange,
}: {
  chapter: number;
  active: NavView;
  onChange?: (view: NavView) => void;
  actions?: React.ReactNode;
  utilitiesTab?: UtilitiesTabId;
  onUtilitiesTabChange?: (tab: UtilitiesTabId) => void;
  toolsTab?: ToolsTabId;
  onToolsTabChange?: (tab: ToolsTabId) => void;
  knowledgeTab?: KnowledgeTabId;
  onKnowledgeTabChange?: (tab: KnowledgeTabId) => void;
  instructionsTab?: InstructionsTabId;
  onInstructionsTabChange?: (tab: InstructionsTabId) => void;
}) {
  if (active === "instructions" && instructionsTab && onInstructionsTabChange) {
    const tabs =
      chapter >= 2 ? INSTRUCTIONS_TABS : INSTRUCTIONS_TABS.filter((t) => t.id === "editor");
    return (
      <SectionPagebar
        title={NAV_PAGE_TITLE.instructions}
        hintLabel="About Agent Instruction"
        hintText={INSTRUCTIONS_PAGE_DESCRIPTION}
        tabs={tabs}
        activeTab={instructionsTab}
        onTabChange={(id) => onInstructionsTabChange(id as InstructionsTabId)}
        actions={actions}
      />
    );
  }

  if (active === "utilities" && utilitiesTab && onUtilitiesTabChange) {
    return (
      <SectionPagebar
        title={NAV_PAGE_TITLE.utilities}
        hintLabel="About Utilities"
        hintText={UTILITIES_PAGE_DESCRIPTION}
        tabs={UTILITIES_TABS.filter((t) => t.enabled)}
        activeTab={utilitiesTab}
        onTabChange={(id) => onUtilitiesTabChange(id as UtilitiesTabId)}
        actions={actions}
      />
    );
  }

  if (active === "tools" && toolsTab && onToolsTabChange) {
    return (
      <SectionPagebar
        title={NAV_PAGE_TITLE.tools}
        hintLabel="About Connectors"
        hintText={TOOLS_PAGE_DESCRIPTION}
        tabs={TOOLS_TABS.filter((t) => t.enabled)}
        activeTab={toolsTab}
        onTabChange={(id) => onToolsTabChange(id as ToolsTabId)}
        actions={actions}
      />
    );
  }

  if (active === "knowledge" && knowledgeTab && onKnowledgeTabChange) {
    return (
      <SectionPagebar
        title={NAV_PAGE_TITLE.knowledge}
        hintLabel="About Knowledge"
        hintText={KNOWLEDGE_PAGE_DESCRIPTION}
        tabs={KNOWLEDGE_TABS}
        activeTab={knowledgeTab}
        onTabChange={(id) => onKnowledgeTabChange(id as KnowledgeTabId)}
        actions={actions}
      />
    );
  }

  return (
    <div className="nx-pagebar nx-pagebar--minimal">
      <div className="nx-pagebar__row">
        <h1 className="nx-pagebar__title">{NAV_PAGE_TITLE[active]}</h1>
        {actions ? <div className="nx-pagebar__actions">{actions}</div> : null}
      </div>
    </div>
  );
}