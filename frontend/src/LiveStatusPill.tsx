export function LiveStatusPill() {
  return (
    <span className="nx-live-pill nx-live-pill--topbar" title="Lab API session">
      <span className="nx-live-pill__dot" aria-hidden />
      Live · waiting for events
    </span>
  );
}