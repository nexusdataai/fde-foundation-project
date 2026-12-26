import type { ReactNode } from "react";

export type HealthStatus = "healthy" | "warning" | "critical" | "unknown";

export function healthTone(status?: string | null): "ok" | "warn" | "bad" | "muted" {
  const s = (status ?? "").toLowerCase();
  if (s === "healthy" || s === "connected") return "ok";
  if (s === "warning" || s === "degraded") return "warn";
  if (s === "critical" || s === "unhealthy" || s === "disconnected") return "bad";
  return "muted";
}

export function OpsSectionHeader({
  title,
  description,
  meta,
  actions,
}: {
  title: ReactNode;
  description?: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="nx-ops-section-head">
      <div className="nx-ops-section-head__main">
        <div className="nx-ops-section-head__title-row">
          <h3 className="nx-ops-section-head__title">{title}</h3>
          {meta}
        </div>
        {description ? <p className="nx-ops-section-head__desc">{description}</p> : null}
      </div>
      {actions ? <div className="nx-ops-section-head__actions">{actions}</div> : null}
    </div>
  );
}

export function OpsStatusPill({ tone, children }: { tone: ReturnType<typeof healthTone>; children: ReactNode }) {
  return <span className={`nx-ops-pill nx-ops-pill--${tone}`}>{children}</span>;
}

export function OpsLiveBadge() {
  return (
    <span className="nx-ops-live">
      <span className="nx-ops-live__dot" aria-hidden />
      Live
    </span>
  );
}

export function OpsSegmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div className="nx-ops-segmented" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          className={`nx-ops-segmented__btn${value === o.value ? " is-active" : ""}`}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function OpsMetricStrip({
  metrics,
  loading,
  onMetricClick,
}: {
  loading?: boolean;
  metrics: {
    id: string;
    title: string;
    value: string;
    unit?: string;
    status: HealthStatus;
    details: { label: string; value: string }[];
  }[];
  onMetricClick?: (id: string) => void;
}) {
  return (
    <div className="nx-ops-metric-strip">
      {loading
        ? Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="nx-ops-metric-cell nx-ops-metric-cell--loading" aria-busy="true">
              <span className="nx-ops-skeleton nx-ops-skeleton--sm" />
              <span className="nx-ops-skeleton nx-ops-skeleton--lg" />
            </div>
          ))
        : metrics.map((m) => (
            <button
              key={m.id}
              type="button"
              className="nx-ops-metric-cell"
              onClick={() => onMetricClick?.(m.id)}
            >
              <span className="nx-ops-metric-cell__row">
                <span className="nx-ops-metric-cell__label">{m.title}</span>
                <OpsStatusPill tone={healthTone(m.status)}>{m.status}</OpsStatusPill>
              </span>
              <span className="nx-ops-metric-cell__value">
                {m.value}
                {m.unit ? <span className="nx-ops-metric-cell__unit">{m.unit}</span> : null}
              </span>
              <span className="nx-ops-metric-cell__details">
                {m.details.map((d) => (
                  <span key={d.label} className="nx-ops-metric-detail">
                    <span>{d.label}</span>
                    <span>{d.value}</span>
                  </span>
                ))}
              </span>
              <span className="nx-ops-metric-cell__link">View details →</span>
            </button>
          ))}
    </div>
  );
}

export function OpsPanel({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className="nx-ops-panel">
      <div className="nx-ops-panel__head">
        <h4 className="nx-ops-panel__title">{title}</h4>
        {actions}
      </div>
      <div className="nx-ops-panel__body">{children}</div>
    </div>
  );
}

export function OpsKvTable({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="nx-ops-kv">
      {rows.map(([k, v]) => (
        <div key={k} className="nx-ops-kv-row">
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function OpsComingSoon({ title }: { title: string }) {
  return (
    <div className="nx-ops-coming">
      <p className="nx-ops-coming__title">{title}</p>
      <p className="nx-ops-coming__body">
        This module follows the Nexus AI Engine Operations shell. Wire deeper telemetry in a later chapter.
      </p>
    </div>
  );
}