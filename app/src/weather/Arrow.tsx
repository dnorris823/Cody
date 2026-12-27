/**
 * An arrow that flies with the wind, so a south wind points up. The words beside it say where the
 * wind comes from, so a screen reader skips it.
 */
export function WindArrow({ from }: { from: number }) {
  return (
    <svg className="wind-arrow" width="16" height="16" viewBox="-8 -8 16 16" aria-hidden="true">
      <path d="M0 6.5V-6M-4 -2L0 -6.5L4 -2" transform={`rotate(${Math.round(from) + 180})`} />
    </svg>
  );
}
