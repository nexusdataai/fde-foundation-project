import { PromptEditor } from "./PromptEditor";

export function AgentInstructionsPanel({
  apiBase,
  ticketId,
  draftMessage,
  onSavedAndRerun,
}: {
  apiBase: string;
  ticketId: string;
  draftMessage: string;
  onSavedAndRerun?: () => void;
}) {
  return (
    <div className="nx-panel-scroll nx-agent-instructions">
      <PromptEditor
        apiBase={apiBase}
        ticketId={ticketId}
        draftMessage={draftMessage}
        layout="page"
        onSavedAndRerun={onSavedAndRerun}
      />
    </div>
  );
}