import { useCallback, useEffect, useMemo, useState } from "react";

import { denyApproval, fetchApprovals, grantApproval, type ApprovalRow } from "./campaignApi";

const TABS = [
  { id: "pending", label: "Pending" },
  { id: "approved", label: "Approved" },
  { id: "denied", label: "Denied" },
  { id: "all", label: "All" },
] as const;

type TabId = (typeof TABS)[number]["id"];

function severityClass(sev: string) {
  const s = sev.toUpperCase();
  if (s.includes("1")) return "nx-sev nx-sev--1";
  if (s.includes("2")) return "nx-sev nx-sev--2";
  if (s.includes("3")) return "nx-sev nx-sev--3";
  return "nx-sev nx-sev--4";
}

function statusTone(status: string) {
  if (status === "approved") return "nx-approval-status nx-approval-status--ok";
  if (status === "denied") return "nx-approval-status nx-approval-status--deny";
  if (status === "pending") return "nx-approval-status nx-approval-status--pending";
  return "nx-approval-status";
}

export function ApprovalsPanel({
  onSelectTicket,
  onOpenCampaigns,
  refreshToken = 0,
}: {
  onSelectTicket: (ticketId: string) => void;
  onOpenCampaigns: () => void;
  refreshToken?: number;
}) {
  const [tab, setTab] = useState<TabId>("pending");
  const [rows, setRows] = useState<ApprovalRow[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const load = useCallback(async (activeTab: TabId) => {
    const [pending, approved, denied, all] = await Promise.all([
      fetchApprovals("pending"),
      fetchApprovals("approved"),
      fetchApprovals("denied"),
      fetchApprovals("all"),
    ]);
    setCounts({
      pending: pending.length,
      approved: approved.length,
      denied: denied.length,
      all: all.length,
    });
    const list = await fetchApprovals(activeTab);
    setRows(list);
    setSelectedId((prev) => (prev && list.some((r) => r.id === prev) ? prev : list[0]?.id ?? null));
  }, []);

  useEffect(() => {
    void load(tab).catch((e) => setErr(String(e)));
  }, [load, tab, refreshToken]);

  const selected = useMemo(() => rows.find((r) => r.id === selectedId) ?? null, [rows, selectedId]);

  const decide = async (grant: boolean) => {
    if (!selected || selected.status !== "pending") return;
    setBusy(true);
    setErr("");
    try {
      if (grant) await grantApproval(selected.id, reason);
      else await denyApproval(selected.id, reason);
      setReason("");
      await load(tab);
    } catch (e) {
      setErr(String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="nx-panel-scroll nx-approvals">
      <p className="nx-panel-lede">
        When an incident campaign or Copilot change request needs operator sign-off, it appears here with the source
        ticket and reasoning summary.
      </p>

      <div className="nx-approval-tabs" role="tablist" aria-label="Approval status">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={`nx-approval-tab${tab === t.id ? " is-active" : ""}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
            <span className="nx-approval-tab__count">{counts[t.id] ?? 0}</span>
          </button>
        ))}
      </div>

      {tab === "pending" && rows.length === 0 ? (
        <div className="nx-approval-empty">
          <div className="nx-approval-empty__icon" aria-hidden>
            ✓
          </div>
          <h2>Nothing is waiting for you</h2>
          <p>
            When a plan needs a change to production, the request appears here with the source incident and the
            Copilot reasoning.
          </p>
          <button type="button" className="nx-btn nx-btn--primary" onClick={onOpenCampaigns}>
            Open campaigns
          </button>
        </div>
      ) : (
        <div className="nx-approval-split">
          <ul className="nx-approval-list">
            {rows.map((row) => (
              <li key={row.id}>
                <button
                  type="button"
                  className={`nx-approval-list-item${row.id === selectedId ? " is-active" : ""}`}
                  onClick={() => setSelectedId(row.id)}
                >
                  <span className={severityClass(row.severity)}>{row.severity}</span>
                  <span className="nx-approval-list-item__title">{row.title}</span>
                  <span className="nx-table-mono nx-approval-list-item__ticket">{row.ticket_id}</span>
                  <span className={statusTone(row.status)}>{row.status}</span>
                </button>
              </li>
            ))}
          </ul>

          {selected ? (
            <aside className="nx-approval-detail">
              <header>
                <h2 className="nx-panel-h3">{selected.title}</h2>
                <p className="nx-approval-detail__meta">
                  <span className={severityClass(selected.severity)}>{selected.severity}</span>
                  <span className={statusTone(selected.status)}>{selected.status}</span>
                </p>
              </header>
              <dl className="nx-kv nx-kv--grid">
                <dt>Ticket</dt>
                <dd>
                  <button type="button" className="nx-link-btn" onClick={() => onSelectTicket(selected.ticket_id)}>
                    {selected.ticket_id}
                  </button>
                </dd>
                {selected.campaign_id ? (
                  <>
                    <dt>Campaign</dt>
                    <dd className="nx-table-mono">{selected.campaign_id}</dd>
                  </>
                ) : null}
                {selected.change_id ? (
                  <>
                    <dt>Change</dt>
                    <dd className="nx-table-mono">{selected.change_id}</dd>
                  </>
                ) : null}
                <dt>Requested</dt>
                <dd>{new Date(selected.requested_at).toLocaleString()}</dd>
              </dl>
              <section className="nx-approval-detail__block">
                <h3>Summary</h3>
                <p>{selected.summary}</p>
              </section>
              {selected.reasoning ? (
                <section className="nx-approval-detail__block">
                  <h3>Reasoning</h3>
                  <p>{selected.reasoning}</p>
                </section>
              ) : null}
              {selected.status === "pending" ? (
                <div className="nx-approval-decide">
                  <label className="nx-field">
                    <span>Decision note (optional)</span>
                    <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} />
                  </label>
                  <div className="nx-approval-decide__actions">
                    <button type="button" className="nx-btn nx-btn--primary" disabled={busy} onClick={() => void decide(true)}>
                      Approve
                    </button>
                    <button type="button" className="nx-btn nx-btn--ghost" disabled={busy} onClick={() => void decide(false)}>
                      Deny
                    </button>
                  </div>
                </div>
              ) : (
                <p className="nx-approval-detail__decided">
                  Decided {selected.decided_at ? new Date(selected.decided_at).toLocaleString() : "—"}
                  {selected.decision_reason ? ` · ${selected.decision_reason}` : ""}
                </p>
              )}
            </aside>
          ) : null}
        </div>
      )}
      {err ? <p className="nx-campaign-msg nx-campaign-msg--err">{err}</p> : null}
    </div>
  );
}