/** Brand mark aligned with nexus-ontology/frontend/src/components/ds/Logo.tsx */
export function NexusLogoMark({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      className={`nx-logo-svg ${className}`.trim()}
      aria-hidden
      focusable="false"
    >
      <path d="M7.5 24.5V7.5M24.5 24.5V7.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" fill="none" />
      <path d="M7.5 7.5 24.5 24.5" stroke="var(--nx-brand)" strokeWidth="2.4" strokeLinecap="round" fill="none" />
      <circle cx="7.5" cy="7.5" r="3.1" fill="var(--nx-logo-bg)" stroke="currentColor" strokeWidth="2" />
      <circle cx="7.5" cy="24.5" r="3.1" fill="var(--nx-logo-bg)" stroke="currentColor" strokeWidth="2" />
      <circle cx="24.5" cy="7.5" r="3.1" fill="var(--nx-logo-bg)" stroke="currentColor" strokeWidth="2" />
      <circle cx="24.5" cy="24.5" r="3.1" fill="var(--nx-logo-bg)" stroke="currentColor" strokeWidth="2" />
      <circle cx="16" cy="16" r="3.6" fill="var(--nx-brand)" />
    </svg>
  );
}

export function NexusLogo({ markOnly = false }: { markOnly?: boolean }) {
  return (
    <span className="nx-logo-wordmark">
      <NexusLogoMark />
      {!markOnly ? (
        <span className="nx-logo-text">
          Nexus<span className="nx-logo-ai">AI</span>
        </span>
      ) : null}
    </span>
  );
}