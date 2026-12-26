import { useCallback, useEffect, useState } from "react";

import {
  OpsLiveBadge,
  OpsMetricStrip,
  OpsSectionHeader,
  OpsSegmented,
  OpsStatusPill,
  healthTone,
  type HealthStatus,
} from "./OperationsParts";
import { SlaTimeline } from "./SlaTimeline";

type SlaWindow = "1h" | "24h";
type PillarId = "performance" | "availability" | "reliability" | "security" | "compliance";

const PILLAR_ORDER: PillarId[] = ["performance", "availability", "reliability", "security", "compliance"];
const LABELS: Record<PillarId, string> = {
  performance: "Performance",
  availability: "Availability",
  reliability: "Reliability",
  security: "Security",
  compliance: "Compliance",
};

type SlaPayload = {
  overall_score?: number;
  overall_status?: string;
  pillars?: Partial<
    Record<PillarId, { score?: number; status?: string; summary_metrics?: { label: string; value: string }[] }>
  >;
};

function normalizeStatus(s?: string): HealthStatus {
  if (s === "warning" || s === "critical" || s === "healthy") return s;
  return "unknown";
}

export function OperationsMonitoringSection({ apiBase }: { apiBase: string }) {
  const [slaWindow, setSlaWindow] = useState<SlaWindow>("1h");
  const [data, setData] = useState<SlaPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<PillarId | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${apiBase}/v1/operations/sla-summary?window=${slaWindow}`);
      const json = (await res.json()) as SlaPayload;
      setData(json);
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [apiBase, slaWindow]);

  useEffect(() => {
    void load();
    const id = window.setInterval(() => void load(), 60_000);
    return () => window.clearInterval(id);
  }, [load]);

  const metrics = PILLAR_ORDER.map((id) => {
    const pillar = data?.pillars?.[id];
    if (!pillar || pillar.score == null) {
      return {
        id,
        title: LABELS[id],
        value: "—",
        unit: "%",
        status: "unknown" as HealthStatus,
        details: [{ label: "Status", value: "No data" }],
      };
    }
    return {
      id,
      title: LABELS[id],
      value: String(pillar.score),
      unit: "%",
      status: normalizeStatus(pillar.status),
      details: pillar.summary_metrics?.slice(0, 3) ?? [],
    };
  });

  const detail = selected ? data?.pillars?.[selected] : null;

  return (
    <div className="nx-ops-stack">
      <OpsSectionHeader
        title="System Monitoring"
        meta={
          !loading && data?.overall_status ? (
            <OpsStatusPill tone={healthTone(data.overall_status)}>{data.overall_status}</OpsStatusPill>
          ) : null
        }
        description={
          !loading && data?.overall_score != null ? (
            <>
              Overall SLA: <strong>{data.overall_score.toFixed(1)}%</strong>
            </>
          ) : undefined
        }
        actions={
          <>
            <OpsLiveBadge />
            <OpsSegmented
              label="SLA window"
              options={[
                { value: "1h", label: "Last 1h" },
                { value: "24h", label: "Last 24h" },
              ]}
              value={slaWindow}
              onChange={setSlaWindow}
            />
          </>
        }
      />

      <OpsMetricStrip loading={loading} metrics={metrics} onMetricClick={(id) => setSelected(id as PillarId)} />

      {selected && detail ? (
        <p className="nx-ops-drawer-hint">
          <strong>{LABELS[selected]}</strong> — score {detail.score}% (
          <OpsStatusPill tone={healthTone(detail.status)}>{detail.status ?? "unknown"}</OpsStatusPill>). Click another
          pillar to compare.
        </p>
      ) : null}

      <SlaTimeline apiBase={apiBase} />
    </div>
  );
}