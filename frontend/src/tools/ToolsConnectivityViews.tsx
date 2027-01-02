import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { ConnectorConfigureDrawer, type CatalogConnector } from "./ConnectorConfigureDrawer";

type Connector = {
  id: string;
  label: string;
  mode: string;
  tools?: string[];
  env?: string[];
  env_configured?: boolean;
  health?: { ok?: boolean; mode?: string; message?: string };
};

export function ToolsOverviewTab({ chapter }: { chapter: number }) {
  return (
    <div className="nx-knowledge-tab">
      <h2 className="nx-reasoning-title">Chapter 2 RAG vs Chapter 3 tools</h2>
      <p className="nx-reasoning-lede">
        <strong>Chapter 2 (Knowledge)</strong> injects runbook chunks into every Copilot turn via pgvector — no runbook
        tool in Chapter 3+. <strong>Chapter 3 (Connectors)</strong> adds HTTP and MCP connectors for telemetry, CRM, Webex,
        ITSM updates, and changes.
      </p>
      <div className="nx-instr-diff-table-wrap">
        <table className="nx-instr-diff-table">
          <thead>
            <tr>
              <th>Capability</th>
              <th>Chapter 2</th>
              <th>Chapter 3+</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">Runbooks</th>
              <td>Knowledge index + RAG</td>
              <td>Already in user message (cite filenames)</td>
            </tr>
            <tr>
              <th scope="row">Telemetry</th>
              <td>—</td>
              <td>
                <code>get_process_info</code>
              </td>
            </tr>
            <tr>
              <th scope="row">CRM / voice</th>
              <td>—</td>
              <td>
                <code>get_crm_context</code>, collaboration tools
              </td>
            </tr>
            <tr>
              <th scope="row">Ticket ITSM</th>
              <td>—</td>
              <td>
                <code>update_ticket</code>, <code>search_similar_incidents</code>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      {chapter < 3 ? (
        <p className="nx-instructions-rag-hint">Checkout tag <strong>chapter-3</strong> to enable connectors and agent tools.</p>
      ) : null}
    </div>
  );
}

/** Simple line icons (24x24) for the connector tiles. Unknown connectors fall back to their initials. */
const CONNECTOR_ICON: Record<string, ReactNode> = {
  itsm: (
    <>
      <path d="M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4V7z" />
      <path d="M14 5v14" strokeDasharray="2 2" />
    </>
  ),
  observability: <path d="M3 12h4l3-8 4 16 3-8h4" />,
  salesforce: <path d="M7 18a4 4 0 0 1-.6-7.95A5.5 5.5 0 0 1 17 9a4.5 4.5 0 0 1 .5 9H7z" />,
  webex: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9c-2.5-2.5-3.5-5.5-3.5-9s1-6.5 3.5-9z" />
    </>
  ),
};
export function ToolsCatalogTab({ apiBase, chapter }: { apiBase: string; chapter: number }) {
  const [connectors, setConnectors] = useState<CatalogConnector[]>([]);
  const [preview, setPreview] = useState(false);
  const [err, setErr] = useState("");
  const [query, setQuery] = useState("");
  const [configureId, setConfigureId] = useState<string | null>(null);
  useEffect(() => {
    void fetch(`${apiBase}/v1/tools/connectors/catalog`)
      .then((r) => r.json())
      .then((d) => {
        setConnectors(Array.isArray(d.connectors) ? d.connectors : []);
        setPreview(Boolean(d.preview));
      })
      .catch((e) => setErr(String(e)));
  }, [apiBase, chapter]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return connectors.filter((c) => {
      if (!q) return true;
      const blob = `${c.name} ${c.vendor} ${c.description} ${(c.tools ?? []).join(" ")}`.toLowerCase();
      return blob.includes(q);
    });
  }, [connectors, query]);
  const active = configureId ? connectors.find((c) => c.id === configureId) : null;
  const openConfigure = (c: CatalogConnector) => {
    if (c.catalog_status !== "available" || chapter < 3) return;
    setConfigureId(c.id);
  };
  return (
    <div className="nx-knowledge-tab nx-connector-catalog">
      <header className="nx-connector-hero">
        <h2 className="nx-connector-hero__title">Connectors</h2>
        <p className="nx-connector-hero__lede">
          Configure the enterprise integrations Incident Copilot can read from and act on. Open a connector to set
          connectivity or run API diagnostics.
        </p>
      </header>
      {err ? <div className="nx-alert nx-alert--error">{err}</div> : null}
      {preview ? (
        <PreviewBanner>
          Preview at Chapter {chapter} — checkout <strong>chapter-3</strong> or set{" "}
          <code>INCIDENT_COPILOT_CHAPTER=3</code> to configure connectors and run diagnostics.
        </PreviewBanner>
      ) : null}
      <div className="nx-connector-section-bar">
        <h3 className="nx-connector-section-title">Enterprise integrations</h3>
        <input
          type="search"
          className="nx-connector-search"
          placeholder="Search connectors"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search connectors"
        />
      </div>
      <div className="nx-connector-grid">
        {filtered.map((c) => {
          const icon = CONNECTOR_ICON[c.id];
          const available = c.catalog_status === "available";
          const interactive = available && chapter >= 3;
          return (
            <article key={c.id} className="nx-connector-card">
              <div className="nx-connector-card__top">
                <div className="nx-connector-card__icon" aria-hidden>
                  {icon ? (
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                      {icon}
                    </svg>
                  ) : (
                    initials(c.vendor ?? c.name)
                  )}
                </div>
                <span className={`nx-connector-pill${available ? "" : " nx-connector-pill--soon"}`}>
                  {statusLabel(c)}
                </span>
              </div>
              <h3 className="nx-connector-card__title">{c.name}</h3>
              <p className="nx-connector-card__desc">{c.description}</p>
              <span className="nx-connector-card__spacer" />
              <button
                type="button"
                className="nx-connector-open"
                disabled={!interactive}
                onClick={() => openConfigure(c)}
                aria-label={`Open ${c.name}`}
              >
                <span aria-hidden className="nx-connector-open__play" />
                {interactive ? "Open connector" : available ? "Open connector (Chapter 3)" : "Coming soon"}
              </button>
            </article>
          );
        })}
      </div>
      {filtered.length === 0 && !err ? <p className="nx-connector-empty">No connectors match your search.</p> : null}
      {active ? (
        <ConnectorConfigureDrawer apiBase={apiBase} connector={active} chapter={chapter} onClose={() => setConfigureId(null)} />
      ) : null}
    </div>
  );
}
function PreviewBanner({ children }: { children: ReactNode }) {
  return <p className="nx-connector-preview-banner">{children}</p>;
}

