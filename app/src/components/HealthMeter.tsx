import type { CSSProperties } from "react";
import { Link } from "react-router";
import type { AreaWithHealth } from "../../shared/types.ts";
import { api } from "../lib/api.ts";
import { useLoad } from "../lib/useLoad.ts";
import { Card } from "./ui.tsx";

/**
 * How fresh an area is, from 0 to 1. The fill fades from green to a muted
 * gray as it falls. It never turns red: a low meter describes the room, not
 * a person.
 */
export function HealthMeter({
  area,
  compact = false,
}: {
  area: AreaWithHealth;
  compact?: boolean;
}) {
  if (area.health === null) return null;
  const percent = Math.round(area.health * 100);
  return (
    <div className={compact ? "health compact" : "health"}>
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

/** A small meter for each area that has repeating chores, for the summary page. */
export function HouseHealth() {
  const { data } = useLoad(() => api<AreaWithHealth[]>("/areas"));
  const measured = (data ?? []).filter((a) => a.health !== null);
  if (measured.length === 0) return null;
  return (
    <Card title="Around the house" aside={<Link to="/chores">Chores</Link>}>
      <ul className="house-health">
        {measured.map((area) => (
          <li key={area.id}>
            <span className="small">{area.name}</span>
            <HealthMeter area={area} compact />
          </li>
        ))}
      </ul>
    </Card>
  );
}
