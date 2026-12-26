import type { Model } from "./types";

/** Default model, compare-on-send, and agent options (lives in Settings, not Tools). */
export function CopilotRuntimeSettings({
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
  return (
    <div className="nx-copilot-runtime-settings">
      <h3 className="nx-drawer-section-title">Copilot runtime</h3>
      <p className="nx-tools-desc">Default model and behavior for Copilot and Ask Nexus.</p>
      <label className="llm-label">
        Chat model
        <select className="nx-select nx-select--block" value={model} onChange={(e) => onModelChange(e.target.value)}>
          {models.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
              {m.live ? "" : " · mock"}
            </option>
          ))}
        </select>
      </label>
      <label className="nx-tools-check">
        <input type="checkbox" checked={compare} onChange={(e) => onCompareChange(e.target.checked)} />
        <span>Compare Claude and OpenAI on each Copilot send</span>
      </label>
      {showAgent ? (
        <>
          <label className="nx-tools-check">
            <input type="checkbox" checked={useAgent} onChange={(e) => onUseAgentChange(e.target.checked)} />
            <span>Use agent orchestration (Chapter 2+)</span>
          </label>
          {showToolConnectors && useAgent ? (
            <label className="llm-label">
              Tool connection
              <select
                className="nx-select nx-select--block"
                value={toolConnection}
                onChange={(e) => onToolConnectionChange(e.target.value as "api" | "mcp")}
              >
                <option value="api">HTTP connectors</option>
                <option value="mcp">MCP</option>
              </select>
            </label>
          ) : null}
        </>
      ) : null}
    </div>
  );
}