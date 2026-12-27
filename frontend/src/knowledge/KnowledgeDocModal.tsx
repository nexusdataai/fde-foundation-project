import { useEffect } from "react";

export function KnowledgeDocModal({
  source,
  content,
  charLen,
  loading,
  onClose,
}: {
  source: string | null;
  content: string | null;
  charLen?: number;
  loading: boolean;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!source) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [source, onClose]);

  if (!source) return null;

  return (
    <div className="nx-knowledge-modal-backdrop" role="presentation" onClick={onClose}>
      <dialog
        open
        className="nx-knowledge-modal"
        aria-labelledby="nx-knowledge-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="nx-knowledge-modal__head">
          <div>
            <h2 id="nx-knowledge-modal-title" className="nx-knowledge-modal__title">
              {source}
            </h2>
            {charLen != null ? (
              <p className="nx-knowledge-modal__meta">{charLen.toLocaleString()} characters · source file</p>
            ) : null}
          </div>
          <button type="button" className="nx-knowledge-modal__close" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </header>
        <div className="nx-knowledge-modal__body">
          {loading ? (
            <p className="nx-empty-copy">Loading document…</p>
          ) : (
            <pre className="nx-knowledge-modal__pre">{content ?? "(empty)"}</pre>
          )}
        </div>
      </dialog>
    </div>
  );
}