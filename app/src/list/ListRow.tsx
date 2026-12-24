import { isWaiting } from "../../shared/listView.ts";
import { minutesFor } from "../../shared/load.ts";
import type { Chore } from "../../shared/types.ts";
import { PointsChip } from "../components/PointsChip.tsx";
import { todayHere } from "../lib/points.ts";
import { useSession } from "../lib/session.tsx";
import { Face } from "../today/parts.tsx";
import { Row } from "../today/Row.tsx";
import { useToday } from "../today/TodayContext.tsx";
import { AddTonight } from "../today/TonightList.tsx";
import { dayWord, lasts } from "../today/words.ts";
import type { RowsShow } from "./kept.ts";

/** One chore on the list. What it says besides its name is up to the person. */
export function ListRow({
  chore,
  show,
  wide,
  place,
  done,
  ask,
}: {
  chore: Chore;
  show: RowsShow;
  wide: boolean;
  /** Its plan, or its area. */
  place: string | undefined;
  done: boolean;
  /** It is in the view of what Cody asks about on Sunday, so it can go on tonight's list. */
  ask: boolean;
}) {
  const { me } = useSession();
  const { evening } = useToday();
  const today = evening.date;
  const held = chore.waiting ? chore.waitsFor.find((w) => !w.done) : undefined;
  const { dueOn } = chore.points;
  const mine = chore.effectiveAssigneeId === me.id;
  const note = [
    held && `Waits for "${held.title}"`,
    // How long somebody else's has waited is theirs to know.
    !done && mine && dueOn && isWaiting(chore, today) && `Since ${dayWord(dueOn, today)}`,
    !wide && show.area && place,
  ];
  return (
    <Row
      chore={chore}
      note={note.filter(Boolean).join(", ")}
      done={done}
      minutes={false}
      action={
        <>
          {wide && show.area && <span className="list-place">{place}</span>}
          {show.last && (
            <span className="list-last">{chore.lastDoneAt ? daysAgo(chore.lastDoneAt) : ""}</span>
          )}
          {show.minutes && <span className="list-minutes">{lasts(minutesFor(chore))}</span>}
          {show.points && <PointsChip chore={chore} />}
          {show.who && <Face id={chore.effectiveAssigneeId} small />}
          {ask && mine && <AddTonight id={chore.id} />}
        </>
      }
    />
  );
}

/** "today", "yesterday", "12 days ago". By the calendar and not by hours. */
export function daysAgo(at: string, now = new Date()): string {
  const day = (d: Date) => Date.parse(`${todayHere(d)}T12:00:00Z`) / 86_400_000;
  const days = Math.round(day(now) - day(new Date(at)));
  return days <= 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;
}
