import { useEffect, useState } from "react";

import type { Health } from "../types";

import { OpsComingSoon, OpsKvTable, OpsPanel, OpsSectionHeader, OpsStatusPill, healthTone } from "./OperationsParts";

export function ResourcesSection({ apiBase }: { apiBase: string }) {
  const [data, setData] = useState<Record<string, unknown> | null>(null);

  useEffect(() => {
    void fetch(`${apiBase}/v1/operations/resources`)
      .then((r) => r.json())
      .then(setData)
      .catch(() => setData(null));
  }, [apiBase]);

  const proc = data?.process as { pid?: number; memory_mb?: number } | undefined;
  const tickets = data?.tickets as { total?: number; data_file?: string } | undefined;

  return (
    <div className="nx-ops-stack">
      <OpsSectionHeader
        title="Resource Monitoring"
        description="Lab process footprint and corpus sizes for this Incident Copilot pod."
      />
      <OpsPanel title="Runtime">
        <OpsKvTable
          rows={[
            ["API process", proc?.pid != null ? `pid ${proc.pid}` : "—"],
            ["Memory (RSS)", proc?.memory_mb != null ? `${proc.memory_mb} MB` : "—"],
            ["Chapter", String(data?.chapter ?? "—")],
          ]}
        />
      </OpsPanel>
      <OpsPanel title="Data plane">
        <OpsKvTable
          rows={[
            ["Incident records", String(tickets?.total ?? "—")],
            ["Tickets file", tickets?.data_file ?? "—"],
            ["Runbook chunks", String(data?.runbook_chunks ?? "—")],
          ]}
        />
      </OpsPanel>
    </div>
  );
}

export function IncidentStoreSection({ apiBase }: { apiBase: string }) {
  const [rows, setRows] = useState<[string, string][]>([]);

  useEffect(() => {
    void Promise.all([
      fetch(`${apiBase}/v1/operations/resources`).then((r) => r.json()),
      fetch(`${apiBase}/v1/tickets`).then((r) => r.json()),
    ]).then(([res, tickets]) => {
      const list = Array.isArray(tickets) ? tickets : [];
      const open = list.filter((t: { status?: string }) => String(t.status).toLowerCase() === "open").length;
      setRows([
        ["Store", "JSON file (data/tickets.json)"],
        ["Total incidents", String(list.length)],
        ["Open", String(open)],
        ["Reload endpoint", "POST /v1/tickets/reload"],
        ["Campaign-linked", String(list.filter((t: { campaign_id?: string }) => t.campaign_id).length)],
        ["Backend tickets meta", String((res as { tickets?: { total?: number } }).tickets?.total ?? list.length)],
      ]);
    });
  }, [apiBase]);

  return (
    <div className="nx-ops-stack">
      <OpsSectionHeader title="Incident store" description="Primary incident corpus backing Workspace and Copilot context." />
      <OpsPanel title="Connection">
        <OpsStatusPill tone="ok">connected</OpsStatusPill>
        <OpsKvTable rows={rows} />
      </OpsPanel>
    </div>
  );
}

export function KnowledgeStoreSection({ apiBase }: { apiBase: string }) {
  const [rows, setRows] = useState<[string, string][]>([]);
  const [store, setStore] = useState("unknown");

  useEffect(() => {
    void fetch(`${apiBase}/v1/knowledge/index`)
      .then((r) => r.json())
      .then((idx) => {
        setStore(String(idx.store ?? "n/a"));
        setRows([
          ["Documents", String(idx.documents?.length ?? 0)],
          ["Total chunks", String(idx.total_chunks ?? 0)],
          ["Reindex", "POST /v1/knowledge/reindex"],
        ]);
      });
  }, [apiBase]);

  return (
    <div className="nx-ops-stack">
      <OpsSectionHeader title="Knowledge index" description="Runbook RAG store used by Copilot retrieval (Chapter 2+)." />
      <OpsPanel title="Vector store">
        <OpsStatusPill tone={store.includes("postgres") ? "ok" : "warn"}>{store}</OpsStatusPill>
        <OpsKvTable rows={rows} />
      </OpsPanel>
    </div>
  );
}

