import { useEffect, useState } from "react";

import { OpsPanel, OpsStatusPill, healthTone } from "./OperationsParts";

type Point = { timestamp: string; overall_score: number; overall_status: string };

export function SlaTimeline({ apiBase }: { apiBase: string }) {
  const [points, setPoints] = useState<Point[]>([]);

  useEffect(() => {
    let cancelled = false;
    void fetch(`${apiBase}/v1/operations/sla-timeline?points=24`)
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled && Array.isArray(data.points)) setPoints(data.points);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [apiBase]);

  const latest = points.length ? points[points.length - 1] : null;
  const max = 100;
  const min = points.length ? Math.min(...points.map((p) => p.overall_score)) - 2 : 90;

  return (
    <OpsPanel
      title="SLA Timeline (24h)"
      actions={
        latest ? (
          <OpsStatusPill tone={healthTone(latest.overall_status)}>{latest.overall_status}</OpsStatusPill>
        ) : null
      }
    >
      {points.length === 0 ? (
        <p className="nx-ops-muted">Loading timeline…</p>
      ) : (
        <div className="nx-ops-timeline" role="img" aria-label="SLA score over 24 hours">
          <svg viewBox={`0 0 ${points.length * 12} 80`} preserveAspectRatio="none" className="nx-ops-timeline__svg">
            <polyline
              fill="none"
              stroke="var(--nx-primary)"
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
              points={points
                .map((p, i) => {
                  const y = 70 - ((p.overall_score - min) / (max - min)) * 60;
                  return `${i * 12 + 6},${y}`;
                })
                .join(" ")}
            />
          </svg>
          <div className="nx-ops-timeline__labels">
            <span>{new Date(points[0].timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
            <span>
              {new Date(points[points.length - 1].timestamp).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </span>
          </div>
        </div>
      )}
    </OpsPanel>
  );
}