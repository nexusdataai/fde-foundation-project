export type Ticket = {
  id: string;
  title: string;
  severity: string;
  status: string;
  assignee: string;
  summary: string;
  kind?: string;
  category?: string;
  runbook?: string;
};

export type Msg = {
  role: string;
  content: string;
  model?: string | null;
  citations?: string[];
  tools?: { tool: string; connection?: string }[];
};

export type Model = { id: string; label: string; live: boolean };

export type Health = {
  chapter?: number;
  orchestration?: string;
  rag_store?: string;
  pgvector?: boolean;
  runbooks?: number;
  tool_connectors?: string[];
};

export type NavView = "incidents" | "copilot" | "knowledge" | "diagnostics";