export function WorkspaceSearchSection({ apiBase }: { apiBase: string }) {
  const [rows, setRows] = useState<[string, string][]>([]);

  useEffect(() => {
    void fetch(`${apiBase}/v1/search?q=&limit=1`)
      .then((r) => r.json())
      .then((data) => {
        setRows([
          ["Indexed documents", String(data.count ?? "—")],
          ["Last indexed", String(data.indexed_at ?? "—")],
          ["Reindex", "POST /v1/search/reindex"],
        ]);
      });
  }, [apiBase]);

  return (
    <div className="nx-ops-stack">
      <OpsSectionHeader title="Workspace search" description="In-memory Ctrl+K index over incidents, campaigns, and nav." />
      <OpsPanel title="Search index">
        <OpsKvTable rows={rows} />
      </OpsPanel>
    </div>
  );
}

export function CostSection() {
  return (
    <div className="nx-ops-stack">
      <OpsSectionHeader title="Cost" description="Foundation lab runs without cloud metering." />
      <OpsComingSoon title="Cost analytics" />
    </div>
  );
}

export function DataProtectionSection({ chapter, health }: { chapter: number; health: Health | null }) {
  return (
    <div className="nx-ops-stack">
      <OpsSectionHeader title="Data Protection" description="Keys stay local; guardrails activate from Chapter 4." />
      <OpsPanel title="Posture">
        <OpsKvTable
          rows={[
            ["API keys", "local overrides only"],
            ["Guardrails", chapter >= 4 ? "active" : "preview (ch.4+)"],
            ["Logfire", health && "logfire" in health ? (health as { logfire?: boolean }).logfire ? "on" : "off" : "—"],
            ["RBAC", "lab single-user"],
            ["Retention", "session / disk JSON"],
          ]}
        />
      </OpsPanel>
    </div>
  );
}

export function CopilotSessionsSection({ apiBase, ticketId }: { apiBase: string; ticketId: string }) {
  const [rows, setRows] = useState<[string, string][]>([]);

  useEffect(() => {
    void fetch(`${apiBase}/v1/tickets/${encodeURIComponent(ticketId)}/messages`)
      .then((r) => r.json())
      .then((msgs) => {
        const n = Array.isArray(msgs) ? msgs.length : 0;
        setRows([
          ["Active ticket context", ticketId],
          ["Messages in thread", String(n)],
          ["Orchestration", "chapter-gated agent"],
        ]);
      });
  }, [apiBase, ticketId]);

  return (
    <div className="nx-ops-stack">
      <OpsSectionHeader title="Copilot sessions" description="Thread depth for the selected incident context." />
      <OpsPanel title="Session">
        <OpsKvTable rows={rows} />
      </OpsPanel>
    </div>
  );
}

export function CampaignsPipelineSection({ apiBase }: { apiBase: string }) {
  const [rows, setRows] = useState<[string, string][]>([]);

  useEffect(() => {
    void fetch(`${apiBase}/v1/campaigns`)
      .then((r) => r.json())
      .then((c) => {
        const list = Array.isArray(c) ? c : [];
        setRows([
          ["Campaigns", String(list.length)],
          ["Templates", "GET /v1/campaigns/templates"],
          ["Generate", "POST /v1/campaigns"],
        ]);
      });
  }, [apiBase]);

  return (
    <div className="nx-ops-stack">
      <OpsSectionHeader title="Campaigns pipeline" description="Synthetic incident campaigns synced to the ticket store." />
      <OpsKvTable rows={rows} />
    </div>
  );
}

export function ApprovalsQueueSection({ apiBase }: { apiBase: string }) {
  const [rows, setRows] = useState<[string, string][]>([]);

  useEffect(() => {
    void fetch(`${apiBase}/v1/approvals`)
      .then((r) => r.json())
      .then((a) => {
        const list = Array.isArray(a) ? a : [];
        const pending = list.filter((x: { status?: string }) => x.status === "pending").length;
        setRows([
          ["Total approvals", String(list.length)],
          ["Pending", String(pending)],
          ["Policy", "Chapter 4 change gates"],
        ]);
      });
  }, [apiBase]);

  return (
    <div className="nx-ops-stack">
      <OpsSectionHeader title="Approvals queue" description="Human-in-the-loop steps for risky changes." />
      <OpsKvTable rows={rows} />
    </div>
  );
}

