import type { NavView } from "./types";

export type NavIconName =
  | "incidents"
  | "diagnostics"
  | "copilot"
  | "tools"
  | "connectors"
  | "instructions"
  | "knowledge"
  | "stack"
  | "cockpit"
  | "campaigns"
  | "approvals";

export type NavItemConfig = {
  id: NavView;
  label: string;
  icon: NavIconName;
  chapterMin?: number;
  chapterMax?: number;
};

export type NavGroupConfig = {
  id: "workspace" | "aistack" | "operations";
  label: string;
  pageIcon: NavIconName;
  items: NavItemConfig[];
};

/** Sidebar + page tabs — Workspace, AI Stack, Operations (SRE shell pattern). */
export const NAV_GROUPS: NavGroupConfig[] = [
  {
    id: "workspace",
    label: "Workspace",
    pageIcon: "cockpit",
    items: [
      { id: "cockpit", label: "Cockpit", icon: "cockpit" },
      { id: "incidents", label: "Incident", icon: "incidents" },
      { id: "campaigns", label: "Campaigns", icon: "campaigns" },
      { id: "approvals", label: "Approvals", icon: "approvals" },
    ],
  },
  {
    id: "aistack",
    label: "AI Stack",
    pageIcon: "stack",
    items: [
      { id: "copilot", label: "Copilot", icon: "copilot" },
      { id: "instructions", label: "Agent Instruction", icon: "instructions", chapterMin: 1 },
      { id: "utilities", label: "Utilities", icon: "tools" },
      { id: "tools", label: "Connectors", icon: "connectors" },
      { id: "knowledge", label: "Knowledge", icon: "knowledge", chapterMin: 2 },
    ],
  },
  {
    id: "operations",
    label: "Operations",
    pageIcon: "diagnostics",
    items: [{ id: "diagnostics", label: "Operations", icon: "diagnostics" }],
  },
];

export const NAV_PAGE_TITLE: Record<NavView, string> = {
  cockpit: "Cockpit",
  incidents: "Incident",
  copilot: "Copilot",
  instructions: "Agent Instruction",
  utilities: "Utilities",
  tools: "Connectors",
  knowledge: "Knowledge",
  diagnostics: "Operations",
  campaigns: "Campaigns",
  approvals: "Approvals",
};

export function navGroupsForChapter(chapter: number): NavGroupConfig[] {
  return NAV_GROUPS.map((g) => ({
    ...g,
    items: g.items.filter((i) => {
      if (i.chapterMin != null && chapter < i.chapterMin) return false;
      if (i.chapterMax != null && chapter > i.chapterMax) return false;
      return true;
    }),
  })).filter((g) => g.items.length > 0);
}

export function navGroupForView(view: NavView, chapter: number): NavGroupConfig | undefined {
  return navGroupsForChapter(chapter).find((g) => g.items.some((i) => i.id === view));
}