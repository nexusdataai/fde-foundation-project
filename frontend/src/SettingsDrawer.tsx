import { useEffect } from "react";

import { CopilotRuntimeSettings } from "./CopilotRuntimeSettings";
import { LlmSettingsPanel } from "./LlmSettingsModal";
import type { Model } from "./types";

export function SettingsDrawer({
  open,
  onClose,
  apiBase,
  onRefresh,
  models,
  model,
  onModelChange,
  compare,
  onCompareChange,
  showAgent,
  useAgent,
  onUseAgentChange,
  showToolConnectors,
  toolConnection,
  onToolConnectionChange,
}: {
  open: boolean;
  onClose: () => void;
  apiBase: string;
  onRefresh: () => void;
  models: Model[];
  model: string;
  onModelChange: (id: string) => void;
  compare: boolean;
  onCompareChange: (v: boolean) => void;
  showAgent: boolean;
  useAgent: boolean;
  onUseAgentChange: (v: boolean) => void;
  showToolConnectors: boolean;
  toolConnection: "api" | "mcp";
  onToolConnectionChange: (v: "api" | "mcp") => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="nx-drawer-backdrop" role="presentation" onClick={onClose}>
      <aside
        className="nx-drawer nx-drawer--narrow"
        role="dialog"
        aria-labelledby="nx-settings-title"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="nx-drawer-top">
          <div>
            <p className="nx-drawer-eyebrow">Workspace</p>
            <h2 id="nx-settings-title">Settings</h2>
            <p className="nx-drawer-sub">Models and API keys for this lab session.</p>
          </div>
          <button type="button" className="nx-btn nx-btn--ghost" onClick={onClose}>
            Close
          </button>
        </header>
        <div className="nx-drawer-body nx-drawer-body--solo">
          <div className="nx-drawer-panel nx-drawer-panel--solo">
            <div className="nx-drawer-panel__inner">
              <CopilotRuntimeSettings
                models={models}
                model={model}
                onModelChange={onModelChange}
                compare={compare}
                onCompareChange={onCompareChange}
                showAgent={showAgent}
                useAgent={useAgent}
                onUseAgentChange={onUseAgentChange}
                showToolConnectors={showToolConnectors}
                toolConnection={toolConnection}
                onToolConnectionChange={onToolConnectionChange}
              />
              <hr className="nx-drawer-divider" />
              <LlmSettingsPanel
                apiBase={apiBase}
                onSaved={() => {
                  onRefresh();
                }}
              />
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}