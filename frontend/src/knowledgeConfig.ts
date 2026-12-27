export const KNOWLEDGE_PAGE_DESCRIPTION =
  "Runbook RAG for Incident Copilot — inspect the document index, run retrieval queries, and compare chunk presets before reindexing the live vector store.";

export type KnowledgeTabId = "document-index" | "query" | "optimization" | "pgvector";

export type KnowledgeTabConfig = {
  id: KnowledgeTabId;
  label: string;
};

export const KNOWLEDGE_TABS: KnowledgeTabConfig[] = [
  { id: "document-index", label: "Document index" },
  { id: "query", label: "Query" },
  { id: "optimization", label: "Optimization" },
  { id: "pgvector", label: "PG vector" },
];

export function defaultKnowledgeTab(): KnowledgeTabId {
  return "document-index";
}