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

/**
 * Who does one round. A handoff is for the round that is next, so whoever took it does
 * that one. The rounds after it go back to who usually does them.
 */
function whoDoes(chore: Chore, isNext: boolean, areas: readonly Area[]): number | null {
  return isNext ? chore.effectiveAssigneeId : standingCarrier(chore, areas);
}

/**
 * What falls on each day, and `meId`'s own minutes. Nobody gets anyone else's minutes.
 *
 * Today's minutes are what is left on tonight's list. What can wait isn't in them, because
 * nobody expects it tonight. A daily chore is named on today only. It would fill every day,
 * so on later days it only counts toward the minutes.
 */
export function week(db: Db, timezone: string, meId: number, at = new Date()): Week {
  const today = localDate(at, timezone);
  const areas = listAreas(db);
  // What is left of a plan that is over is on no day. The plan's card asks about it.
  const chores = listChores(db, timezone, meId, at).filter((c) => !isLeftover(c, today));
  const daily = chores.filter((c) => c.cadence === "daily");
  const seen = new Set<number>();

  const days = projectDue(chores, today, WEEK_DAYS, at, timezone).map(({ date, due }, n) => {
    const rounds: WeekRound[] = due.map(({ item, overdue }) => {
      const isNext = !seen.has(item.id);
      seen.add(item.id);
      return {
        choreId: item.id,
        whoId: whoDoes(item, isNext, areas),
        overdue: overdue && !item.waiting,
      };
    });
    if (n === 0) {
      for (const c of daily) {
        if (!c.due && !c.waiting) continue;
        seen.add(c.id);
        rounds.push({ choreId: c.id, whoId: c.effectiveAssigneeId, overdue: false });
      }
    }
    return { date, rounds };
  });

  const byId = new Map(chores.map((c) => [c.id, c]));
  const mine = ({ choreId, whoId }: WeekRound) => {
    const chore = byId.get(choreId);
    return whoId === meId && chore ? minutesFor(chore) : 0;
  };
  return {
    today,
    chores: chores.filter((c) => seen.has(c.id)),
    days: days.map(({ date, rounds }, n) => {
      if (n === 0) return { date, rounds, minutes: minutesLeft(db, timezone, meId, chores, today) };
      const every = daily.filter((c) => isOpen(c, date) && standingCarrier(c, areas) === meId);
      const minutes =
        rounds.reduce((sum, r) => sum + mine(r), 0) +
        every.reduce((sum, c) => sum + minutesFor(c), 0);
      return { date, rounds, minutes };
    }),
  };
}
