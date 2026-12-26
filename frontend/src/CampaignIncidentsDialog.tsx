import { useEffect, useState } from "react";

import { fetchCampaignDetail, type CampaignDetail } from "./campaignApi";
import type { Ticket } from "./types";

function severityClass(sev: string) {
  const s = sev.toUpperCase();
  if (s.includes("1")) return "nx-sev nx-sev--1";
  if (s.includes("2")) return "nx-sev nx-sev--2";
  if (s.includes("3")) return "nx-sev nx-sev--3";
  return "nx-sev nx-sev--4";
}

function statusClass(status: string) {
  const s = (status || "open").toLowerCase();
  if (s === "open") return "nx-status nx-status--open";
  if (s === "mitigating") return "nx-status nx-status--mitigating";
  if (s === "investigating") return "nx-status nx-status--investigating";
  if (s === "monitoring") return "nx-status nx-status--monitoring";
  return "nx-status";
}

export function CampaignIncidentsDialog({
  campaignId,
  onClose,
  onOpenIncident,
}: {
  campaignId: string | null;
  onClose: () => void;
  onOpenIncident: (ticketId: string) => void;
}) {
  const [detail, setDetail] = useState<CampaignDetail | null>(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);

  const open = Boolean(campaignId);

  useEffect(() => {
    if (!open || !campaignId) {
      setDetail(null);
      setErr("");
      return;
    }
    setLoading(true);
    setErr("");
    void fetchCampaignDetail(campaignId)
      .then((d) => {
        if (d.error) throw new Error(d.error === "not_found" ? "Campaign not found" : d.error);
        setDetail(d);
      })
      .catch((e) => setErr(String(e)))
      .finally(() => setLoading(false));
  }, [campaignId, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const tickets = (detail?.tickets ?? []) as Ticket[];

  return (
    <div className="nx-dialog-backdrop" role="presentation" onClick={onClose}>
      <div
        className="nx-dialog nx-dialog--campaign-incidents"
        role="dialog"
        aria-labelledby="campaign-incidents-title"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="nx-dialog__head">
          <h2 id="campaign-incidents-title">Campaign incidents</h2>
          <p className="nx-dialog__sub">
            {detail ? (
              <>
                <span className="nx-table-mono">{detail.id}</span>
                {" · "}
                {detail.title}
              </>
            ) : (
              <span className="nx-table-mono">{campaignId}</span>
            )}
          </p>
          <button type="button" className="nx-btn nx-btn--ghost nx-dialog__close" onClick={onClose}>
            Close
          </button>
        </header>
        <div className="nx-dialog__body">
          {loading ? <p className="nx-empty-copy">Loading incidents…</p> : null}
          {err ? <p className="nx-campaign-msg nx-campaign-msg--err">{err}</p> : null}
          {!loading && !err && tickets.length === 0 ? (
            <p className="nx-empty-copy">No tickets linked to this campaign.</p>
          ) : null}
          {!loading && tickets.length > 0 ? (
            <div className="nx-table-wrap">
              <table className="nx-table nx-table--compact nx-campaign-incidents-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Severity</th>
                    <th>Title</th>
                    <th>Status</th>
                    <th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {tickets.map((t) => (
                    <tr key={t.id}>
                      <td className="nx-table-mono">{t.id}</td>
                      <td>
                        <span className={severityClass(t.severity)}>{t.severity}</span>
                      </td>
                      <td>{t.title}</td>
                      <td>
                        <span className={statusClass(t.status)}>{t.status}</span>
                      </td>
                      <td className="nx-campaign-incidents-table__actions">
                        <button
                          type="button"
                          className="nx-btn nx-btn--ghost nx-btn--sm"
                          onClick={() => onOpenIncident(t.id)}
                        >
                          Open incident
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
        <footer className="nx-dialog__foot">
          <button type="button" className="nx-btn nx-btn--ghost" onClick={onClose}>
            Done
          </button>
        </footer>
      </div>
    </div>
  );
}