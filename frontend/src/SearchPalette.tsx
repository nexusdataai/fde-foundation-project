import { useCallback, useEffect, useRef, useState } from "react";

import { fetchSearch, type SearchHit } from "./searchApi";

const KIND_LABEL: Record<string, string> = {
  incident: "Incident",
  page: "Page",
  campaign: "Campaign",
  runbook: "Runbook",
  approval: "Approval",
};

export function SearchPalette({
  open,
  onClose,
  onSelect,
}: {
  open: boolean;
  chapter: number;
  onClose: () => void;
  onSelect: (hit: SearchHit) => void;
}) {
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const runSearch = useCallback(
    async (q: string) => {
      setBusy(true);
      setErr("");
      try {
        const res = await fetchSearch(q);
        setHits(res.hits);
        setActive(0);
      } catch (e) {
        setErr(String(e));
        setHits([]);
      } finally {
        setBusy(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setHits([]);
    setErr("");
    setActive(0);
    const t = window.setTimeout(() => inputRef.current?.focus(), 0);
    void runSearch("");
    return () => window.clearTimeout(t);
  }, [open, runSearch]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      void runSearch(query);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [query, open, runSearch]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setActive((i) => Math.min(i + 1, Math.max(0, hits.length - 1)));
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setActive((i) => Math.max(i - 1, 0));
      }
      if (e.key === "Enter" && hits[active]) {
        e.preventDefault();
        onSelect(hits[active]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, hits, active, onClose, onSelect]);

  if (!open) return null;

  return (
    <div className="nx-search-backdrop" role="presentation" onClick={onClose}>
      <div
        className="nx-search-palette"
        role="dialog"
        aria-label="Search workspace"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="nx-search-palette__input-wrap">
          <span className="nx-search-palette__icon" aria-hidden>
            ⌕
          </span>
          <input
            ref={inputRef}
            type="search"
            className="nx-search-palette__input"
            placeholder="Search incidents, pages, runbooks…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              e.stopPropagation();
              const hit = hits[active];
              if (hit) onSelect(hit);
            }}
            autoComplete="off"
            spellCheck={false}
          />
          <kbd className="nx-search-palette__hint">Esc</kbd>
        </div>
        {err ? <p className="nx-search-palette__err">{err}</p> : null}
        <ul className="nx-search-palette__list" role="listbox">
          {busy && hits.length === 0 ? (
            <li className="nx-search-palette__empty">Indexing…</li>
          ) : null}
          {!busy && hits.length === 0 ? (
            <li className="nx-search-palette__empty">No matches — try an incident ID or keyword.</li>
          ) : null}
          {hits.map((hit, i) => (
            <li key={`${hit.kind}-${hit.id}`}>
              <button
                type="button"
                role="option"
                aria-selected={i === active}
                className={`nx-search-hit${i === active ? " is-active" : ""}`}
                onMouseEnter={() => setActive(i)}
                onClick={() => onSelect(hit)}
              >
                <span className="nx-search-hit__kind">{KIND_LABEL[hit.kind] ?? hit.kind}</span>
                <span className="nx-search-hit__title">{hit.title}</span>
                {hit.subtitle ? <span className="nx-search-hit__sub">{hit.subtitle}</span> : null}
                <span className="nx-search-hit__id nx-table-mono">{hit.id}</span>
              </button>
            </li>
          ))}
        </ul>
        <p className="nx-search-palette__foot">
          Local index — tickets, campaigns, runbooks, and nav. No external search service.
        </p>
      </div>
    </div>
  );
}