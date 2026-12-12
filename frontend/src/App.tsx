import { useCallback, useEffect, useState, type ReactNode } from "react";

type Risk = "pending" | "low" | "moderate" | "high";
type AirportRow = {
  code: string;
  events?: string[];
  detail?: string;
  available?: boolean;
  reason?: string;
  summary?: string;
  temperature?: number | null;
  wind?: string;
  flight_category?: string;
  alerts?: { event: string; severity?: string; covers_travel_date?: boolean }[];
};
type SourceBlock = { ok?: boolean; error?: string | null; airports?: AirportRow[] };
type Evidence = {
  faa?: SourceBlock;
  forecast?: SourceBlock;
  alerts?: SourceBlock;
  aviation?: SourceBlock;
  playbooks?: { ok?: boolean; hits?: { source: string; text: string }[] };
  checked_at?: string;
};
type Trip = {
  id: string;
  title: string;
  origin: string;
  destination: string;
  when_text: string;
  travel_date: string;
  risk: Risk;
  status: string;
  summary: string;
  evidence?: Evidence | null;
};
type ToolTrace = { tool: string; connection?: string; ok?: boolean };
type Msg = {
  role: string;
  content: string;
  model?: string | null;
  citations?: string[];
  tools?: ToolTrace[];
};
type Model = { id: string; label: string; live: boolean };

const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/$/, "") ?? "";

function errorDetail(data: unknown, status: number): string {
  if (data && typeof data === "object" && "detail" in data) {
    const detail = (data as { detail: unknown }).detail;
    if (typeof detail === "string") return detail;
    return JSON.stringify(detail);
  }
  return `API ${status}`;
}

function Source({
  title,
  block,
  children,
}: {
  title: string;
  block?: SourceBlock;
  children: ReactNode;
}) {
  return (
    <section className="evidence-block">
      <h3>{title}</h3>
      {!block?.ok ? <p>{block?.error || "Unavailable"}</p> : children}
      {block?.ok && block.error ? <p className="gap">{block.error}</p> : null}
    </section>
  );
}

