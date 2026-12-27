import { useCallback, useEffect, useState } from "react";

import type { KnowledgeTabId } from "./knowledgeConfig";
import { KnowledgeIndexTab } from "./knowledge/KnowledgeIndexTab";
import { KnowledgeOptimizationTab } from "./knowledge/KnowledgeOptimizationTab";
import { KnowledgePgVectorTab } from "./knowledge/KnowledgePgVectorTab";
import { KnowledgeQueryTab } from "./knowledge/KnowledgeQueryTab";

type IndexPayload = {
  store?: string;
  store_reason?: string | null;
  documents?: {
    source: string;
    chunks: number;
    avg_char_len?: number;
    max_char_len?: number;
  }[];
  total_chunks?: number;
  rag_settings?: { chunk_max_chars: number; chunk_overlap_chars: number; retrieve_top_k: number };
};

type SettingsPayload = {
  effective?: { chunk_max_chars: number; chunk_overlap_chars: number; retrieve_top_k: number };
  presets?: Record<string, { chunk_max_chars: number }>;
};

const apiJson = (apiBase: string, path: string, init?: RequestInit) =>
  fetch(`${apiBase}${path}`, init).then((r) => r.json());

export function KnowledgePanel({
  tab,
  apiBase,
  ticketId,
  ticketTitle,
}: {
  tab: KnowledgeTabId;
  apiBase: string;
  ticketId: string;
  ticketTitle?: string;
}) {
  const [index, setIndex] = useState<IndexPayload | null>(null);
  const [settings, setSettings] = useState<SettingsPayload | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    const [idx, rag] = await Promise.all([
      apiJson(apiBase, "/v1/knowledge/index"),
      apiJson(apiBase, "/v1/knowledge/settings"),
    ]);
    setIndex(idx);
    setSettings(rag);
  }, [apiBase]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const reindex = useCallback(async () => {
    setBusy(true);
    try {
      const out = await apiJson(apiBase, "/v1/knowledge/reindex", { method: "POST" });
      setIndex(out);
      await refresh();
    } finally {
      setBusy(false);
    }
  }, [apiBase, refresh]);

  const applySettings = useCallback(
    async (settings: { chunk_max_chars: number; chunk_overlap_chars: number; retrieve_top_k: number }) => {
      setBusy(true);
      try {
        await apiJson(apiBase, "/v1/knowledge/settings", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(settings),
        });
        await apiJson(apiBase, "/v1/knowledge/reindex", { method: "POST" });
        await refresh();
      } finally {
        setBusy(false);
      }
    },
    [apiBase, refresh],
  );

  const documents = index?.documents ?? [];
  const ragSettings = settings?.effective ?? index?.rag_settings;

  return (
    <div className="nx-tools-shell">
      <div className="nx-tools-content">
        {tab === "document-index" ? (
          <KnowledgeIndexTab
            apiBase={apiBase}
            store={index?.store}
            storeReason={index?.store_reason}
            totalChunks={index?.total_chunks ?? 0}
            documents={documents}
            ragSettings={ragSettings}
            busy={busy}
            onReindex={reindex}
            onRefresh={refresh}
          />
        ) : null}
        {tab === "query" ? (
          <KnowledgeQueryTab apiBase={apiBase} ticketId={ticketId} ticketTitle={ticketTitle} />
        ) : null}
        {tab === "pgvector" ? (
          <KnowledgePgVectorTab apiBase={apiBase} busy={busy} onReindex={reindex} />
        ) : null}
        {tab === "optimization" ? (
          <KnowledgeOptimizationTab
            apiBase={apiBase}
            ticketId={ticketId}
            effectiveSettings={ragSettings}
            busy={busy}
            onApplySettings={applySettings}
          />
        ) : null}
      </div>
    </div>
  );
}