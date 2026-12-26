import { Fragment, useCallback, useEffect, useRef, useState } from "react";

import { IncidentDetailPanel } from "./IncidentDetailPanel";
import type { Ticket } from "./types";

function severityClass(sev: string) {
  const s = sev.toUpperCase();
  if (s.includes("1")) return "nx-sev nx-sev--1";
  if (s.includes("2")) return "nx-sev nx-sev--2";
  if (s.includes("3")) return "nx-sev nx-sev--3";
  return "nx-sev nx-sev--4";
}

function statusClass(status: string) {
  const s = status.toLowerCase();
  if (s === "open") return "nx-status-pill nx-status-pill--open";
  if (s === "investigating") return "nx-status-pill nx-status-pill--investigating";
  if (s === "mitigating") return "nx-status-pill nx-status-pill--mitigating";
  if (s === "monitoring") return "nx-status-pill nx-status-pill--monitoring";
  if (s === "resolved" || s === "closed") return "nx-status-pill nx-status-pill--resolved";
  return "nx-status-pill";
}

export function IncidentTable({
  chapter,
  tickets,
  selectedId,
  expandRequestId,
  onExpandRequestHandled,
  activityRefresh,
  onSelect,
  onOpenCopilot,
  onOpenInTab,
}: {
  chapter: number;
  tickets: Ticket[];
  selectedId: string;
  expandRequestId?: string | null;
  onExpandRequestHandled?: () => void;
  activityRefresh: number;
  onSelect: (id: string) => void;
  onOpenCopilot: (id: string) => void;
  onOpenInTab: (id: string) => void;
}) {
  const showRunbook = chapter >= 2;
  /** Expand + tab + 6 data columns + optional runbook */
  const tableColSpan = 1 + 1 + 6 + (showRunbook ? 1 : 0);

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const rowRefs = useRef<Record<string, HTMLTableRowElement | null>>({});

  useEffect(() => {
    if (!expandRequestId) return;
    const target = expandRequestId;
    if (!tickets.some((t) => t.id === target)) return;
    setExpandedId(target);
    const scroll = () => {
      rowRefs.current[target]?.scrollIntoView({ block: "center", behavior: "smooth" });
      onExpandRequestHandled?.();
    };
    requestAnimationFrame(() => requestAnimationFrame(scroll));
  }, [expandRequestId, tickets, onExpandRequestHandled]);

  const handleRowActivate = useCallback(
    (id: string) => {
      onSelect(id);
      setExpandedId((prev) => (prev === id ? null : id));
    },
    [onSelect],
  );

  return (
    <div className="nx-incidents-page">
      <div className="nx-table-wrap nx-table-wrap--sticky">
        <table className="nx-table nx-table--incidents">
          <thead>
            <tr>
              <th className="nx-table-col-expand" aria-label="Expand" />
              <th className="nx-table-col-tab" aria-label="Open tab" />
              <th>ID</th>
              <th>Severity</th>
              <th>Title</th>
              <th>Category</th>
              <th>Status</th>
              <th>Assignee</th>
              {showRunbook ? <th>Runbook</th> : null}
            </tr>
          </thead>
          <tbody>
            {tickets.map((t) => {
              const isSelected = t.id === selectedId;
              const isExpanded = t.id === expandedId;
              return (
                <Fragment key={t.id}>
                  <tr
                    ref={(el) => {
                      rowRefs.current[t.id] = el;
                    }}
                    className={`nx-table-row${isSelected ? " is-selected" : ""}${isExpanded ? " is-expanded" : ""}`}
                    onClick={() => handleRowActivate(t.id)}
                    onDoubleClick={() => onOpenCopilot(t.id)}
                  >
                    <td className="nx-table-col-expand">
                      <button
                        type="button"
                        className={`nx-row-chevron${isExpanded ? " is-open" : ""}`}
                        aria-expanded={isExpanded}
                        aria-label={isExpanded ? `Collapse ${t.id}` : `Expand ${t.id}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelect(t.id);
                          setExpandedId(isExpanded ? null : t.id);
                        }}
                      >
                        <span aria-hidden>›</span>
                      </button>
                    </td>
                    <td className="nx-table-col-tab">
                      <button
                        type="button"
                        className="nx-row-open-tab"
                        aria-label={`Open ${t.id} in tab`}
                        title="Open in tab"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelect(t.id);
                          onOpenInTab(t.id);
                        }}
                      >
                        <span aria-hidden>⎘</span>
                      </button>
                    </td>
                    <td className="nx-table-mono nx-table-id">{t.id}</td>
                    <td>
                      <span className={severityClass(t.severity)}>{t.severity}</span>
                    </td>
                    <td className="nx-table-title">{t.title}</td>
                    <td>
                      <span className="nx-tag">{t.category ?? "—"}</span>
                    </td>
                    <td>
                      <span className={statusClass(t.status)}>{t.status}</span>
                    </td>
                    <td className="nx-table-muted">{t.assignee}</td>
                    {showRunbook ? (
                      <td className="nx-table-mono nx-table-muted nx-table-runbook">{t.runbook ?? "—"}</td>
                    ) : null}
                  </tr>
                  {isExpanded ? (
                    <tr className="nx-table-detail-row">
                      <td className="nx-table-col-expand nx-table-detail-row__gutter" aria-hidden />
                      <td className="nx-table-detail-row__content" colSpan={tableColSpan - 1}>
                        <IncidentDetailPanel
                          ticket={t}
                          showRunbook={showRunbook}
                          activityRefresh={activityRefresh}
                          onOpenCopilot={onOpenCopilot}
                        />
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}