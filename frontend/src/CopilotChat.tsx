import { useEffect, useRef, type FormEvent, type KeyboardEvent, type Ref } from "react";

import { INCIDENT_PROMPT_GROUPS, QUICK_PROMPTS } from "./incidentPrompts";
import { NexusLogoMark } from "./NexusLogo";
import type { Msg, Ticket } from "./types";

function isUserMessage(m: Msg) {
  return m.role === "user";
}

export function CopilotChat({
  ticketId,
  messages,
  draft,
  onDraftChange,
  busy,
  err,
  onSend,
  onSendPrompt,
  modelLabel,
  threadRef,
  variant = "main",
  ticket,
  dockLayout = "docked",
  onToggleDockLayout,
  onCollapse,
}: {
  ticketId: string;
  messages: Msg[];
  draft: string;
  onDraftChange: (v: string) => void;
  busy: boolean;
  err: string;
  onSend: () => void;
  onSendPrompt?: (text: string) => void;
  modelLabel?: string;
  threadRef: Ref<HTMLDivElement>;
  variant?: "main" | "dock" | "workspace";
  ticket?: Ticket;
  dockLayout?: "docked" | "fullscreen";
  onToggleDockLayout?: () => void;
  onCollapse?: () => void;
}) {
  const isDock = variant === "dock";
  const isWorkspace = variant === "workspace";
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const dockComposerRef = useRef<HTMLTextAreaElement>(null);
  const hasThread = messages.length > 0;

  useEffect(() => {
    if (isWorkspace) composerRef.current?.focus();
  }, [isWorkspace, ticketId]);

  const submitPrompt = (text: string) => {
    onDraftChange(text);
    if (onSendPrompt) {
      void onSendPrompt(text);
      return;
    }
    composerRef.current?.focus();
  };

  const onComposerKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      onSend();
    }
  };

  const onComposerSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!busy && draft.trim()) onSend();
  };

  const dockBubbles = messages.map((m, i) => (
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
      {m.model ? <div className="nx-bubble-meta">{m.model}</div> : null}
    </div>
  ));

  if (isWorkspace) {
    return (
      <div className="nx-copilot-chat nx-copilot-chat--workspace">
        {hasThread ? (
          <div className="nx-copilot-workspace-bar">
            <span className="nx-copilot-workspace-bar__status">
              <span className="nx-copilot-workspace-bar__dot" aria-hidden />
              {busy ? "Copilot is responding…" : "Grounded on ticket "}
              {!busy ? <strong>{ticketId}</strong> : null}
            </span>
          </div>
        ) : null}

        {err ? <div className="nx-alert nx-alert--error nx-reasoning-alert">{err}</div> : null}

        <div className="nx-reasoning-scroll" ref={threadRef}>
          <div className="nx-reasoning-inner">
            {!hasThread ? (
              <div className="nx-reasoning-hero">
                <NexusLogoMark className="nx-reasoning-logo" />
                <h2 className="nx-reasoning-title">Ask about this incident</h2>
                <p className="nx-reasoning-lede">
                  Ticket context, chapter prompt policy{ticket?.runbook ? ", and runbook retrieval" : ""} ground each
                  answer. Pick a starter question or type your own below — same flow as Ontology Copilot.
                </p>
                <div className="nx-reasoning-groups">
                  {INCIDENT_PROMPT_GROUPS.map((group) => (
                    <section key={group.title} className="nx-reasoning-group">
                      <h3 className="nx-reasoning-group-title">{group.title}</h3>
                      <div className="nx-reasoning-group-cards">
                        {group.questions.map((q) => (
                          <button
                            key={q}
                            type="button"
                            className="nx-reasoning-card"
                            disabled={busy}
                            onClick={() => submitPrompt(q)}
                          >
                            <span>{q}</span>
                            <span className="nx-reasoning-card-icon" aria-hidden>
                              ↗
                            </span>
                          </button>
                        ))}
                      </div>
                    </section>
                  ))}
                </div>
              </div>
            ) : (
              <ul className="nx-copilot-workspace-thread">
                {messages.map((m, i) =>
                  isUserMessage(m) ? (
                    <li key={i} className="nx-copilot-workspace-msg nx-copilot-workspace-msg--user">
                      <p className="nx-copilot-workspace-msg__body">{m.content}</p>
                    </li>
                  ) : (
                    <li key={i} className="nx-copilot-workspace-msg nx-copilot-workspace-msg--assistant">
                      <NexusLogoMark className="nx-copilot-workspace-msg__avatar" />
                      <div className="nx-copilot-workspace-msg__content">
                        <p className="nx-copilot-workspace-msg__body">{m.content}</p>
                        {m.citations?.length ? (
                          <p className="nx-copilot-workspace-msg__meta">Citations: {m.citations.join(", ")}</p>
                        ) : null}
                        {m.tools?.length ? (
                          <p className="nx-copilot-workspace-msg__meta">
                            Tools:{" "}
                            {m.tools.map((t) => `${t.tool}${t.connection ? `·${t.connection}` : ""}`).join(", ")}
                          </p>
                        ) : null}
                        {m.model ? <p className="nx-copilot-workspace-msg__meta">{m.model}</p> : null}
                      </div>
                    </li>
                  ),
                )}
              </ul>
            )}
          </div>
        </div>

        <div className="nx-reasoning-composer-wrap">
          {hasThread ? (
            <div className="nx-reasoning-quick">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  className="nx-reasoning-quick__chip"
                  disabled={busy}
                  onClick={() => submitPrompt(q)}
                >
                  {q.length > 48 ? `${q.slice(0, 48)}…` : q}
                </button>
              ))}
            </div>
          ) : null}
          <form className="nx-reasoning-composer-form" onSubmit={onComposerSubmit}>
            {modelLabel ? (
              <p className="nx-reasoning-model">
                <span className="nx-reasoning-model__label">Copilot LLM</span>
                <span className="nx-reasoning-model__value">{modelLabel}</span>
                <span className="nx-reasoning-model__ticket">· {ticketId}</span>
              </p>
            ) : null}
            <div className="nx-reasoning-composer">
              <textarea
                ref={composerRef}
                className="nx-reasoning-input"
                value={draft}
                onChange={(e) => onDraftChange(e.target.value)}
                onKeyDown={onComposerKeyDown}
                placeholder="Ask about this incident…"
                rows={1}
                aria-label="Message"
              />
              <button
                type="submit"
                className="nx-reasoning-send"
                disabled={busy || !draft.trim()}
                aria-label="Send"
              >
                {busy ? "…" : "↑"}
              </button>
            </div>
            <p className="nx-reasoning-composer-hint">
              Enter to send · Shift + Enter for a new line. Answers are generated by AI — verify before acting on them.
            </p>
          </form>
        </div>
      </div>
    );
  }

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
        {isDock ? (
          <div className="nx-assistant-head-actions">
            {onToggleDockLayout ? (
              <button
                type="button"
                className="nx-btn nx-btn--ghost nx-btn--sm"
                onClick={onToggleDockLayout}
                aria-label={dockLayout === "fullscreen" ? "Exit full screen" : "Full screen"}
              >
                {dockLayout === "fullscreen" ? "Exit full screen" : "Full screen"}
              </button>
            ) : null}
            {onCollapse ? (
              <button type="button" className="nx-btn nx-btn--ghost nx-btn--sm" onClick={onCollapse} aria-label="Close assistant">
                Close
              </button>
            ) : null}
          </div>
        ) : null}
      </header>

      {err ? <div className="nx-alert nx-alert--error">{err}</div> : null}

      <div className="nx-thread" ref={threadRef}>
        {messages.length === 0 ? (
          <div className="nx-empty-thread">
            <h2>Ask about this incident</h2>
            <p>
              Grounded answers use ticket <strong>{ticketId}</strong>. Use Settings for model options or Utilities → Model compare
              options.
            </p>
          </div>
        ) : null}
        {dockBubbles}
      </div>

      <div className="nx-composer nx-composer--dock">
        <textarea
          ref={dockComposerRef}
          className="nx-composer-input"
          value={draft}
          onChange={(e) => onDraftChange(e.target.value)}
          onKeyDown={onComposerKeyDown}
          placeholder="Ask Nexus about this incident…"
          rows={2}
        />
        <button type="button" className="nx-btn nx-btn--primary nx-composer-send" disabled={busy || !draft.trim()} onClick={onSend}>
          {busy ? "…" : "Send"}
        </button>
      </div>
    </div>
  );
}