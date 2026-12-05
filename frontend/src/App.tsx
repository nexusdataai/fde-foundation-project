import { useEffect, useState } from "react";

type Ticket = {
  id: string;
  title: string;
  severity: string;
  status: string;
  assignee: string;
  summary: string;
};
type Msg = {
  role: string;
  content: string;
  model?: string | null;
  citations?: string[];
  tools?: { tool: string }[];
};
type Model = { id: string; label: string; live: boolean };

const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/$/, "") ?? "";
const api = (path: string, init?: RequestInit) => fetch(`${API_BASE}${path}`, init).then((r) => r.json());

export function App() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [models, setModels] = useState<Model[]>([]);
  const [ticketId, setTicketId] = useState("INC-1042");
  const [model, setModel] = useState("claude");
  const [compare, setCompare] = useState(false);
  const [useAgent, setUseAgent] = useState(true);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [draft, setDraft] = useState("What should I do in the first five minutes?");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [health, setHealth] = useState<unknown>(null);

  const load = async (id = ticketId) => {
    const [t, m, msgs, h] = await Promise.all([
      api("/v1/tickets"),
      api("/v1/models"),
      api(`/v1/tickets/${id}/messages`),
      api("/health"),
    ]);
    setTickets(t);
    setModels(m);
    setMessages(msgs);
    setHealth(h);
  };

  useEffect(() => {
    void load().catch((e) => setErr(String(e)));
  }, []);

  const send = async () => {
    setBusy(true);
    setErr("");
    try {
      const res = await fetch(`${API_BASE}/v1/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ticket_id: ticketId,
          message: draft,
          model,
          compare,
          use_agent: useAgent,
        }),
      });
      if (!res.ok) throw new Error(`API ${res.status}`);
      const reader = res.body?.getReader();
      const dec = new TextDecoder();
      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          dec.decode(value, { stream: true });
        }
      }
      await load(ticketId);
    } catch (e) {
      setErr(String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="app">
      <aside className="side">
        <div className="brand">
          <h1>Incident Copilot</h1>
          <p>Foundation · Chapter 3</p>
        </div>
        {tickets.map((t) => (
          <button
            key={t.id}
            className={`ticket${t.id === ticketId ? " is-on" : ""}`}
            onClick={() => {
              setTicketId(t.id);
              void load(t.id);
            }}
          >
            <b>
              {t.id} · {t.severity}
            </b>
            <small>{t.title}</small>
          </button>
        ))}
      </aside>
      <main className="main">
        <div className="bar">
          <select value={model} onChange={(e) => setModel(e.target.value)}>
            {models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
                {m.live ? "" : " · mock"}
              </option>
            ))}
          </select>
          <label>
            <input type="checkbox" checked={useAgent} onChange={(e) => setUseAgent(e.target.checked)} /> agent (Pydantic AI)
          </label>
          <label>
            <input type="checkbox" checked={compare} onChange={(e) => setCompare(e.target.checked)} /> compare both
          </label>
        </div>
        {err ? <div className="err">{err}</div> : null}
        <div className="thread">
          {messages.map((m, i) => (
            <div className={`bubble ${m.role}`} key={i}>
              {m.content}
              {m.citations?.length ? (
                <div className="meta">citations: {m.citations.join(", ")}</div>
              ) : null}
              {m.tools?.length ? (
                <div className="meta">tools: {m.tools.map((t) => t.tool).join(", ")}</div>
              ) : null}
              <div className="meta">{m.model || m.role}</div>
            </div>
          ))}
        </div>
        <div className="composer">
          <textarea value={draft} onChange={(e) => setDraft(e.target.value)} />
          <button className="primary" type="button" disabled={busy} onClick={() => void send()}>
            {busy ? "…" : "Send"}
          </button>
        </div>
      </main>
      <aside className="rail">
        <h2>Health</h2>
        <pre>{JSON.stringify(health, null, 2)}</pre>
      </aside>
    </div>
  );
}