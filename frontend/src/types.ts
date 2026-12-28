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
  cluster?: string;
  impact_scope?: string;
  campaign_id?: string;
  source?: string;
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
  git_ref?: string;
  postgres?: boolean;
  redis?: boolean;
  models?: { id: string; label: string; live: boolean }[];
  logfire?: boolean;
};

export type NavView =
  | "cockpit"
  | "incidents"
  | "copilot"
  | "utilities"
  | "tools"
  | "instructions"
  | "knowledge"
  | "diagnostics"
  | "campaigns"
  | "approvals";

export type TicketActivity = {
  id: string;
  at: string;
  kind: "system" | "operator" | "copilot";
  title: string;
  detail?: string;
  model?: string | null;
};