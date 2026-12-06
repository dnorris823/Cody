// One family day as an agenda list. The today and week views are made of these.

import type { CalendarDay } from "../../../shared/types.ts";
import { Card, Empty } from "../ui.tsx";
import { EventItem } from "./EventItem.tsx";

export function DayCard({ day, title }: { day: CalendarDay; title: string }) {
  const titles = new Map(day.events.map((e) => [e.key, e.title]));
  const clashes = day.events.filter((e) => e.overlapsWith.length > 0).length;
  return (
    <Card
      title={title}
      aside={clashes > 0 ? <span className="tag overlap">{clashes} overlapping</span> : null}
    >
      {day.events.length === 0 ? (
        <Empty>Nothing booked.</Empty>
      ) : (
        <ul className="rows events">
          {day.events.map((event) => (
            <EventItem key={event.key} event={event} titles={titles} />
          ))}
        </ul>
      )}
    </Card>
  );
}
