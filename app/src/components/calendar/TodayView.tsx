// One day as an agenda list: all-day events first, then by start time.

import type { CalendarDay } from "../../../shared/types.ts";
import { DayCard } from "./DayCard.tsx";
import { dayLabel } from "./labels.ts";

export function TodayView({ day, today }: { day: CalendarDay; today: string }) {
  return <DayCard day={day} title={dayLabel(day.date, today)} />;
}
