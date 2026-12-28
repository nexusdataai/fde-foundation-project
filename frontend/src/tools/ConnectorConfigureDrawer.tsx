import { useCallback, useEffect, useState } from "react";

export type CatalogConnector = {
  id: string;
  name: string;
  vendor?: string;
  category?: string;
  description?: string;
  reads?: string[];
  writes?: string[];
  tools?: string[];
  apis?: { id: string; method: string; path: string; probe?: string }[];
  mode?: string;
  env?: string[];
  env_configured?: boolean;
  configure_enabled?: boolean;
  catalog_status?: string;
};

type Probe = {
  id: string;
  method: string;
  path: string;
  ok: boolean;
  latency_ms?: number;
  status?: number;
  severity: string;
  message?: string;
};

type DiagReport = {
  totals: { checked: number; ok: number; warn: number; error: number };
  probes: Probe[];
};

export function ConnectorConfigureDrawer({
  apiBase,
  connector,
  chapter,
  onClose,
}: {
  apiBase: string;
  connector: CatalogConnector;
  chapter: number;
  onClose: () => void;
}) {
  const [mode, setMode] = useState(connector.mode ?? "mock");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [report, setReport] = useState<DiagReport | null>(null);

  useEffect(() => {
    setMode(connector.mode ?? "mock");
    setReport(null);
    setMsg("");
  }, [connector.id, connector.mode]);

  const setConnectorMode = useCallback(
    async (next: "mock" | "live") => {
      if (chapter < 3) return;
      setBusy(true);
      setMsg("");
      try {
        const r = await fetch(`${apiBase}/v1/tools/connectivity/${connector.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode: next }),
        });
        const d = await r.json();
        if (d.error) {
          setMsg(String(d.error));
        } else {
          setMode(d.connector?.mode ?? next);
          setMsg(`Mode → ${next}`);
        }
      } catch (e) {
        setMsg(String(e));
      } finally {
        setBusy(false);
      }
    },
    [apiBase, chapter, connector.id],
  );

  const runDiagnostics = async () => {
    if (chapter < 3) return;
    setBusy(true);
    setMsg("");
    try {
      const r = await fetch(`${apiBase}/v1/tools/connectors/${connector.id}/diagnostics`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const d = await r.json();
      if (d.error) {
        setMsg(String(d.error));
        setReport(null);
      } else {
        setReport({ totals: d.totals, probes: d.probes ?? [] });
      }
    } catch (e) {
      setMsg(String(e));
    } finally {
      setBusy(false);
    }
  };

  const quiet = (items: string[] | undefined) => (items ?? []).join(", ");

  return (
    <div className="nx-connector-drawer-backdrop" role="presentation" onClick={onClose}>
      <aside
        className="nx-connector-drawer"
        role="dialog"
        aria-labelledby="nx-connector-drawer-title"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="nx-connector-drawer__head">
          <InputButton onClose={onClose} />
          <h2 id="nx-connector-drawer-title" className="nx-reasoning-title">
            {connector.name}
          </h2>
          <p className="nx-knowledge-pg-card__lede">
            {connector.vendor} · {categoryLabel(connector.category)}
          </p>
        </header>
        <div className="nx-connector-drawer__body">
          <p className="nx-reasoning-lede">{connector.description}</p>
          <dl className="nx-connector-meta">
            <MetaRow label="Reads" value={quiet(connector.reads)} />
            <MetaRow label="Writes" value={quiet(connector.writes)} />
            <dt>Agent tools</dt>
            <dd>
              {(connector.tools ?? []).map((t) => (
                <code key={t} style={{ marginRight: 6 }}>
                  {t}
                </code>
              ))}
            </dd>
          </dl>

          {chapter < 3 ? (
            <p className="nx-instructions-rag-hint">Configure and diagnostics unlock at Chapter 3.</p>
          ) : (
            <>
              <section className="nx-knowledge-pg-card" style={{ marginTop: 12 }}>
                <h3 className="nx-knowledge-pg-card__title">Connectivity</h3>
                <p className="nx-knowledge-pg-card__lede">
                  Mode: <strong>{mode}</strong>
                  {connector.env_configured ? " · env configured" : " · using lab mock data"}
                </p>
                <p className="nx-knowledge-pg-card__lede">Env: {(connector.env ?? []).join(", ")}</p>
                <div className="nx-knowledge-tab__actions" style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
                  <button
                    type="button"
                    className="nx-btn nx-btn--ghost nx-btn--sm"
                    disabled={busy}
                    onClick={() => void setConnectorMode("mock")}
                  >
                    Mock
                  </button>
                  <button
                    type="button"
                    className="nx-btn nx-btn--secondary nx-btn--sm"
                    disabled={busy || !connector.env_configured}
                    onClick={() => void setConnectorMode("live")}
                  >
                    Live
                  </button>
                  <button type="button" className="nx-btn nx-btn--primary nx-btn--sm" disabled={busy} onClick={() => void runDiagnostics()}>
                    Run diagnostics
                  </button>
                </div>
              </section>

              {connector.apis && connector.apis.length > 0 ? (
                <section className="nx-knowledge-pg-card" style={{ marginTop: 12 }}>
                  <h3 className="nx-knowledge-pg-card__title">API surface</h3>
                  <ul className="nx-connector-api-list">
                    {connector.apis.map((a) => (
                      <li key={a.id}>
                        <code>
                          {a.method} {a.path}
                        </code>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}

              {msg ? <p className="prompt-msg">{msg}</p> : null}

              {report ? (
                <section className="nx-knowledge-pg-card" style={{ marginTop: 12 }}>
                  <h3 className="nx-knowledge-pg-card__title">API diagnostics</h3>
                  <DiagTotals totals={report.totals} />
                  <div className="nx-instr-diff-table-wrap" style={{ marginTop: 8 }}>
                    <table className="nx-instr-diff-table">
                      <thead>
                        <tr>
                          <th>Probe</th>
                          <th>Method</th>
                          <th>Path</th>
                          <th>Status</th>
                          <th>ms</th>
                          <th>Message</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.probes.map((p) => (
                          <tr key={p.id}>
                            <td>
                              <span className={`nx-probe-pill nx-probe-pill--${p.severity}`}>{p.id}</span>
                            </td>
                            <td>{p.method}</td>
                            <td>
                              <code className="nx-connector-path">{p.path}</code>
                            </td>
                            <td>{p.ok ? "ok" : p.severity}</td>
                            <td>{p.latency_ms ?? "—"}</td>
                            <td>{p.message}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              ) : null}
            </>
          )}
        </div>
      </aside>
    </div>
  );
}

function InputButton({ onClose }: { onClose: () => void }) {
  return (
    <button type="button" className="nx-connector-drawer__close nx-btn nx-btn--ghost nx-btn--sm" onClick={onClose} aria-label="Close">
      ×
    </button>
  );
}

function MetaRow({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </>
  );
}

function DiagTotals({ totals }: { totals: DiagReport["totals"] }) {
  return (
    <div className="nx-diag-totals">
      <span>Checked {totals.checked}</span>
      <span className="nx-diag-totals--ok">OK {totals.ok}</span>
      <span className="nx-diag-totals--warn">Warn {totals.warn}</span>
      <span className="nx-diag-totals--err">Error {totals.error}</span>
    </div>
  );
}

function categoryLabel(cat?: string) {
  if (cat === "business") return "Business system";
  if (cat === "operations") return "Operations";
  if (cat === "productivity") return "Productivity";
  return "Connector";
}