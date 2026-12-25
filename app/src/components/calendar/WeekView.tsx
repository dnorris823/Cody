// Seven days, Sunday to Saturday, one agenda card per day. An hourly grid with
// seven columns is too narrow on a phone.

import { useContext } from "react";
import type { CalendarDay } from "../../../shared/types.ts";
import { useRoomy, useSpacious } from "../PageFrame.tsx";
import { ChoresContext } from "./CalendarChores.tsx";
import { DayCard } from "./DayCard.tsx";
import { dayLabel } from "./labels.ts";

export function WeekView({ days, today }: { days: CalendarDay[]; today: string }) {
  const roomy = useRoomy();
  const spacious = useSpacious();
  const chores = useContext(ChoresContext);
  const cards = (some: readonly CalendarDay[]) =>
    some.map((day) => <DayCard key={day.date} day={day} title={dayLabel(day.date, today)} />);
  if (!roomy) return <div className="stack">{cards(days)}</div>;
  // About how tall each card is, in rows. An empty one still has its name and a line.
  const tall = days.map((d) => 2 + d.events.length + (chores?.on(d.date).length ?? 0));
  const ends = splitDays(tall, spacious ? 3 : 2);
  return (
    <div className="cal-week">
      {ends.map((end, n) => (
        <div key={end} className="stack">
          {cards(days.slice(ends[n - 1] ?? 0, end))}
        </div>
      ))}
    </div>
  );
}

/**
 * Where each column ends, so the week reads down one column and on to the next and the
 * columns come out about as tall. A grid would leave a hole beside every busy day.
 */
export function splitDays(tall: readonly number[], columns: number): number[] {
  const sum = (from: number, to: number) => tall.slice(from, to).reduce((a, b) => a + b, 0);
  const best = (from: number, left: number): { ends: number[]; most: number } => {
    if (left === 1) return { ends: [tall.length], most: sum(from, tall.length) };
    let found: { ends: number[]; most: number } | null = null;
    for (let end = from + 1; end <= tall.length - left + 1; end++) {
      const rest = best(end, left - 1);
      const most = Math.max(sum(from, end), rest.most);
      if (!found || most < found.most) found = { ends: [end, ...rest.ends], most };
    }
    return found ?? { ends: [tall.length], most: 0 };
  };
  return best(0, columns).ends;
}
