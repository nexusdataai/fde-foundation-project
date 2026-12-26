export type CockpitLoopStage = {
  id: string;
  name: string;
  role: string;
  value: string;
  caption: string;
  attention?: boolean;
  onClick?: () => void;
};

export function CockpitOperatingLoop({ stages }: { stages: CockpitLoopStage[] }) {
  return (
    <div className="nx-operating-loop" aria-label="Operating loop">
      <svg className="nx-operating-loop__arc" viewBox="0 0 1000 48" preserveAspectRatio="none" aria-hidden>
        <path
          d="M880 46 C880 8, 800 8, 720 8 L300 8 C240 8, 220 8, 220 46"
          fill="none"
          stroke="var(--nx-border)"
          strokeWidth="1"
        />
        <path
          d="M880 46 C880 8, 800 8, 720 8 L300 8 C240 8, 220 8, 220 46"
          fill="none"
          stroke="var(--nx-primary)"
          strokeWidth="1.5"
          strokeLinecap="round"
          className="nx-operating-loop__flow"
        />
      </svg>
      <p className="nx-operating-loop__feedback">Every outcome is scored and fed back into the next plan</p>
      <ol className="nx-operating-loop__stages">
        {stages.map((s, i) => (
          <li key={s.id} className="nx-operating-loop__stage">
            {i < stages.length - 1 ? <span className="nx-operating-loop__connector" aria-hidden /> : null}
            <button
              type="button"
              className={`nx-operating-loop__card${s.attention ? " has-attention" : ""}${s.onClick ? "" : " is-static"}`}
              onClick={s.onClick}
              disabled={!s.onClick}
            >
              <span className="nx-operating-loop__icon" aria-hidden>
                {stageGlyph(s.id)}
              </span>
              <span className="nx-operating-loop__name">{s.name}</span>
              <span className="nx-operating-loop__role">{s.role}</span>
              <span className="nx-operating-loop__value">{s.value}</span>
              <span className="nx-operating-loop__caption">{s.caption}</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

function stageGlyph(id: string) {
  const map: Record<string, string> = {
    detect: "!",
    reason: "✦",
    knowledge: "⌗",
    operate: "⚙",
    learn: "↻",
  };
  return map[id] ?? "•";
}