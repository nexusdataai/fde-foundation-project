import type { NavView } from "./types";

type NavItem = { id: NavView; label: string; icon: string; chapterMin?: number };

const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "AI Ops",
    items: [
      { id: "incidents", label: "Incidents", icon: "▦" },
      { id: "diagnostics", label: "Diagnostics", icon: "◎" },
    ],
  },
  {
    label: "Reasoning",
    items: [{ id: "copilot", label: "Copilot", icon: "◆" }],
  },
  {
    label: "Workspace",
    items: [{ id: "knowledge", label: "Knowledge", icon: "◇", chapterMin: 2 }],
  },
];

export function AppNav({
  active,
  chapter,
  onNavigate,
  onSettings,
}: {
  active: NavView;
  chapter: number;
  onNavigate: (view: NavView) => void;
  onSettings: () => void;
}) {
  const groups = NAV_GROUPS.map((g) => ({
    ...g,
    items: g.items.filter((i) => (i.chapterMin == null ? true : chapter >= i.chapterMin)),
  })).filter((g) => g.items.length > 0);

  return (
    <aside className="nx-nav" aria-label="Application">
      <div className="nx-nav-brand">
        <span className="nx-logo-mark" aria-hidden />
        <span className="nx-nav-brand-text">Nexus AI</span>
      </div>

      <div className="nx-nav-scroll">
      {groups.map((group) => (
        <div className="nx-nav-group" key={group.label}>
          <p className="nx-nav-group-label">{group.label}</p>
          <ul className="nx-nav-list">
            {group.items.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className={`nx-nav-item${active === item.id ? " is-active" : ""}`}
                  onClick={() => onNavigate(item.id)}
                >
                  <span className="nx-nav-icon" aria-hidden>
                    {item.icon}
                  </span>
                  <span className="nx-nav-label">{item.label}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
      </div>

      <div className="nx-nav-foot">
        <button type="button" className="nx-nav-item" onClick={onSettings}>
          <span className="nx-nav-icon" aria-hidden>
            ⚙
          </span>
          <span className="nx-nav-label">Settings</span>
        </button>
      </div>
    </aside>
  );
}