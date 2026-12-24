import type { Ref } from "react";

import type { Msg, Model } from "./types";

export function CopilotChat({
  ticketId,
  models,
  model,
  onModelChange,
  showAgent,
  useAgent,
  onUseAgentChange,
  showToolConnectors,
  toolConnection,
  onToolConnectionChange,
  compare,
  onCompareChange,
  messages,
  draft,
  onDraftChange,
  busy,
  err,
  onSend,
  threadRef,
  variant = "main",
  onCollapse,
}: {
  ticketId: string;
  models: Model[];
  model: string;
  onModelChange: (id: string) => void;
  showAgent: boolean;
  useAgent: boolean;
  onUseAgentChange: (v: boolean) => void;
  showToolConnectors: boolean;
  toolConnection: "api" | "mcp";
  onToolConnectionChange: (v: "api" | "mcp") => void;
  compare: boolean;
  onCompareChange: (v: boolean) => void;
  messages: Msg[];
  draft: string;
  onDraftChange: (v: string) => void;
  busy: boolean;
  err: string;
  onSend: () => void;
  threadRef: Ref<HTMLDivElement>;
  variant?: "main" | "dock";
  onCollapse?: () => void;
}) {
  const isDock = variant === "dock";

  return (
    <div className={`nx-copilot-chat${isDock ? " nx-copilot-chat--dock" : ""}`}>
      <header className="nx-copilot-chat-head">
        <div>
          <p className="nx-assistant-eyebrow">{isDock ? "Nexus assistant" : "Copilot"}</p>
          <h2 className="nx-assistant-title">
            {ticketId}
            <span className="nx-assistant-online" aria-label="Online" />
          </h2>
        </div>
        {isDock && onCollapse ? (
          <button type="button" className="nx-btn nx-btn--ghost nx-btn--sm" onClick={onCollapse} aria-label="Collapse">
            ×
          </button>
        ) : null}
      </header>

      <div className="nx-toolbar nx-toolbar--compact">
        <label className="nx-field nx-field--grow">
          <span className="nx-field-label">Model</span>
          <select className="nx-select" value={model} onChange={(e) => onModelChange(e.target.value)}>
            {models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
                {m.live ? "" : " · mock"}
              </option>
            ))}
          </select>
        </label>
        {showAgent ? (
          <label className="nx-check">
            <input type="checkbox" checked={useAgent} onChange={(e) => onUseAgentChange(e.target.checked)} />
            <span>Agent</span>
          </label>
        ) : null}
        {showToolConnectors && useAgent ? (
          <label className="nx-field">
            <span className="nx-field-label">Tools</span>
            <select
              className="nx-select"
              value={toolConnection}
              onChange={(e) => onToolConnectionChange(e.target.value as "api" | "mcp")}
            >
              <option value="api">HTTP</option>
              <option value="mcp">MCP</option>
            </select>
          </label>
        ) : null}
        <label className="nx-check">
          <input type="checkbox" checked={compare} onChange={(e) => onCompareChange(e.target.checked)} />
          <span>Compare</span>
        </label>
      </div>

      {err ? <div className="nx-alert nx-alert--error">{err}</div> : null}

      <div className="nx-thread" ref={threadRef}>
        {messages.length === 0 ? (
          <div className="nx-empty-thread">
            <h2>Ask about this incident</h2>
            <p>
              Grounded answers use ticket <strong>{ticketId}</strong> and chapter prompt policy. Try: first five minutes,
              root cause, or rollback vs investigate.
            </p>
          </div>
        ) : null}
        {messages.map((m, i) => (
          <div className={`nx-bubble nx-bubble--${m.role}`} key={i}>
            <div className="nx-bubble-body">{m.content}</div>
            {m.citations?.length ? (
              <div className="nx-bubble-meta">Citations: {m.citations.join(", ")}</div>
            ) : null}
            {m.tools?.length ? (
              <div className="nx-bubble-meta">
                Tools: {m.tools.map((t) => `${t.tool}${t.connection ? `·${t.connection}` : ""}`).join(", ")}
              </div>
            ) : null}
            <div className="nx-bubble-meta">{m.model || m.role}</div>
          </div>
        ))}
      </div>

      <div className="nx-composer">
        <textarea
          className="nx-composer-input"
          value={draft}
          onChange={(e) => onDraftChange(e.target.value)}
          placeholder="Ask Nexus about this incident…"
          rows={isDock ? 2 : 3}
        />
        <button type="button" className="nx-btn nx-btn--primary nx-composer-send" disabled={busy} onClick={onSend}>
          {busy ? "…" : "Send"}
        </button>
      </div>
    </div>
  );
}