export function InfraDiagnosticsSection({ health }: { health: Health | null }) {
  if (!health) return <p className="nx-ops-muted">Loading health…</p>;
  const rows: [string, string][] = [
    ["Chapter", String(health.chapter ?? "—")],
    ["Git ref", String((health as { git_ref?: string }).git_ref ?? "—")],
    ["Postgres", String((health as { postgres?: boolean }).postgres ? "ready" : "off")],
    ["Redis configured", String((health as { redis?: boolean }).redis ? "yes" : "no")],
    ["RAG store", health.rag_store ?? "—"],
    ["pgvector", health.pgvector == null ? "—" : health.pgvector ? "ready" : "off"],
    ["Runbook chunks", health.runbooks == null ? "—" : String(health.runbooks)],
  ];
  return (
    <div className="nx-ops-stack">
      <OpsSectionHeader title="Infrastructure diagnostics" description="Backing services for the Foundation lab API." />
      <OpsPanel title="/health">
        <OpsKvTable rows={rows} />
      </OpsPanel>
    </div>
  );
}

export function AppDiagnosticsSection({
  health,
  traces,
  evalReport,
  showObservability,
  onRunEvals,
}: {
  health: Health | null;
  traces: unknown[];
  evalReport: unknown;
  showObservability: boolean;
  onRunEvals: () => void;
}) {
  if (!health) return <p className="nx-ops-muted">Loading health…</p>;
  return (
    <div className="nx-ops-stack">
      <OpsSectionHeader
        title="App diagnostics"
        description="Orchestration mode, models, and optional eval / trace hooks."
      />
      <OpsPanel title="Runtime">
        <OpsKvTable
          rows={[
            ["Orchestration", health.orchestration ?? "—"],
            ["Tool connectors", (health.tool_connectors ?? []).join(", ") || "—"],
            ["Models", String((health as { models?: unknown[] }).models?.length ?? "—")],
          ]}
        />
      </OpsPanel>
      {showObservability ? (
        <OpsPanel title="Observability (Chapter 4+)">
          <button type="button" className="nx-btn nx-btn--secondary" onClick={() => void onRunEvals()}>
            Run evals
          </button>
          {evalReport ? (
            <pre className="nx-code-block nx-ops-code">{JSON.stringify(evalReport, null, 2)}</pre>
          ) : null}
          <h5 className="nx-ops-subhead">Recent traces</h5>
          <pre className="nx-code-block nx-ops-code">{JSON.stringify(traces.slice(0, 6), null, 2)}</pre>
        </OpsPanel>
      ) : (
        <OpsComingSoon title="Evals and traces" />
      )}
    </div>
  );
}

export function RunbooksToolSection({
  tab,
  apiBase,
}: {
  tab: "stale-incidents" | "dlq" | "trace-analyzer";
  apiBase: string;
}) {
  const [note, setNote] = useState("");

  useEffect(() => {
    if (tab === "stale-incidents") {
      void fetch(`${apiBase}/v1/tickets`)
        .then((r) => r.json())
        .then((list) => {
          const open = (Array.isArray(list) ? list : []).filter(
            (t: { status?: string }) => String(t.status).toLowerCase() === "open",
          );
          setNote(`${open.length} open incidents — use Campaigns or manual resolve in the lab.`);
        });
    } else if (tab === "dlq") {
      setNote("No DLQ in the lab; connect a queue in a production deployment.");
    } else {
      setNote("Inspect traces after running evals (Chapter 4+).");
    }
  }, [tab, apiBase]);

  const titles = {
    "stale-incidents": "Stale Incident Manager",
    dlq: "Dead Letter Queue",
    "trace-analyzer": "Trace Analyzer",
  };

  return (
    <div className="nx-ops-stack">
      <OpsSectionHeader title={titles[tab]} description="Runbook-style operator tools (lab preview)." />
      <OpsPanel title="Status">
        <p className="nx-ops-muted">{note || "Loading…"}</p>
        <OpsStatusPill tone="warn">preview</OpsStatusPill>
      </OpsPanel>
    </div>
  );
}