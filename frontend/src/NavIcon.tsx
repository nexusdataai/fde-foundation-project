/** Minimal 17×17 nav icons (ontology Icon set subset). */
const paths: Record<string, string> = {
  incidents: "M8 3 13.5 12.5H2.5L8 3zM8 7v2.5",
  diagnostics:
    "M8 2v3M5 5h6M4 8c0 2.2 1.8 4 4 4s4-1.8 4-4-1.8-4-4-4-4 1.8-4 4zm0 3v6m0 0h3",
  copilot:
    "M8 2l1.2 3.6L13 7l-3.6 1.2L8 12l-1.2-3.8L3 7l3.8-1.4zM13 11l.6 1.8L15 13l-1.4.5L13 15l-.6-1.5L11 13l1.4-.5z",
  knowledge: "M3 4h10v9H3zm2 2v5m6-5v5M6 14v3h4",
  tools: "M5.5 3.5 7 5M3 11h2l2.5-6 3.5 9.5 2-5h2.5",
  instructions: "M5 2.5h6l2 2v9.5H3V2.5zm2 3.5h6M7 9.5h6M7 12h4",
  connectors: "M6 2v3M10 2v3M4.5 5h7v3a3.5 3.5 0 0 1-7 0V5zM8 11.5V14",
  stack: "M3 4h10v3H3zm0 5h10v3H3zm0 5h6v3H3z",
  cockpit: "M2 2h6.5v12H2zm8.5 0h3.5v5.5h-3.5zm0 6.5h3.5v5.5h-3.5z",
  settings:
    "M8 2v2M8 12v2M2 8h2M12 8h2M4.2 4.2l1.4 1.4M10.4 10.4l1.4 1.4M11.8 4.2l-1.4 1.4M5.6 10.4l-1.4 1.4M8 5.5A2.5 2.5 0 1 0 8 10.5",
  help: "M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2zm0 9v.5M8 6.5a1.5 1.5 0 0 1 1.5 1.5c0 1-1.5 1-1.5 2",
  campaigns: "M3 3.5h3v3H3zm7 0h3v3h-3zM3 9.5h3v3H3zm4 1.5 9-4.5M11 8.5v6",
  approvals: "M8 2.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11zm-1.5 5.5 1.5 1.5 3.5-3.5",
};

export function NavIcon({ name, active }: { name: keyof typeof paths; active?: boolean }) {
  const cls = `nx-nav-svg${active ? " is-active" : ""}`;
  if (name === "cockpit") {
    return (
      <svg
        viewBox="0 0 16 16"
        className={cls}
        aria-hidden
        fill="none"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinejoin="round"
      >
        <rect x="2" y="2" width="6.5" height="12" rx="1" />
        <rect x="9.5" y="2" width="4.5" height="5.5" rx="1" />
        <rect x="9.5" y="8.5" width="4.5" height="5.5" rx="1" />
      </svg>
    );
  }
  if (name === "stack") {
    return (
      <svg viewBox="0 0 16 16" className={cls} aria-hidden fill="none" stroke="currentColor" strokeWidth="1.35">
        <path d="M2.5 4h11v2.5h-11zM2.5 8h11v2.5h-11zM2.5 12h7v2.5h-7z" strokeLinejoin="round" />
      </svg>
    );
  }
  if (name === "campaigns") {
    return (
      <svg viewBox="0 0 16 16" className={cls} aria-hidden fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round">
        <path d="M2.5 4.5h4v4h-4zm7 0h4v4h-4zM2.5 10.5h2.5M11 3.5 5 7M11 12.5V8" />
      </svg>
    );
  }
  if (name === "approvals") {
    return (
      <svg viewBox="0 0 16 16" className={cls} aria-hidden fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="8" cy="8" r="5.5" />
        <path d="M5.5 8 7 9.5 10.5 6" />
      </svg>
    );
  }
  if (name === "incidents") {
    return (
      <svg
        viewBox="0 0 16 16"
        className={cls}
        aria-hidden
        fill="none"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <path d="M8 3 13.5 12.5H2.5L8 3z" />
        <path d="M8 7v2.5" />
        <circle cx="8" cy="11.25" r="0.65" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  const d = paths[name];
  if (!d) return null;
  return (
    <svg
      viewBox="0 0 16 16"
      className={cls}
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={d} />
    </svg>
  );
}