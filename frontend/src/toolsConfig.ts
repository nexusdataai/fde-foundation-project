/** Registry of operator tools under AI Stack → Tools (one tab = one tool). */

export const TOOLS_PAGE_DESCRIPTION =
  "Operator utilities in the Incident Copilot lab — run side-by-side model comparisons, exercises, and future helpers without polluting the main Copilot thread.";

export type ToolsTabId = "model-compare";

export type ToolsTabConfig = {
  id: ToolsTabId;
  label: string;
  enabled: boolean;
};

export const TOOLS_TABS: ToolsTabConfig[] = [
  { id: "model-compare", label: "Model compare", enabled: true },
];

export function defaultToolsTab(): ToolsTabId {
  return TOOLS_TABS.find((t) => t.enabled)?.id ?? "model-compare";
}

export function toolsTabLabel(id: ToolsTabId): string {
  return TOOLS_TABS.find((t) => t.id === id)?.label ?? id;
}