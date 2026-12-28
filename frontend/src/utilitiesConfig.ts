/** Registry under AI Stack → Utilities (lab helpers, not external tool connectors). */

export const UTILITIES_PAGE_DESCRIPTION =
  "Operator utilities in the Incident Copilot lab — run side-by-side model comparisons and other helpers without polluting the main Copilot thread.";

export type UtilitiesTabId = "model-compare";

export type UtilitiesTabConfig = {
  id: UtilitiesTabId;
  label: string;
  enabled: boolean;
};

export const UTILITIES_TABS: UtilitiesTabConfig[] = [
  { id: "model-compare", label: "Model compare", enabled: true },
];

export function defaultUtilitiesTab(): UtilitiesTabId {
  return UTILITIES_TABS.find((t) => t.enabled)?.id ?? "model-compare";
}