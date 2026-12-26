const paths: Record<string, string> = {
  heartbeat: "M4 8.5h2l1.5 3 2.5-5 2 3.5h2",
  stethoscope: "M5 4v2M11 4v2M4 8a4 4 0 0 0 8 0M5 11v2a3 3 0 0 0 6 0v-2",
  clipboard: "M6 2.5h4l1 1.5h2v11h-8V2.5zM7 2.5v1.5",
  shield: "M8 2.5 12 4v4c0 3-2 5.5-4 6.5-2-1-4-3.5-4-6.5V4l4-1.5z",
  apps: "M3 3.5h4v4H3zm6 0h4v4H9zM3 9.5h4v4H3z",
  server: "M3 3h10v3.5H3zm0 5.5h10V12H3zM5 4.5h1.5M5 10h1.5",
  target: "M8 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm0 2a2 2 0 1 1 0 4 2 2 0 0 1 0-4z",
  chart: "M3 12V6l3 2 3-4 3 6 2-2v6H3z",
  bolt: "M9 2 5 9h3l-1 5 5-8H9l1-4z",
  table: "M3 3.5h10v9H3zm0 3h10M6 3.5v9M10 3.5v9",
  database: "M3 4.5c0-1 2.2-2 5-2s5 1 5 2-2.2 2-5 2-5-1-5-2zm0 3c0 1 2.2 2 5 2s5-1 5-2m-10 3c0 1 2.2 2 5 2s5-1 5-2",
  trend: "M3 11l3-3 3 2 5-6",
  lock: "M5.5 7V5.5a2.5 2.5 0 0 1 5 0V7M5 7h6v5.5H5z",
  play: "M6 4.5l6 3.5-6 3.5z",
  layers: "M2.5 6.5 8 3.5l5.5 3M2.5 10 8 13l5.5-3",
  calendar: "M3 4h10v9H3zm2 0V2.5M11 4V2.5M3 6.5h10",
  clock: "M8 2.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11zm0 2.5v3l2 1.5",
  box: "M3 4.5 8 2l5 2.5v7L8 14l-5-2.5v-7z",
  alert: "M8 2.5 13 12H3L8 2.5zm0 3.5v3M8 10.5v.5",
};

export function OpsIcon({ name, className = "" }: { name: string; className?: string }) {
  const d = paths[name] ?? paths.target;
  return (
    <svg
      viewBox="0 0 16 16"
      className={`nx-ops-icon ${className}`.trim()}
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={d} />
    </svg>
  );
}