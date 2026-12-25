// A chart of bars that lie down, one under the other, highest first. Each row is a button
// with its name and its number in words, so nothing needs a tooltip or a hidden table.

import type { CSSProperties } from "react";
import "./charts.css";

export interface Bar {
  key: string;
  name: string;
  value: number;
  /** The number in words: "$1.20". */
  says: string;
  /** A quieter line under the name: "5 runs". */
  more: string;
}

export function Bars({
  label,
  bars,
  picked,
  onPick,
}: {
  label: string;
  bars: readonly Bar[];
  picked: string | null;
  onPick: (key: string) => void;
}) {
  const top = Math.max(...bars.map((b) => b.value)) || 1;
  const some = bars.some((b) => b.key === picked);
  return (
    <ul className={some ? "bars has-picked" : "bars"} aria-label={label}>
      {bars.map((b) => (
        <li key={b.key}>
          <button type="button" aria-pressed={b.key === picked} onClick={() => onPick(b.key)}>
            <span className="bars-name">
              {b.name}
              <small>{b.more}</small>
            </span>
            <span className="bars-track" aria-hidden="true">
              <span style={{ "--share": `${(b.value / top) * 100}%` } as CSSProperties} />
            </span>
            <strong>{b.says}</strong>
          </button>
        </li>
      ))}
    </ul>
  );
}
