import { useEffect, useState } from "react";

import type { TicketActivity } from "./types";

const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/$/, "") ?? "";

const DETAIL_PREVIEW_LEN = 96;

function formatWhen(iso: string) {
  try {
    const d = new Date(iso);
    return d.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function kindLabel(kind: TicketActivity["kind"]) {
  if (kind === "copilot") return "Copilot";
  if (kind === "operator") return "Operator";
  return "System";
}

function previewDetail(text: string) {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= DETAIL_PREVIEW_LEN) return t;
  return `${t.slice(0, DETAIL_PREVIEW_LEN)}…`;
}

function ActivityItem({ ev }: { ev: TicketActivity }) {
  const detail = ev.detail?.trim() ?? "";
  const hasDetail = detail.length > 0;
  const needsExpand = detail.length > DETAIL_PREVIEW_LEN;

  return (
    <li className={`nx-activity__item nx-activity__item--${ev.kind}`}>
      <span className="nx-activity__dot" aria-hidden />
      <div className="nx-activity__body">
        <div className="nx-activity__row">
          <span className="nx-activity__kind">{kindLabel(ev.kind)}</span>
          <time className="nx-activity__time" dateTime={ev.at}>
            {formatWhen(ev.at)}
          </time>
        </div>
        <p className="nx-activity__event-title">{ev.title}</p>
        {hasDetail ? (
          needsExpand ? (
            <details className="nx-activity__item-details">
              <summary className="nx-activity__item-summary">
                <span className="nx-activity__item-summary-label">Show detail</span>
                <span className="nx-activity__detail-preview">{previewDetail(detail)}</span>
              </summary>
              <div className="nx-activity__detail-panel">
                <p className="nx-activity__detail-full">{detail}</p>
              </div>
            </details>
          ) : (
            <p className="nx-activity__detail">{detail}</p>
          )
        ) : null}
        {ev.model ? <p className="nx-activity__model">Model · {ev.model}</p> : null}
      </div>
    </li>
  );
}

export function TicketActivityFeed({
  ticketId,
  refreshToken = 0,
}: {
  ticketId: string;
  refreshToken?: number;
}) {
  const [items, setItems] = useState<TicketActivity[]>([]);
  const [busy, setBusy] = useState(true);
  const [err, setErr] = useState("");

  useEffect(() => {
    let cancelled = false;
    setBusy(true);
    setErr("");
    fetch(`${API_BASE}/v1/tickets/${encodeURIComponent(ticketId)}/activity`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data) => {
        if (!cancelled) setItems(Array.isArray(data) ? data : []);
      })
      .catch((e) => {
        if (!cancelled) setErr(String(e));
      })
      .finally(() => {
        if (!cancelled) setBusy(false);
      });
    return () => {
      cancelled = true;
    };
  }, [ticketId, refreshToken]);

  return (
    <details className="nx-activity nx-activity--section" open>
      <summary className="nx-activity__head">
        <span className="nx-activity__head-start">
          <span className="nx-activity__chevron" aria-hidden />
          <h4 className="nx-activity__title">Activity</h4>
        </span>
        <span className="nx-activity__meta">{busy ? "Loading…" : `${items.length} events`}</span>
      </summary>
      {err ? <p className="nx-activity__error">{err}</p> : null}
      {!busy && items.length === 0 ? (
        <p className="nx-activity__empty">No activity yet — ask Nexus to start the timeline.</p>
      ) : null}
      <ol className="nx-activity__list">
        {items.map((ev) => (
          <ActivityItem key={ev.id} ev={ev} />
        ))}
      </ol>
    </details>
  );
}