export function App() {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [models, setModels] = useState<Model[]>([]);
  const [tripId, setTripId] = useState("TRP-1001");
  const [model, setModel] = useState("claude");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [origin, setOrigin] = useState("New York");
  const [destination, setDestination] = useState("San Francisco");
  const [when, setWhen] = useState("tomorrow");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const selected = trips.find((trip) => trip.id === tripId) ?? null;

  const load = useCallback(async (id: string) => {
    const [listRes, modelRes, msgRes] = await Promise.all([
      fetch(`${API_BASE}/v1/tickets`),
      fetch(`${API_BASE}/v1/models`),
      fetch(`${API_BASE}/v1/tickets/${id}/messages`),
    ]);
    if (!listRes.ok) throw new Error(`API ${listRes.status}`);
    const list = (await listRes.json()) as Trip[];
    const modelList = modelRes.ok ? ((await modelRes.json()) as Model[]) : [];
    const msgs = msgRes.ok ? ((await msgRes.json()) as Msg[]) : [];
    setTrips(list);
    setModels(modelList);
    setMessages(msgs);
    if (!list.some((trip) => trip.id === id) && list[0]) setTripId(list[0].id);
  }, []);

  useEffect(() => {
    void load(tripId).catch((e) => setErr(String(e)));
    // Load the seeded trip once. Later switches call load() directly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);

  const sendMessage = useCallback(
    async (id: string, message: string) => {
      setBusy(true);
      setErr("");
      try {
        const res = await fetch(`${API_BASE}/v1/chat`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ticket_id: id, message, model, use_agent: true }),
        });
        if (!res.ok) throw new Error(`API ${res.status}`);
        const reader = res.body?.getReader();
        if (reader) {
          while (true) {
            const { done } = await reader.read();
            if (done) break;
          }
        }
        await load(id);
        setDraft("");
      } catch (e) {
        setErr(String(e));
      } finally {
        setBusy(false);
      }
    },
    [load, model],
  );

  const createAndAssess = async () => {
    setBusy(true);
    setErr("");
    try {
      const res = await fetch(`${API_BASE}/v1/tickets`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ origin, destination, when }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(errorDetail(data, res.status));
      const created = data as Trip;
      setTripId(created.id);
      setTrips((prev) => [created, ...prev.filter((trip) => trip.id !== created.id)]);
      await sendMessage(created.id, "Assess disruptions for this trip");
    } catch (e) {
      setErr(String(e));
      setBusy(false);
    }
  };

  const assessOrSend = () => {
    const text = draft.trim() || (selected?.risk === "pending" ? "Assess disruptions for this trip" : "");
    if (!text || busy) return;
    void sendMessage(tripId, text);
  };

  const risk = selected?.risk ?? "pending";

  return (
    <div className="app">
      <aside className="side">
        <div className="brand">
          <h1>Red Alpha</h1>
          <p>U.S. trip disruptions</p>
        </div>
        <div className="side-tickets">
          {trips.map((trip) => (
            <button
              key={trip.id}
              className={`ticket${trip.id === tripId ? " is-on" : ""}`}
              onClick={() => {
                setTripId(trip.id);
                void load(trip.id).catch((e) => setErr(String(e)));
              }}
            >
              <b>
                <span className={`risk-pill ${trip.risk}`}>{trip.risk}</span>
              </b>
              <small>{trip.title}</small>
              <small className="when">
                {trip.travel_date} · {trip.when_text}
              </small>
            </button>
          ))}
        </div>
      </aside>
      <main className="main">
        <form
          className="trip-form"
          onSubmit={(event) => {
            event.preventDefault();
            void createAndAssess();
          }}
        >
          <label>
            Origin
            <input value={origin} onChange={(e) => setOrigin(e.target.value)} placeholder="New York" />
          </label>
          <label>
            Destination
            <input value={destination} onChange={(e) => setDestination(e.target.value)} placeholder="San Francisco" />
          </label>
          <label>
            When
            <input value={when} onChange={(e) => setWhen(e.target.value)} placeholder="tomorrow" />
          </label>
          <button className="primary" type="submit" disabled={busy}>
            {busy ? "Checking…" : "Check trip"}
          </button>
        </form>
        <div className="bar">
          <select value={model} onChange={(e) => setModel(e.target.value)}>
            {models.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
                {item.live ? "" : " · template"}
              </option>
            ))}
          </select>
          <span className="bar-note">Facts come from FAA and weather feeds. The model only writes them up when a key is set.</span>
        </div>
        {err ? <div className="err">{err}</div> : null}
        {selected ? (
          <div className={`risk-banner ${risk}`}>
            <strong>{risk === "pending" ? "Not assessed" : `${risk} risk`}</strong>
            <p>{selected.summary}</p>
          </div>
        ) : null}
        <div className="thread">
          {messages.map((msg, index) => (
            <div className={`bubble ${msg.role}`} key={`${msg.role}-${index}`}>
              {msg.content}
              {msg.citations?.length ? <div className="meta">sources: {msg.citations.join(", ")}</div> : null}
              {msg.tools?.length ? (
                <div className="meta">
                  tools (
                  {[...new Set(msg.tools.map((tool) => tool.tool))].join(", ")}
                  )
                </div>
              ) : null}
            </div>
          ))}
          {busy ? <div className="bubble assistant">Checking FAA status, forecasts, and airport weather…</div> : null}
        </div>
        <div className="composer">
          <textarea
            value={draft}
            placeholder="What if I leave a day later?"
            onChange={(e) => setDraft(e.target.value)}
          />
          <button className="primary" type="button" disabled={busy || (!draft.trim() && risk !== "pending")} onClick={assessOrSend}>
            {busy ? "…" : !draft.trim() && risk === "pending" ? "Assess trip" : "Send"}
          </button>
        </div>
      </main>
      <aside className="rail">
        <h2>Evidence</h2>
        {!selected?.evidence ? (
          <p className="rail-empty">Run an assessment to see FAA events, the forecast, alerts, and flight category.</p>
        ) : (
          <>
            <Source title="FAA airport status" block={selected.evidence.faa}>
              <ul>
                {(selected.evidence.faa?.airports || []).map((row) => (
                  <li key={row.code}>
                    <b>{row.code}</b> {row.events?.length ? row.events.join(", ") : "no active event"}
                    {row.detail ? <span> — {row.detail}</span> : null}
                  </li>
                ))}
              </ul>
            </Source>
            <Source title="Forecast" block={selected.evidence.forecast}>
              <ul>
                {(selected.evidence.forecast?.airports || []).map((row) => (
                  <li key={row.code}>
                    <b>{row.code}</b>{" "}
                    {row.available ? `${row.summary}${row.temperature != null ? `, ${row.temperature}°F` : ""}` : row.reason}
                  </li>
                ))}
              </ul>
            </Source>
            <Source title="NWS alerts" block={selected.evidence.alerts}>
              <ul>
                {(selected.evidence.alerts?.airports || []).map((row) => {
                  const covering = (row.alerts || []).filter((alert) => alert.covers_travel_date !== false);
                  return (
                    <li key={row.code}>
                      <b>{row.code}</b>{" "}
                      {covering.length ? covering.map((alert) => alert.event).join("; ") : "none covering this date"}
                    </li>
                  );
                })}
              </ul>
            </Source>
            <Source title="Flight category" block={selected.evidence.aviation}>
              <ul>
                {(selected.evidence.aviation?.airports || []).map((row) => (
                  <li key={row.code}>
                    <b>{row.code}</b> {row.flight_category}
                  </li>
                ))}
              </ul>
            </Source>
            {selected.evidence.playbooks?.hits?.length ? (
              <section className="evidence-block">
                <h3>Playbooks</h3>
                <ul>
                  {selected.evidence.playbooks.hits.map((hit) => (
                    <li key={hit.source}>{hit.source}</li>
                  ))}
                </ul>
              </section>
            ) : null}
            {selected.evidence.checked_at ? <p className="rail-empty">Checked {selected.evidence.checked_at}</p> : null}
          </>
        )}
      </aside>
    </div>
  );
}
