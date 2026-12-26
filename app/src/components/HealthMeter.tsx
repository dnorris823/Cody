import type { CSSProperties } from "react";
import type { AreaWithHealth } from "../../shared/types.ts";

/**
 * How fresh an area is, from 0 to 1. The fill fades from green to a muted
 * gray as it falls. It never turns red: a low meter describes the room, not
 * a person.
 */
export function HealthMeter({ area }: { area: AreaWithHealth }) {
  if (area.health === null) return null;
  const percent = Math.round(area.health * 100);
  return (
    <div className="health">
      {/* The native meter is for screen readers. The bar below draws it. */}
      <meter
        className="sr-only"
        aria-label={`How fresh ${area.name} is`}
        min={0}
        max={100}
        value={percent}
      />
      <span className="health-track" aria-hidden="true">
        <span className="health-fill" style={{ "--health": area.health } as CSSProperties} />
      </span>
      <span className="health-value" aria-hidden="true">
        {percent}%
      </span>
    </div>
  );
}
