import { useEffect, useRef, useState } from "react";

type Platform = {
  id: string;
  name: string;
  role: string;
  url: string;
  self?: boolean;
};

const PLATFORMS: Platform[] = [
  {
    id: "copilot",
    name: "Incident Copilot",
    role: "Foundation lab — you are here",
    url: typeof window !== "undefined" ? window.location.origin : "",
    self: true,
  },
  { id: "training", name: "Nexus Training", role: "Courses & cloud labs", url: "https://fde.thenexusai.tech" },
  { id: "ontology", name: "Ontology", role: "Data plane & knowledge", url: "https://ontology.yourbrain.tech" },
  { id: "simulator", name: "Enterprise Simulator", role: "Practice enterprise data", url: "https://simulator.yourbrain.tech" },
  { id: "ai-engine", name: "AI Engine", role: "Journeys & jobs", url: "https://ai-engine.yourbrain.tech" },
  { id: "sre", name: "SRE Platform", role: "Incidents & runbooks", url: "https://sre.yourbrain.tech" },
];

export function PlatformSwitcher() {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  return (
    <div className="nx-platform-menu" ref={rootRef}>
      <button
        type="button"
        className="nx-icon-btn"
        aria-label="Nexus platforms"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        ⊞
      </button>
      {open ? (
        <div className="nx-platform-menu__panel" role="menu">
          <p className="nx-platform-menu__label">Nexus platforms</p>
          <ul className="nx-platform-menu__list">
            {PLATFORMS.map((p) => (
              <li key={p.id}>
                {p.self ? (
                  <div className="nx-platform-menu__item is-current" role="menuitem" aria-disabled="true">
                    <span className="nx-platform-menu__dot nx-platform-menu__dot--up" aria-hidden />
                    <span>
                      <strong>{p.name}</strong>
                      <span className="nx-platform-menu__role">{p.role}</span>
                    </span>
                  </div>
                ) : (
                  <a className="nx-platform-menu__item" href={p.url} target="_blank" rel="noopener noreferrer" role="menuitem">
                    <span className="nx-platform-menu__dot nx-platform-menu__dot--up" aria-hidden />
                    <span>
                      <strong>{p.name}</strong>
                      <span className="nx-platform-menu__role">{p.role}</span>
                    </span>
                    <span className="nx-platform-menu__ext" aria-hidden>
                      ↗
                    </span>
                  </a>
                )}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}