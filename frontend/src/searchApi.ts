const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/$/, "") ?? "";

export type SearchHit = {
  kind: string;
  id: string;
  title: string;
  subtitle?: string;
  nav?: string;
  ticket_id?: string;
  tools_tab?: string;
};

export type SearchResponse = {
  query: string;
  hits: SearchHit[];
  count?: number;
  indexed_at?: string;
};

export async function fetchSearch(query: string, limit = 20): Promise<SearchResponse> {
  const params = new URLSearchParams({ q: query, limit: String(limit) });
  const r = await fetch(`${API_BASE}/v1/search?${params}`);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json() as Promise<SearchResponse>;
}