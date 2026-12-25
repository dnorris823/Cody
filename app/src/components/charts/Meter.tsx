import type { CSSProperties } from "react";
import "./charts.css";

/** How much of a limit is used. It turns to the warning color once it is over, and says so. */
export function Meter({
  label,
  value,
  limit,
  marks = [],
}: {
  label: string;
  value: number;
  limit: number;
  /** Small lines on the track, as shares of the limit. */
  marks?: readonly number[];
}) {
  return (
    <div className={value >= limit ? "limit-meter over" : "limit-meter"}>
      {/* The native meter is for screen readers. The bar below draws it. */}
      <meter className="sr-only" aria-label={label} min={0} max={limit} value={value} />
      <span className="limit-track" aria-hidden="true">
        <span
          style={{ "--share": `${Math.min(100, (value / limit) * 100)}%` } as CSSProperties}
          data-some={value > 0 || undefined}
        />
        {marks.map((m) => (
          <i key={m} style={{ left: `${m}%` }} />
        ))}
      </span>
    </div>
  );
}
