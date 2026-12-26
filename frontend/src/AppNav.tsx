import { useCallback, useEffect, useMemo, useState } from "react";

import { NexusLogo } from "./NexusLogo";
import { NavIcon } from "./NavIcon";
import { navGroupsForChapter, type NavGroupConfig, type NavItemConfig } from "./navConfig";
import type { NavView } from "./types";

const MINI_KEY = "nexus-foundation-sidebar-mini";
const GROUPS_KEY = "nexus-foundation-nav-groups-open";

type GroupId = NavGroupConfig["id"];

function loadGroupOpen(): Partial<Record<GroupId, boolean>> {
  try {
    const raw = localStorage.getItem(GROUPS_KEY);
    if (raw) return JSON.parse(raw) as Partial<Record<GroupId, boolean>>;
  } catch {
    /* ignore */
  }
  return {};
}

export function AppNav({
  active,
  chapter,
  chapterLabel,
  onNavigate,
  onSettings,
  onHelp,
}: {
  active: NavView;
  chapter: number;
  chapterLabel: string;
  onNavigate: (view: NavView) => void;
  onSettings: () => void;
  onHelp: () => void;
}) {
  const [mini, setMini] = useState(() => {
    try {
      return localStorage.getItem(MINI_KEY) === "1";
    } catch {
      return false;
    }
  });

  const [groupOpen, setGroupOpen] = useState<Partial<Record<GroupId, boolean>>>(loadGroupOpen);

  useEffect(() => {
    try {
      localStorage.setItem(MINI_KEY, mini ? "1" : "0");
    } catch {
      /* ignore */
    }
  }, [mini]);

  useEffect(() => {
    try {
      localStorage.setItem(GROUPS_KEY, JSON.stringify(groupOpen));
    } catch {
      /* ignore */
    }
  }, [groupOpen]);

  const groups = navGroupsForChapter(chapter);

  const groupForActive = useMemo(
    () => groups.find((g) => g.items.some((i) => i.id === active))?.id,
    [groups, active],
  );

  useEffect(() => {
    if (!groupForActive) return;
    setGroupOpen((prev) => (prev[groupForActive] === false ? { ...prev, [groupForActive]: true } : prev));
  }, [groupForActive]);

  const isGroupOpen = useCallback(
    (id: GroupId) => groupOpen[id] !== false,
    [groupOpen],
  );

  const toggleGroup = (id: GroupId) => {
    setGroupOpen((prev) => ({
      ...prev,
      [id]: prev[id] === false,
    }));
  };

  const renderItem = (item: NavItemConfig, onClick: () => void) => {
    const isActive = active === item.id;
    return (
      <button
        key={item.id}
        type="button"
        className={`nx-nav-item${isActive ? " is-active" : ""}`}
        onClick={onClick}
        aria-current={isActive ? "page" : undefined}
        title={mini ? item.label : undefined}
      >
        <NavIcon name={item.icon} active={isActive} />
        {!mini ? <span className="nx-nav-label">{item.label}</span> : null}
      </button>
    );
  };

  return (
    <aside className={`nx-nav${mini ? " nx-nav--mini" : ""}`} aria-label="Application">
      <div className="nx-nav-head">
        <button type="button" className="nx-nav-logo-btn" aria-label="Nexus AI home">
          <NexusLogo markOnly={mini} />
        </button>
        {!mini ? (
          <button
            type="button"
            className="nx-nav-collapse"
            aria-label="Collapse sidebar"
            onClick={() => setMini(true)}
          >
            ‹
          </button>
        ) : null}
      </div>

      <div className="nx-nav-chapter" title={chapterLabel}>
        {mini ? `Ch ${chapter}` : chapterLabel}
      </div>

      <div className="nx-nav-scroll">
        <nav aria-label="Main">
          {groups.map((group, gi) => {
            const open = isGroupOpen(group.id);
            return (
              <div
                key={group.id}
                className={`nx-nav-group${open ? " is-open" : ""}${gi > 0 ? " nx-nav-group--spaced" : ""}`}
              >
                {mini ? (
                  gi > 0 ? <div className="nx-nav-divider" aria-hidden /> : null
                ) : (
                  <button
                    type="button"
                    className="nx-nav-group-head"
                    aria-expanded={open}
                    onClick={() => toggleGroup(group.id)}
                  >
                    <span className="nx-nav-eyebrow">{group.label}</span>
                    <span className="nx-nav-group-chevron" aria-hidden />
                  </button>
                )}
                {mini || open ? (
                  <div className="nx-nav-list">
                    {group.items.map((item) => renderItem(item, () => onNavigate(item.id)))}
                  </div>
                ) : null}
              </div>
            );
          })}
        </nav>
      </div>

      <div className="nx-nav-foot">
        <button type="button" className="nx-nav-item" onClick={onSettings}>
          <NavIcon name="settings" />
          {!mini ? <span className="nx-nav-label">Settings</span> : null}
        </button>
        <button type="button" className="nx-nav-item" onClick={onHelp}>
          <NavIcon name="help" />
          {!mini ? <span className="nx-nav-label">Help</span> : null}
        </button>
      </div>

      {mini ? (
        <button
          type="button"
          className="nx-nav-expand"
          aria-label="Expand sidebar"
          onClick={() => setMini(false)}
        >
          ›
        </button>
      ) : null}
    </aside>
  );
}