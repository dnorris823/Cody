// One family day as an agenda list. The today and week views are made of these.

import { useContext } from "react";
import type { CalendarDay } from "../../../shared/types.ts";
import { DayLabels, withoutHolidays } from "../DayLabels.tsx";
import { Card, Empty } from "../ui.tsx";
import { ChoresContext, DailyChores, DayChores } from "./CalendarChores.tsx";
import { EventItem } from "./EventItem.tsx";

export function DayCard({ day, title }: { day: CalendarDay; title: string }) {
  // Holidays show as labels on the day, not in the event list.
  const events = withoutHolidays(day.events);
  const titles = new Map(events.map((e) => [e.key, e.title]));
  const clashes = events.filter((e) => e.overlapsWith.length > 0).length;
  const chores = useContext(ChoresContext);
  return (
    <Card
      day={day.date}
      title={title}
      aside={clashes > 0 ? <span className="tag overlap">{clashes} overlapping</span> : null}
    >
      <DayLabels events={day.events} />
      {events.length === 0 ? (
        <Empty>Nothing booked.</Empty>
      ) : (
        <ul className="rows events">
          {events.map((event) => (
            <EventItem key={event.key} event={event} titles={titles} />
          ))}
        </ul>
      )}
      {chores && <DayChores chores={chores.on(day.date)} />}
      {chores && day.date === chores.today && <DailyChores count={chores.dailyDue} />}
    </Card>
  );
}
