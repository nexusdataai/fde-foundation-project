import type { Ticket } from "./types";

function severityClass(sev: string) {
  const s = sev.toUpperCase();
  if (s.includes("1")) return "nx-sev nx-sev--1";
  if (s.includes("2")) return "nx-sev nx-sev--2";
  if (s.includes("3")) return "nx-sev nx-sev--3";
  return "nx-sev nx-sev--4";
}

export function IncidentTable({
  tickets,
  selectedId,
  onSelect,
  onOpenCopilot,
}: {
  tickets: Ticket[];
  selectedId: string;
  onSelect: (id: string) => void;
  onOpenCopilot: (id: string) => void;
}) {
  return (
    <div className="nx-incidents-page">
      <header className="nx-page-head">
        <div>
          <h1 className="nx-page-title">Incidents</h1>
          <p className="nx-page-lede">
            Lab corpus from <code>data/tickets.json</code>. Select a row for chat context; use <strong>Ask Nexus</strong> or
            the assistant panel to investigate—incidents stay in this table, not in the sidebar.
          </p>
        </div>
        <div className="nx-page-actions">
          <button
            type="button"
            className="nx-btn nx-btn--primary"
            onClick={() => onOpenCopilot(selectedId)}
          >
            Ask Nexus · {selectedId}
          </button>
        </div>
      </header>

      <div className="nx-table-wrap">
        <table className="nx-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Severity</th>
              <th>Title</th>
              <th>Category</th>
              <th>Status</th>
              <th>Assignee</th>
              <th>Runbook</th>
              <th aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {tickets.map((t) => (
              <tr
                key={t.id}
                className={t.id === selectedId ? "is-selected" : ""}
                onClick={() => onSelect(t.id)}
                onDoubleClick={() => onOpenCopilot(t.id)}
              >
                <td className="nx-table-mono">{t.id}</td>
                <td>
                  <span className={severityClass(t.severity)}>{t.severity}</span>
                </td>
                <td className="nx-table-title">{t.title}</td>
                <td>{t.category ?? "—"}</td>
                <td>
                  <span className="nx-status-pill">{t.status}</span>
                </td>
                <td>{t.assignee}</td>
                <td className="nx-table-mono nx-table-muted">{t.runbook ?? "—"}</td>
                <td className="nx-table-actions">
                  <button
                    type="button"
                    className="nx-btn nx-btn--ghost nx-btn--sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenCopilot(t.id);
                    }}
                  >
                    Copilot →
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selectedId ? (
        <section className="nx-incident-preview" aria-label="Selected incident summary">
          <h2 className="nx-panel-h3">Summary · {selectedId}</h2>
          <p className="nx-incident-summary">
            {tickets.find((t) => t.id === selectedId)?.summary ?? "—"}
          </p>
        </section>
      ) : null}
    </div>
  );
}