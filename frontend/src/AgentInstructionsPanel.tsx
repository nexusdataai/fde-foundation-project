import type { InstructionsTabId } from "./instructionsConfig";
import { InstructionsRagBridgeTab } from "./InstructionsRagBridgeTab";
import { PromptEditor } from "./PromptEditor";

export function AgentInstructionsPanel({
  tab,
  apiBase,
  ticketId,
  draftMessage,
  chapter,
  onSavedAndRerun,
}: {
  tab: InstructionsTabId;
  apiBase: string;
  ticketId: string;
  draftMessage: string;
  chapter: number;
  onSavedAndRerun?: () => void;
}) {
  return (
    <div className="nx-panel-scroll nx-agent-instructions">
      {tab === "editor" ? (
        <PromptEditor
          apiBase={apiBase}
          ticketId={ticketId}
          draftMessage={draftMessage}
          chapter={chapter}
          layout="page"
          onSavedAndRerun={onSavedAndRerun}
        />
      ) : (
        <InstructionsRagBridgeTab
          apiBase={apiBase}
          ticketId={ticketId}
          draftMessage={draftMessage}
          chapter={chapter}
        />
      )}
    </div>
  );
}