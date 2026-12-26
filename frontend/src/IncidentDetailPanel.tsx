import { TicketActivityFeed } from "./TicketActivityFeed";
import type { Ticket } from "./types";

export function IncidentDetailPanel({
  ticket,
  showRunbook,
  activityRefresh,
  onOpenCopilot,
  variant = "inline",
}: {
  ticket: Ticket;
  showRunbook: boolean;
  activityRefresh: number;
  onOpenCopilot: (id: string) => void;
  variant?: "inline" | "page";
}) {
  const meta: { label: string; value: string; mono?: boolean }[] = [
    { label: "Incident ID", value: ticket.id, mono: true },
    { label: "Severity", value: ticket.severity },
    { label: "Status", value: ticket.status },
    { label: "Category", value: ticket.category ?? "—" },
    { label: "Assignee", value: ticket.assignee },
    ...(showRunbook ? [{ label: "Runbook", value: ticket.runbook ?? "—", mono: true }] : []),
    { label: "Kind", value: ticket.kind ?? "incident" },
    ...(ticket.impact_scope
      ? [{ label: "Impact scope", value: ticket.impact_scope.replace(/-/g, " "), mono: false as const }]
      : []),
    ...(ticket.campaign_id ? [{ label: "Campaign", value: ticket.campaign_id, mono: true as const }] : []),
  ];

  return (
    <div className={`nx-incident-detail${variant === "page" ? " nx-incident-detail--page" : ""}`}>
      <div className="nx-incident-detail__head">
        <div>
          <p className="nx-incident-detail__eyebrow">Ticket context</p>
          <h3 className="nx-incident-detail__title">{ticket.title}</h3>
        </div>
        <div className="nx-incident-detail__actions">
          <button type="button" className="nx-btn nx-btn--ghost nx-btn--sm" onClick={() => onOpenCopilot(ticket.id)}>
            Open assistant
          </button>
        </div>
      </div>
      <dl className="nx-kv nx-kv--grid">
        {meta.map(({ label, value, mono }) => (
          <div key={label} className="nx-kv-row">
            <dt>{label}</dt>
            <dd className={mono ? "nx-kv-mono" : undefined}>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="nx-incident-detail__summary">
        <p className="nx-incident-detail__summary-label">Summary</p>
        <p className="nx-incident-detail__summary-body">{ticket.summary}</p>
      </div>
      <TicketActivityFeed ticketId={ticket.id} refreshToken={activityRefresh} />
    </div>
  );
}