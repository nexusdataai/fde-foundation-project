import { useId, useState } from "react";

export function PagebarInfoHint({ label, text }: { label: string; text: string }) {
  const tipId = useId();
  const [open, setOpen] = useState(false);

  return (
    <span className="nx-pagebar-info-wrap">
      <button
        type="button"
        className="nx-pagebar-info"
        aria-label={label}
        aria-describedby={open ? tipId : undefined}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        onBlur={(e) => {
          if (!e.currentTarget.parentElement?.contains(e.relatedTarget as Node)) setOpen(false);
        }}
      >
        <span aria-hidden>i</span>
      </button>
      <span
        id={tipId}
        role="tooltip"
        className={`nx-pagebar-info-tip${open ? " is-open" : ""}`}
      >
        {text}
      </span>
    </span>
  );
}