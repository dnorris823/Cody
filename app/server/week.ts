// The next seven days of chores, for the new first page. Events are not in it: they come
// from Google, which can be slow or down, and tonight's chores must never wait for that.
//
// The days come from `projectDue`, the same as the Calendar page's, so the two pages
// always agree.

import { minutesFor, standingCarrier } from "../shared/load.ts";
import { isLeftover } from "../shared/plans.ts";
import type { Area, Chore, Week, WeekRound } from "../shared/types.ts";
import { isOpen, localDate, projectDue } from "./dates.ts";
import type { Db } from "./db.ts";
import { listAreas, listChores } from "./repo.ts";
import { minutesLeft } from "./tonight.ts";

/** How many days the page shows, today among them. */
export const WEEK_DAYS = 7;
/** The furthest the month can look ahead. */
export const AHEAD_DAYS = 200;

/**
 * Who does each round of a chore, one call for each round in order. A handoff is for the
 * round that is next, so whoever took it does that one. The rounds after it go back to who
 * usually does them, or to the next person when the chore takes turns.
 */
function inTurn(chore: Chore, areas: readonly Area[]): () => number | null {
  let next = true;
  let order = chore.turnOrder;
  return () => {
    const who = next ? chore.effectiveAssigneeId : (order[0] ?? standingCarrier(chore, areas));
    next = false;
    // Whoever does it goes to the back of the line.
    if (who !== null && order.length > 0) order = [...order.filter((id) => id !== who), who];
    return who;
  };
}

/**
 * What falls on each day, and `meId`'s own minutes. Nobody gets anyone else's minutes.
 *
 * Today's minutes are what is left on tonight's list. What can wait isn't in them, because
 * nobody expects it tonight. A daily chore is named on today only. It would fill every day,
 * so on later days it only counts toward the minutes.
 */
export function week(
  db: Db,
  timezone: string,
  meId: number,
  at = new Date(),
  length = WEEK_DAYS,
): Week {
  const today = localDate(at, timezone);
  const areas = listAreas(db);
  // What is left of a plan that is over is on no day. The plan's card asks about it.
  const chores = listChores(db, timezone, meId, at).filter((c) => !isLeftover(c, today));
  const daily = chores.filter((c) => c.cadence === "daily");
  const byId = new Map(chores.map((c) => [c.id, c]));
  const turns = new Map(chores.map((c) => [c.id, inTurn(c, areas)]));
  const whoIsNext = (id: number) => turns.get(id)?.() ?? null;
  const seen = new Set<number>();
  const minutesOf = (list: readonly Chore[]) => list.reduce((sum, c) => sum + minutesFor(c), 0);

  const days = projectDue(chores, today, length, at, timezone).map(({ date, due }, n) => {
    const rounds: WeekRound[] = due.map(({ item, overdue }) => {
      seen.add(item.id);
      return {
        choreId: item.id,
        whoId: whoIsNext(item.id),
        overdue: overdue && !item.waiting,
      };
    });
    if (n === 0) {
      for (const c of daily) {
        if (!c.due && !c.waiting) continue;
        seen.add(c.id);
        rounds.push({ choreId: c.id, whoId: whoIsNext(c.id), overdue: false });
      }
      return { date, rounds, minutes: minutesLeft(db, timezone, meId, at) };
    }
    const every = daily.filter((c) => {
      const { dueOn } = c.points;
      return isOpen(c, date) && dueOn !== null && dueOn <= date && whoIsNext(c.id) === meId;
    });
    const mine = rounds.flatMap((r) => (r.whoId === meId ? (byId.get(r.choreId) ?? []) : []));
    return { date, rounds, minutes: minutesOf(mine) + minutesOf(every) };
  });

  return { today, chores: chores.filter((c) => seen.has(c.id)), days };
}
