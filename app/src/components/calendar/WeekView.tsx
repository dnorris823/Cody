// Seven days, Sunday to Saturday, one agenda card per day. An hourly grid with
// seven columns is too narrow on a phone.

import type { CalendarDay } from "../../../shared/types.ts";
import { DayCard } from "./DayCard.tsx";
import { dayLabel } from "./labels.ts";

export function WeekView({ days, today }: { days: CalendarDay[]; today: string }) {
  return (
    <div className="stack cal-week">
      {days.map((day) => (
        <DayCard key={day.date} day={day} title={dayLabel(day.date, today)} />
      ))}
    </div>
  );
}
