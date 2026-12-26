import { NAV_PAGE_TITLE } from "./navConfig";
import { PagebarInfoHint } from "./PagebarInfoHint";
import { TOOLS_PAGE_DESCRIPTION, TOOLS_TABS, type ToolsTabId } from "./toolsConfig";
import type { NavView } from "./types";

/** Slim page header — Tools uses inline section tabs (Data Plane pattern). */
export function WorkspacePageTabs({
  active,
  actions,
  toolsTab,
  onToolsTabChange,
}: {
  chapter: number;
  active: NavView;
  onChange?: (view: NavView) => void;
  actions?: React.ReactNode;
  toolsTab?: ToolsTabId;
  onToolsTabChange?: (tab: ToolsTabId) => void;
}) {
  if (active === "tools" && toolsTab && onToolsTabChange) {
    const toolModules = TOOLS_TABS.filter((t) => t.enabled);
    return (
      <div className="nx-pagebar nx-pagebar--tools">
        <div className="nx-pagebar__row">
          <div className="nx-pagebar__title-wrap">
            <h1 className="nx-pagebar__title">{NAV_PAGE_TITLE.tools}</h1>
            <PagebarInfoHint label="About Tools" text={TOOLS_PAGE_DESCRIPTION} />
          </div>
          <nav className="nx-pagebar__sections" role="tablist" aria-label="Tool modules">
            {toolModules.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={toolsTab === t.id}
                className={`nx-pagebar__section${toolsTab === t.id ? " is-active" : ""}`}
                onClick={() => onToolsTabChange(t.id)}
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

  return (
    <div className="nx-pagebar nx-pagebar--minimal">
      <div className="nx-pagebar__row">
        <h1 className="nx-pagebar__title">{NAV_PAGE_TITLE[active]}</h1>
        {actions ? <div className="nx-pagebar__actions">{actions}</div> : null}
      </div>
    </div>
  );
}