function initials(label: string) {
  return label
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}




function statusLabel(c: CatalogConnector) {
  if (c.catalog_status === "coming_soon") return "Coming soon";
  return "Available";
}

export function ToolsHttpTab({ apiBase, chapter }: { apiBase: string; chapter: number }) {
  const [base, setBase] = useState("");
  const [catalog, setCatalog] = useState<{ name: string; desc: string }[]>([]);

  useEffect(() => {
    if (chapter < 3) return;
    void fetch(`${apiBase}/v1/tools/connectivity`)
      .then((r) => r.json())
      .then((d) => setBase(String(d.tools_api_base ?? "")));
    void fetch(`${apiBase}/v1/tools-api/catalog`)
      .then((r) => r.json())
      .then((d) => setCatalog(Array.isArray(d) ? d : []));
  }, [apiBase, chapter]);

  if (chapter < 3) {
    return <p className="nx-reasoning-lede">HTTP tools-api routes mount at Chapter 3.</p>;
  }

  return (
    <div className="nx-knowledge-tab">
      <p className="nx-reasoning-lede">
        Agent tools call <code>{base || "TOOLS_API_BASE"}</code> routes under <code>/v1/tools-api/*</code> (same process
        in the lab).
      </p>
      <pre className="nx-code-block nx-knowledge-pg-code">
        {catalog.map((t) => `POST /v1/tools-api/${t.name}`).join("\n")}
      </pre>
      <p className="nx-knowledge-pg-card__lede">No <code>/query_runbooks</code> route — runbooks use Knowledge RAG only.</p>
    </div>
  );
}

export function ToolsMcpTab({ apiBase, chapter }: { apiBase: string; chapter: number }) {
  const [status, setStatus] = useState<Record<string, unknown> | null>(null);

  useEffect(() => {
    if (chapter < 3) return;
    void fetch(`${apiBase}/v1/tools/mcp/status`)
      .then((r) => r.json())
      .then(setStatus);
  }, [apiBase, chapter]);

  if (chapter < 3) {
    return <p className="nx-reasoning-lede">MCP toolsets activate at Chapter 3.</p>;
  }

  return (
    <div className="nx-knowledge-tab">
      <p className="nx-reasoning-lede">
        MCP exposes the same backing tools as HTTP, with Model Context Protocol discovery. Choose MCP vs HTTP in Settings
        when the agent is enabled.
      </p>
      <pre className="nx-code-block nx-knowledge-pg-code">{JSON.stringify(status, null, 2)}</pre>
    </div>
  );
}

export function ToolsRegistryTab({ apiBase, chapter }: { apiBase: string; chapter: number }) {
  const [connectors, setConnectors] = useState<Connector[]>([]);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (chapter < 3) return;
    const r = await fetch(`${apiBase}/v1/tools/connectivity`);
    const d = await r.json();
    setConnectors(Array.isArray(d.connectors) ? d.connectors : []);
  }, [apiBase, chapter]);

  useEffect(() => {
    void load();
  }, [load]);

  const setMode = async (id: string, mode: "mock" | "live") => {
    setBusy(true);
    setMsg("");
    try {
      await fetch(`${apiBase}/v1/tools/connectivity/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode }),
      });
      await load();
      setMsg(`Updated ${id} → ${mode}`);
    } catch (e) {
      setMsg(String(e));
    } finally {
      setBusy(false);
    }
  };

  const test = async (id: string) => {
    setBusy(true);
    try {
      const r = await fetch(`${apiBase}/v1/tools/connectivity/${id}/test`, { method: "POST" });
      const d = await r.json();
      setMsg(`${id} test: ${JSON.stringify(d)}`);
    } catch (e) {
      setMsg(String(e));
    } finally {
      setBusy(false);
    }
  };

  if (chapter < 3) {
    return <p className="nx-reasoning-lede">Connector registry requires Chapter 3.</p>;
  }

  const configured = connectors.filter((c) => c.id !== "webex");

  return (
    <div className="nx-knowledge-tab">
      <p className="nx-reasoning-lede">
        Quick mock/live toggles for the three catalogue connectors. Open <strong>Catalog</strong> → <strong>Configure</strong> for
        full API diagnostics.
      </p>
      {msg ? <p className="prompt-msg">{msg}</p> : null}
      <div className="nx-instr-diff-columns">
        {configured.map((c) => (
          <section key={c.id} className="nx-knowledge-pg-card">
            <h3 className="nx-knowledge-pg-card__title">{c.label}</h3>
            <p className="nx-knowledge-pg-card__lede">
              Mode: <strong>{c.mode}</strong>
              {c.env_configured ? " · env configured" : " · mock/default"}
            </p>
            <p className="nx-knowledge-pg-card__lede">Tools: {(c.tools ?? []).join(", ")}</p>
            <p className="nx-knowledge-pg-card__lede">Env: {(c.env ?? []).join(", ")}</p>
            <div className="nx-knowledge-tab__actions" style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
              <button type="button" className="nx-btn nx-btn--ghost nx-btn--sm" disabled={busy} onClick={() => void setMode(c.id, "mock")}>
                Mock
              </button>
              <button
                type="button"
                className="nx-btn nx-btn--secondary nx-btn--sm"
                disabled={busy || !c.env_configured}
                onClick={() => void setMode(c.id, "live")}
              >
                Live
              </button>
              <button type="button" className="nx-btn nx-btn--ghost nx-btn--sm" disabled={busy} onClick={() => void test(c.id)}>
                Test
              </button>
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

export function ToolsActivityTab({
  apiBase,
  ticketId,
  chapter,
}: {
  apiBase: string;
  ticketId: string;
  chapter: number;
}) {
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);

  useEffect(() => {
    if (chapter < 3) return;
    void fetch(`${apiBase}/v1/tools/invocations?ticket_id=${encodeURIComponent(ticketId)}`)
      .then((r) => r.json())
      .then((d) => setRows(Array.isArray(d.invocations) ? d.invocations : []));
  }, [apiBase, ticketId, chapter]);

  if (chapter < 3) {
    return <p className="nx-reasoning-lede">Tool activity appears after Chapter 3 Copilot runs with the agent enabled.</p>;
  }

  return (
    <div className="nx-knowledge-tab">
      <p className="nx-reasoning-lede">
        Recent tool calls on ticket <strong>{ticketId}</strong> from Copilot messages.
      </p>
      {rows.length === 0 ? (
        <p className="nx-knowledge-pg-card__lede">No invocations yet — ask Copilot with agent + tools enabled.</p>
      ) : (
        <pre className="nx-code-block nx-knowledge-pg-code">{JSON.stringify(rows, null, 2)}</pre>
      )}
    </div>
  );
}