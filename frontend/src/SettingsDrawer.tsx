import { useEffect, useState } from "react";

import { LlmSettingsPanel } from "./LlmSettingsModal";
import { PromptEditor } from "./PromptEditor";

export type SettingsSection = "instructions" | "models";

export function SettingsDrawer({
  open,
  onClose,
  section,
  onSectionChange,
  showInstructions,
  apiBase,
  ticketId,
  draftMessage,
  onRefresh,
  onSavedAndRerun,
}: {
  open: boolean;
  onClose: () => void;
  section: SettingsSection;
  onSectionChange: (s: SettingsSection) => void;
  showInstructions: boolean;
  apiBase: string;
  ticketId: string;
  draftMessage: string;
  onRefresh: () => void;
  onSavedAndRerun?: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (open && !showInstructions && section === "instructions") {
      onSectionChange("models");
    }
  }, [open, showInstructions, section, onSectionChange]);

  if (!open) return null;

  const nav: { id: SettingsSection; label: string; detail: string }[] = [
    ...(showInstructions
      ? [{ id: "instructions" as const, label: "Agent instructions", detail: "Role, context, behavior blocks" }]
      : []),
    { id: "models", label: "Models & API", detail: "Anthropic, OpenAI keys and model IDs" },
  ];

  return (
    <div className="nx-drawer-backdrop" role="presentation" onClick={onClose}>
      <aside
        className="nx-drawer"
        role="dialog"
        aria-labelledby="nx-settings-title"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="nx-drawer-top">
          <div>
            <p className="nx-drawer-eyebrow">Workspace</p>
            <h2 id="nx-settings-title">Settings</h2>
            <p className="nx-drawer-sub">Copilot configuration for this lab session.</p>
          </div>
          <button type="button" className="nx-btn nx-btn--ghost" onClick={onClose}>
            Close
          </button>
        </header>
        <div className="nx-drawer-body">
          <nav className="nx-drawer-nav" aria-label="Settings sections">
            {nav.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`nx-drawer-nav-item${section === item.id ? " is-active" : ""}`}
                onClick={() => onSectionChange(item.id)}
              >
                <span className="nx-drawer-nav-label">{item.label}</span>
                <span className="nx-drawer-nav-detail">{item.detail}</span>
              </button>
            ))}
          </nav>
          <div className="nx-drawer-panel">
            {section === "instructions" && showInstructions ? (
              <PromptEditor
                apiBase={apiBase}
                ticketId={ticketId}
                draftMessage={draftMessage}
                layout="modal"
                onSavedAndRerun={onSavedAndRerun}
              />
            ) : (
              <LlmSettingsPanel
                apiBase={apiBase}
                onSaved={() => {
                  onRefresh();
                }}
              />
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}