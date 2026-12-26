const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/$/, "") ?? "";

async function json<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(`${API_BASE}${path}`, init);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json() as Promise<T>;
}

export type CampaignTemplate = {
  id: string;
  label: string;
  short_label: string;
  category: string;
  default_severity: string;
  runbook?: string;
  symptoms: string;
  root_cause: string;
  signal: string;
  resolution_steps?: string[];
};

export type ImpactScope = {
  scope_id: string;
  label: string;
  description: string;
};

export type CampaignSummary = {
  id: string;
  title: string;
  template_id: string;
  severity: string;
  scope_ids?: string[];
  cluster_ids?: string[];
  created_at: string;
  ticket_ids?: string[];
  approval_ids?: string[];
};

export type CampaignDetail = CampaignSummary & {
  tickets?: Record<string, unknown>[];
  error?: string;
};

export type ApprovalRow = {
  id: string;
  status: string;
  ticket_id: string;
  campaign_id?: string;
  change_id?: string;
  title: string;
  summary: string;
  severity: string;
  reasoning?: string;
  requested_at: string;
  decided_at?: string;
  decision_reason?: string;
};

export function fetchCampaignTemplates() {
  return json<CampaignTemplate[]>("/v1/campaigns/templates");
}

export function fetchImpactScopes() {
  return json<ImpactScope[]>("/v1/campaigns/scopes");
}

export function fetchCampaigns() {
  return json<CampaignSummary[]>("/v1/campaigns");
}

export function fetchCampaignDetail(campaignId: string) {
  return json<CampaignDetail>(`/v1/campaigns/${encodeURIComponent(campaignId)}`);
}

export function createCampaign(body: Record<string, unknown>) {
  return json<Record<string, unknown>>("/v1/campaigns", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function reloadTicketsFromServer() {
  return json<{ ok: boolean; count: number }>("/v1/tickets/reload", { method: "POST" });
}

export function fetchTicketList() {
  return json<Record<string, unknown>[]>("/v1/tickets");
}

export function fetchApprovals(status: string) {
  return json<ApprovalRow[]>(`/v1/approvals?status=${encodeURIComponent(status)}`);
}

export function grantApproval(id: string, reason: string) {
  return json<ApprovalRow>(`/v1/approvals/${encodeURIComponent(id)}/grant`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reason }),
  });
}

export function denyApproval(id: string, reason: string) {
  return json<ApprovalRow>(`/v1/approvals/${encodeURIComponent(id)}/deny`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reason }),
  });
}