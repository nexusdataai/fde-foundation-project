export const INSTRUCTIONS_PAGE_DESCRIPTION =
  "Tune the five-block incident agent prompt (A–E). Chapter 2 keeps this policy and adds runbook RAG on the user turn — Copilot system message still reflects your saved blocks.";

export type InstructionsTabId = "editor" | "rag-bridge";

export type InstructionsTabConfig = {
  id: InstructionsTabId;
  label: string;
};

export const INSTRUCTIONS_TABS: InstructionsTabConfig[] = [
  { id: "editor", label: "Instruction tuning" },
  { id: "rag-bridge", label: "Ch1 → Ch2 (RAG)" },
];

export function defaultInstructionsTab(): InstructionsTabId {
  return "editor";
}