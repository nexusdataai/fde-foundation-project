import { useMemo } from "react";

import { CockpitOperatingLoop, type CockpitLoopStage } from "./CockpitOperatingLoop";
import type { Health, NavView, Ticket } from "./types";

function sevBucket(sev: string): 1 | 2 | 3 | 4 {
  const s = sev.toUpperCase();
  if (s.includes("1")) return 1;
  if (s.includes("2")) return 2;
  if (s.includes("3")) return 3;
  return 4;
}

function severityClass(sev: string) {
  const b = sevBucket(sev);
  if (b === 1) return "nx-sev nx-sev--1";
  if (b === 2) return "nx-sev nx-sev--2";
  if (b === 3) return "nx-sev nx-sev--3";
  return "nx-sev nx-sev--4";
}

const SEV_META: { n: 1 | 2 | 3 | 4; label: string; hint: string }[] = [
  { n: 1, label: "SEV 1", hint: "Critical" },
  { n: 2, label: "SEV 2", hint: "High" },
  { n: 3, label: "SEV 3", hint: "Moderate" },
  { n: 4, label: "SEV 4", hint: "Low" },
];

export function CockpitPanel({
  chapter,
  health,
  tickets,
  messageCount,
  showKnowledge,
  onNavigate,
  onSelectIncident,
}: {
  chapter: number;
  health: Health | null;
  tickets: Ticket[];
  selectedId: string;
  messageCount: number;
  showKnowledge: boolean;
  onNavigate: (view: NavView) => void;
  onSelectIncident: (id: string) => void;
}) {
  const stats = useMemo(() => {
    const open = tickets.filter((t) => t.status.toLowerCase() === "open");
    const openBySev = { 1: 0, 2: 0, 3: 0, 4: 0 };
    for (const t of open) {
      openBySev[sevBucket(t.severity)] += 1;
    }
    const resolved = tickets.filter((t) => {
      const s = t.status.toLowerCase();
      return s === "resolved" || s === "closed";
    }).length;
    return { open: open.length, total: tickets.length, openBySev, resolved };
  }, [tickets]);

  const recent = useMemo(() => {
    const rank = (t: Ticket) => sevBucket(t.severity);
    return [...tickets].sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id)).slice(0, 6);
  }, [tickets]);

  const runbooks = health?.runbooks ?? 0;
  const maxOpenSev = Math.max(1, ...SEV_META.map((s) => stats.openBySev[s.n]));

  const loopStages: CockpitLoopStage[] = [
    {
      id: "detect",
      name: "Detect",
      role: "Incidents opened",
      value: String(stats.open),
      caption: "open now",
      attention: stats.open > 0,
      onClick: () => onNavigate("incidents"),
    },
    {
      id: "reason",
      name: "Reason",
      role: "Copilot answers operators",
      value: String(messageCount),
      caption: "messages in thread",
      onClick: () => onNavigate("copilot"),
    },
    {
      id: "knowledge",
      name: "Retrieve",
      role: chapter >= 2 ? "Runbooks indexed for RAG" : "Chapter 1 prompt policy",
      value: chapter >= 2 ? String(runbooks) : "—",
      caption: chapter >= 2 ? "indexed chunks" : "no RAG yet",
      onClick: showKnowledge ? () => onNavigate("knowledge") : undefined,
    },
    {
      id: "operate",
      name: "Operate",
      role: "Health and eval hooks",
      value: health?.orchestration?.split("-")[0] ?? "—",
      caption: "orchestration",
      onClick: () => onNavigate("diagnostics"),
    },
    {
      id: "learn",
      name: "Learn",
      role: "Outcomes inform the next plan",
      value: String(stats.resolved),
      caption: "resolved in corpus",
    },
  ];

  const summary =
    stats.open === 0
      ? "Nothing is open right now."
      : `${stats.open} incident${stats.open === 1 ? "" : "s"} open in the lab corpus.`;

  return (
    <div className="nx-cockpit nx-cockpit--sre">
      <header className="nx-cockpit-intro">
        <p className="nx-cockpit-intro__lede">
          Live pulse across incidents, reasoning, and retrieval. {summary}
        </p>
      </header>

      <CockpitOperatingLoop stages={loopStages} />

      <div className="nx-cockpit-split">
        <section className="nx-cockpit-panel">
          <div className="nx-cockpit-panel__head">
            <h2 className="nx-cockpit-panel__title">Recent incidents</h2>
            <button type="button" className="nx-cockpit-link" onClick={() => onNavigate("incidents")}>
              All incidents →
            </button>
          </div>
          {recent.length === 0 ? (
            <p className="muted nx-cockpit-panel__empty">No incidents loaded.</p>
          ) : (
            <ul className="nx-cockpit-recent-list">
              {recent.map((t) => (
                <li key={t.id}>
                  <button
                    type="button"
                    className="nx-cockpit-recent-item"
                    onClick={() => {
                      onSelectIncident(t.id);
                      onNavigate("incidents");
                    }}
                  >
                    <span className={severityClass(t.severity)}>{t.severity}</span>
                    <span className="nx-cockpit-recent-item__title">{t.title}</span>
                    <span className="nx-cockpit-recent-item__id">{t.id}</span>
                    <span className="nx-status-pill nx-status-pill--open">{t.status}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="nx-cockpit-panel">
          <h2 className="nx-cockpit-panel__title">Open by severity</h2>
          {stats.open === 0 ? (
            <p className="muted">No open incidents.</p>
          ) : (
            <ul className="nx-cockpit-sev-meters">
              {SEV_META.map((s) => {
                const n = stats.openBySev[s.n];
                const pct = Math.round((n / maxOpenSev) * 100);
                return (
                  <li key={s.n} className="nx-cockpit-sev-meter">
                    <div className="nx-cockpit-sev-meter__head">
                      <span>
                        {s.label} <span className="muted">· {s.hint}</span>
                      </span>
                      <span className="nx-cockpit-sev-meter__count">{n}</span>
                    </div>
                    <SevMeter value={pct} tone={s.n} />
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

function SevMeter({ value, tone }: { value: number; tone: 1 | 2 | 3 | 4 }) {
  return (
    <div className="nx-cockpit-sev-meter__track">
      <span className={`nx-cockpit-sev-meter__fill nx-cockpit-sev-meter__fill--${tone}`} style={{ width: `${value}%` }} />
    </div>
  );
}