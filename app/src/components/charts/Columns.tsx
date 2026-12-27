// A chart of upright bars, or of a line, over days, weeks or months. Every column is a
// button as tall as the chart. Pointing at one, or moving to it with the arrow keys, puts
// its numbers in the line above the chart. A tap picks it.

import { type CSSProperties, type KeyboardEvent, type ReactNode, useId, useState } from "react";
import "./charts.css";

export interface Column {
  key: string;
  value: number;
  /** What it says in full: "Fri, Dec 4". */
  name: string;
  /** Its number and what else there is to say: "$1.20, 5 runs". */
  says: string;
  /** Under the chart, on the few columns that have room for it. */
  tick?: string | undefined;
  /** One more line under that, such as the chance of rain or an arrow. `says` has it in words. */
  note?: ReactNode;
  /** A paler top on the bar, up to here, such as gusts over the wind. */
  over?: number | undefined;
  /** Still to come, so there is nothing to show or to pick. */
  ahead?: true;
}

export function Columns({
  label,
  columns,
  ticks,
  format,
  line = false,
  limit,
  picked,
  onPick,
  summary,
  aside,
  head,
}: {
  /** What the chart shows, for a screen reader. */
  label: string;
  columns: readonly Column[];
  /** Where the lines across go. The last one is the top of the chart. */
  ticks: readonly number[];
  format: (value: number) => string;
  /** One line through the values, and no bars. */
  line?: boolean;
  /** A dashed line across, with its name and number. */
  limit?: { value: number; label: string } | undefined;
  picked: string | null;
  onPick: (key: string) => void;
  /** What the chart comes to, in a sentence. It shows until a column has something to say. */
  summary: ReactNode;
  /** More about the picked column, such as a way to its runs. */
  aside?: ReactNode;
  /** The two headings of the hidden table. */
  head: [string, string];
}) {
  const [near, setNear] = useState<string | null>(null);
  const [stop, setStop] = useState<string | null>(null);
  const id = useId();
  const live = columns.filter((c) => !c.ahead);
  const shown = live.find((c) => c.key === near) ?? live.find((c) => c.key === picked);
  // One stop for the Tab key: where you were, what is picked, or the newest.
  const at = [stop, picked].find((k) => live.some((c) => c.key === k)) ?? live.at(-1)?.key;
  const top = ticks.at(-1) || 1;
  const share = (value: number) => Math.min(100, (value / top) * 100);

  const move = (e: KeyboardEvent<HTMLElement>) => {
    const now = live.findIndex((c) => c.key === at);
    const to = {
      ArrowLeft: Math.max(0, now - 1),
      ArrowRight: Math.min(live.length - 1, now + 1),
      Home: 0,
      End: live.length - 1,
    }[e.key];
    const next = to === undefined ? undefined : live[to];
    if (!next) return;
    e.preventDefault();
    setStop(next.key);
    document.getElementById(`${id}-${next.key}`)?.focus();
  };

  const points = live.map((c, n) => [((n + 0.5) / columns.length) * 100, 100 - share(c.value)]);
  const path = points.map(([x, y]) => `${x},${y}`).join(" ");
  const [firstX] = points[0] ?? [0];
  const [lastX, lastY] = points.at(-1) ?? [0, 100];

  return (
    <div className={`chart${picked ? " has-picked" : ""}`}>
      <p className="chart-says">
        {shown ? (
          <>
            {shown.name}: <strong>{shown.says}</strong>
            {shown.key === picked && aside}
          </>
        ) : (
          summary
        )}
      </p>
      <div className="chart-frame">
        <div className="chart-plot">
          <div className="chart-lines" aria-hidden="true">
            {ticks.map((t) => (
              <span key={t} style={{ bottom: `${share(t)}%` }}>
                <i>{format(t)}</i>
              </span>
            ))}
          </div>
          {line && points.length > 0 && (
            <>
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                <polygon points={`${firstX},100 ${path} ${lastX},100`} />
                <polyline points={path} />
              </svg>
              <span
                className="chart-dot"
                aria-hidden="true"
                style={{ left: `${lastX}%`, top: `${lastY}%` }}
              />
            </>
          )}
          {limit && (
            <div aria-hidden="true">
              <span className="chart-limit" style={{ bottom: `${share(limit.value)}%` }} />
              <span className="chart-limit-name">{limit.label}</span>
            </div>
          )}
          {/* biome-ignore lint/a11y/useSemanticElements: a fieldset is for a form. */}
          <div
            className={line ? "chart-columns line" : "chart-columns"}
            role="group"
            aria-label={`${label}. Arrow keys move between the columns.`}
            onKeyDown={move}
            onPointerLeave={() => setNear(null)}
          >
            {columns.map((c) =>
              c.ahead ? (
                <span key={c.key} />
              ) : (
                <button
                  key={c.key}
                  id={`${id}-${c.key}`}
                  type="button"
                  tabIndex={c.key === at ? 0 : -1}
                  aria-label={`${c.name}: ${c.says}`}
                  aria-pressed={c.key === picked}
                  style={
                    {
                      "--share": `${share(c.value)}%`,
                      ...(c.over !== undefined && { "--over": `${share(c.over)}%` }),
                    } as CSSProperties
                  }
                  data-some={c.value > 0 || undefined}
                  onPointerEnter={(e) => e.pointerType === "mouse" && setNear(c.key)}
                  onFocus={(e) => e.target.matches(":focus-visible") && setNear(c.key)}
                  onBlur={() => setNear(null)}
                  onClick={() => {
                    setStop(c.key);
                    onPick(c.key);
                  }}
                >
                  {c.over !== undefined && <i />}
                </button>
              ),
            )}
          </div>
        </div>
        <div className="chart-ticks" aria-hidden="true">
          {columns.map((c) => (
            <span key={c.key}>{c.tick && <i>{c.tick}</i>}</span>
          ))}
        </div>
        {columns.some((c) => c.note) && (
          <div className="chart-notes" aria-hidden="true">
            {columns.map((c) => (
              <span key={c.key}>{c.note && <i>{c.note}</i>}</span>
            ))}
          </div>
        )}
      </div>
      <table className="sr-only">
        <caption>{label}</caption>
        <thead>
          <tr>
            <th scope="col">{head[0]}</th>
            <th scope="col">{head[1]}</th>
          </tr>
        </thead>
        <tbody>
          {live.map((c) => (
            <tr key={c.key}>
              <th scope="row">{c.name}</th>
              <td>{c.says}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
