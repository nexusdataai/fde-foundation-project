import { useEffect, useState } from "react";

import { PROMPT_INSTRUCTION_SAMPLES, type PromptSamplePack } from "./promptInstructionSamples";

export function PromptSampleDialog({
  open,
  onClose,
  onApply,
  busy,
}: {
  open: boolean;
  onClose: () => void;
  onApply: (pack: PromptSamplePack) => void;
  busy?: boolean;
}) {
  const [picked, setPicked] = useState<string>(PROMPT_INSTRUCTION_SAMPLES[0]?.id ?? "");

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const selected = PROMPT_INSTRUCTION_SAMPLES.find((s) => s.id === picked);

  return (
    <div className="nx-dialog-backdrop" role="presentation" onClick={onClose}>
      <div
        className="nx-dialog nx-dialog--prompt-samples"
        role="dialog"
        aria-labelledby="prompt-samples-title"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="nx-dialog__head">
          <h2 id="prompt-samples-title">Load sample instructions</h2>
          <p className="nx-dialog__sub">
            Alternate Chapter 1 packs for blocks <strong>A</strong>, <strong>C</strong>, <strong>D</strong>, and{" "}
            <strong>E</strong>. Task context (<strong>B</strong>) stays tied to the selected ticket.
          </p>
          <button type="button" className="nx-btn nx-btn--ghost nx-dialog__close" onClick={onClose}>
            Close
          </button>
        </header>
        <div className="nx-dialog__body">
          <ul className="nx-prompt-sample-list">
            {PROMPT_INSTRUCTION_SAMPLES.map((sample) => (
              <li key={sample.id}>
                <button
                  type="button"
                  className={`nx-prompt-sample-card${picked === sample.id ? " is-selected" : ""}`}
                  onClick={() => setPicked(sample.id)}
                  aria-pressed={picked === sample.id}
                >
                  <span className="nx-prompt-sample-card__title">{sample.title}</span>
                  <span className="nx-prompt-sample-card__tagline">{sample.tagline}</span>
                </button>
              </li>
            ))}
          </ul>
          {selected ? (
            <div className="nx-prompt-sample-preview">
              <p className="nx-prompt-sample-preview__intro">Full pack preview — compare before applying.</p>
              <PreviewBlock letter="A" title="Role and responsibility" body={selected.role} />
              <PreviewBlock
                letter="B"
                title="Task context"
                body="Unchanged — still built from the selected ticket (severity, title, summary, assignee) when you apply this sample."
                muted
              />
              <PreviewBlock letter="C" title="Reasoning instructions" body={selected.domain_knowledge} />
              <PreviewBlock letter="D" title="Few-shot examples" body={selected.few_shot} />
              <PreviewBlock letter="E" title="Behavioral instructions" body={selected.behavior} />
            </div>
          ) : null}
        </div>
        <footer className="nx-dialog__foot">
          <button type="button" className="nx-btn nx-btn--ghost" disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="nx-btn nx-btn--primary"
            disabled={busy || !selected}
            onClick={() => {
              if (selected) {
                onApply(selected);
                onClose();
              }
            }}
          >
            Apply sample
          </button>
        </footer>
      </div>
    </div>
  );
}

function PreviewBlock({
  letter,
  title,
  body,
  muted,
}: {
  letter: string;
  title: string;
  body: string;
  muted?: boolean;
}) {
  return (
    <section className={`nx-prompt-sample-block${muted ? " nx-prompt-sample-block--muted" : ""}`}>
      <h3 className="nx-prompt-sample-block__head">
        <span className="nx-prompt-sample-block__letter">{letter}</span>
        {title}
      </h3>
      <pre className="nx-prompt-sample-block__body">{body}</pre>
    </section>
  );
}