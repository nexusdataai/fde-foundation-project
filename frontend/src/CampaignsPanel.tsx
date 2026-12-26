import { useCallback, useEffect, useMemo, useState } from "react";

import {
  createCampaign,
  fetchCampaignTemplates,
  fetchCampaigns,
  fetchImpactScopes,
  type CampaignSummary,
  type CampaignTemplate,
  type ImpactScope,
} from "./campaignApi";
import { CampaignIncidentsDialog } from "./CampaignIncidentsDialog";

function severityClass(sev: string) {
  const s = sev.toUpperCase();
  if (s.includes("1")) return "nx-sev nx-sev--1";
  if (s.includes("2")) return "nx-sev nx-sev--2";
  if (s.includes("3")) return "nx-sev nx-sev--3";
  return "nx-sev nx-sev--4";
}

function prettyCategory(c: string) {
  return c.replace(/[-_]+/g, " ").replace(/^\w/, (x) => x.toUpperCase());
}

export function CampaignsPanel({
  onTicketsChanged,
  onOpenIncidents,
  onOpenApprovals,
  onOpenIncident,
}: {
  onTicketsChanged: () => void;
  onOpenIncidents: () => void;
  onOpenApprovals: () => void;
  onOpenIncident: (ticketId: string) => void;
}) {
  const [templates, setTemplates] = useState<CampaignTemplate[]>([]);
  const [scopes, setScopes] = useState<ImpactScope[]>([]);
  const [campaigns, setCampaigns] = useState<CampaignSummary[]>([]);
  const [search, setSearch] = useState("");
  const [templateId, setTemplateId] = useState("api_gateway_5xx");
  const [title, setTitle] = useState("API gateway 5xx incident campaign");
  const [severity, setSeverity] = useState("");
  const [scopeIds, setScopeIds] = useState<string[]>([]);
  const [preview, setPreview] = useState<Record<string, string>[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [incidentsDialogId, setIncidentsDialogId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const [t, s, list] = await Promise.all([fetchCampaignTemplates(), fetchImpactScopes(), fetchCampaigns()]);
    setTemplates(t);
    setScopes(s);
    setCampaigns(list);
    if (!scopeIds.length && s.length) {
      setScopeIds(s.slice(0, 3).map((x) => x.scope_id));
    }
  }, [scopeIds.length]);

  useEffect(() => {
    void refresh().catch((e) => setErr(String(e)));
  }, [refresh]);

  const selected = useMemo(
    () => templates.find((t) => t.id === templateId) ?? templates[0],
    [templates, templateId],
  );

  const selectedScopes = scopeIds.length ? scopeIds : scopes.map((c) => c.scope_id).slice(0, 3);

  const byCategory = useMemo(() => {
    const term = search.trim().toLowerCase();
    const groups: Record<string, CampaignTemplate[]> = {};
    for (const t of templates) {
      if (term && !`${t.label} ${t.category} ${t.symptoms}`.toLowerCase().includes(term)) continue;
      (groups[t.category] ??= []).push(t);
    }
    return groups;
  }, [templates, search]);

  const onPickTemplate = (id: string) => {
    const t = templates.find((x) => x.id === id);
    setTemplateId(id);
    setPreview(null);
    if (t) setTitle(`${t.short_label} incident campaign`);
    setSeverity("");
  };

  const toggleScope = (id: string) => {
    setPreview(null);
    setScopeIds((prev) => {
      const base = prev.length ? prev : scopes.map((c) => c.scope_id);
      return base.includes(id) ? base.filter((c) => c !== id) : [...base, id];
    });
  };

  const runDryRun = async () => {
    if (!selected) return;
    setBusy(true);
    setErr("");
    setMsg("");
    try {
      const res = await createCampaign({
        template: selected.id,
        title,
        severity: severity || null,
        scope_ids: selectedScopes,
        dry_run: true,
      });
      const rows = (res.would_create as Record<string, string>[]) ?? [];
      setPreview(rows);
      setMsg(`Preview: ${res.count ?? rows.length} incidents would be opened in the ticket queue.`);
    } catch (e) {
      setErr(String(e));
    } finally {
      setBusy(false);
    }
  };

  const generate = async () => {
    if (!selected || selectedScopes.length === 0) return;
    setBusy(true);
    setErr("");
    setMsg("");
    try {
      const res = await createCampaign({
        template: selected.id,
        title,
        severity: severity || null,
        scope_ids: selectedScopes,
        dry_run: false,
        create_approvals: true,
      });
      setPreview(null);
      await refresh();
      onTicketsChanged();
      const ids = (res.ticket_ids as string[]) ?? [];
      const aps = (res.approval_ids as string[]) ?? [];
      setMsg(
        `Campaign ${res.id} opened ${ids.length} ticket${ids.length === 1 ? "" : "s"}` +
          (aps.length ? ` and ${aps.length} approval${aps.length === 1 ? "" : "s"} for mitigation.` : "."),
      );
    } catch (e) {
      setErr(String(e));
    } finally {
      setBusy(false);
    }
  };

  const effectiveSev = severity || selected?.default_severity || "SEV-3";

  return (
    <div className="nx-panel-scroll nx-campaigns">
      <section className="nx-campaign-card">
        <div className="nx-campaign-gen">
          <aside className="nx-campaign-templates">
            <input
              className="nx-campaign-search"
              type="search"
              placeholder="Search incident types"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <div className="nx-campaign-template-list">
              {Object.entries(byCategory).map(([cat, items]) => (
                <div key={cat} className="nx-campaign-template-group">
                  <p className="nx-campaign-template-cat">{prettyCategory(cat)}</p>
                  {items.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      className={`nx-campaign-template-item${t.id === selected?.id ? " is-active" : ""}`}
                      onClick={() => onPickTemplate(t.id)}
                    >
                      <span className="nx-campaign-template-item__label">{t.label}</span>
                      <span className={severityClass(t.default_severity)}>{t.default_severity}</span>
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </aside>

          <div className="nx-campaign-form">
            {selected ? (
              <>
                <div className="nx-campaign-form__title-row">
                  <h3 className="nx-campaign-form__title">{selected.label}</h3>
                  <span className={severityClass(effectiveSev)}>{effectiveSev}</span>
                  <span className="nx-campaign-form__cat">{prettyCategory(selected.category)}</span>
                </div>
                <details className="nx-campaign-context">
                  <summary>Incident pattern details</summary>
                  <dl className="nx-campaign-facts">
                    <div>
                      <dt>What operators see</dt>
                      <dd>{selected.symptoms}</dd>
                    </div>
                    <div>
                      <dt>Likely causes</dt>
                      <dd>{selected.root_cause}</dd>
                    </div>
                    <div>
                      <dt>Signals in the ticket</dt>
                      <dd>{selected.signal}</dd>
                    </div>
                  </dl>
                  {(selected.resolution_steps?.length ?? 0) > 0 ? (
                    <ol className="nx-campaign-resolve-steps">
                      {selected.resolution_steps!.map((step, i) => (
                        <li key={i}>{step}</li>
                      ))}
                    </ol>
                  ) : null}
                </details>
              </>
            ) : null}

            <div className="nx-campaign-fields">
              <label className="nx-field">
                <span>Campaign title</span>
                <input value={title} onChange={(e) => setTitle(e.target.value)} />
              </label>
              <label className="nx-field">
                <span>Severity</span>
                <select value={severity} onChange={(e) => setSeverity(e.target.value)}>
                  <option value="">
                    Template default ({selected?.default_severity ?? "SEV-3"})
                  </option>
                  <option value="SEV-1">SEV-1</option>
                  <option value="SEV-2">SEV-2</option>
                  <option value="SEV-3">SEV-3</option>
                  <option value="SEV-4">SEV-4</option>
                </select>
              </label>
            </div>

            <div className="nx-campaign-scopes">
              <p className="nx-campaign-scopes__label">
                Impact scope · <strong>{selectedScopes.length}</strong> selected
              </p>
              <div className="nx-campaign-cluster-chips">
                {scopes.map((c) => {
                  const on = selectedScopes.includes(c.scope_id);
                  return (
                    <label
                      key={c.scope_id}
                      className={`nx-chip-toggle${on ? " is-on" : ""}`}
                      title={c.description}
                    >
                      <input type="checkbox" checked={on} onChange={() => toggleScope(c.scope_id)} />
                      {c.label}
                    </label>
                  );
                })}
              </div>
            </div>

            {preview && preview.length > 0 ? (
              <ul className="nx-campaign-preview">
                {preview.map((row) => (
                  <li key={row.scope_id ?? row.cluster_id}>
                    <span className="nx-table-mono">{row.scope_id ?? row.cluster_id}</span> → {row.title}{" "}
                    <span className={severityClass(String(row.severity))}>{row.severity}</span>
                  </li>
                ))}
              </ul>
            ) : null}

            <div className="nx-campaign-actions">
              <button
                type="button"
                className="nx-btn nx-btn--primary"
                disabled={busy || !selectedScopes.length}
                onClick={() => void generate()}
              >
                {busy ? "…" : "Generate incidents"}
              </button>
              <button type="button" className="nx-btn nx-btn--ghost" disabled={busy} onClick={() => void runDryRun()}>
                Dry-run preview
              </button>
              <span className="nx-campaign-actions__hint">
                Adds {selectedScopes.length} ticket{selectedScopes.length === 1 ? "" : "s"} to the lab incident list.
              </span>
            </div>
            {msg ? <p className="nx-campaign-msg">{msg}</p> : null}
            {err ? <p className="nx-campaign-msg nx-campaign-msg--err">{err}</p> : null}
          </div>
        </div>
      </section>

      <section className="nx-campaign-recent">
        <div className="nx-campaign-recent__head">
          <h2 className="nx-panel-h3">Recent campaigns</h2>
          <div className="nx-campaign-recent__links">
            <button type="button" className="nx-btn nx-btn--ghost nx-btn--sm" onClick={onOpenIncidents}>
              Open incidents
            </button>
            <button type="button" className="nx-btn nx-btn--ghost nx-btn--sm" onClick={onOpenApprovals}>
              Open approvals
            </button>
          </div>
        </div>
        {campaigns.length === 0 ? (
          <p className="nx-empty-copy">No campaigns yet — generate incidents to grow the ticket queue for Copilot practice.</p>
        ) : (
          <table className="nx-table nx-table--compact">
            <thead>
              <tr>
                <th>ID</th>
                <th>Title</th>
                <th>Severity</th>
                <th>Tickets</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {campaigns.map((c) => {
                const count = c.ticket_ids?.length ?? 0;
                return (
                  <tr
                    key={c.id}
                    className="nx-table-row nx-table-row--clickable"
                    onClick={() => count > 0 && setIncidentsDialogId(c.id)}
                  >
                    <td className="nx-table-mono">{c.id}</td>
                    <td>{c.title}</td>
                    <td>
                      <span className={severityClass(c.severity)}>{c.severity}</span>
                    </td>
                    <td>
                      {count > 0 ? (
                        <button
                          type="button"
                          className="nx-link-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            setIncidentsDialogId(c.id);
                          }}
                        >
                          {count} incident{count === 1 ? "" : "s"}
                        </button>
                      ) : (
                        "0"
                      )}
                    </td>
                    <td>{new Date(c.created_at).toLocaleString()}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      <CampaignIncidentsDialog
        campaignId={incidentsDialogId}
        onClose={() => setIncidentsDialogId(null)}
        onOpenIncident={(id) => {
          setIncidentsDialogId(null);
          onOpenIncident(id);
        }}
      />
    </div>
  );
}