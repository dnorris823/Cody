// How a chore's points read on screen (issue 135). The server builds the
// receipt in server/bounty.ts. This file only words it, so the rules live in
// one place.

import type { Cadence, PointsInfo } from "../../shared/types.ts";

/** "1 pt", "4 pts". */
export const pts = (n: number) => (n === 1 ? "1 pt" : `${n} pts`);

/** "1 point", "7 points". */
export const pointsWord = (n: number) => (n === 1 ? "1 point" : `${n} points`);

/** Today on this device, as YYYY-MM-DD. */
export function todayHere(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

const noonUtc = (ymd: string) => new Date(`${ymd}T12:00:00Z`);

/** "today", "tomorrow", "yesterday", "Thu" within a week either way, else "Dec 20". */
export function dayLabel(ymd: string, today: string): string {
  const days = Math.round((noonUtc(ymd).getTime() - noonUtc(today).getTime()) / 86_400_000);
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  if (days === -1) return "yesterday";
  if (Math.abs(days) <= 6) {
    return noonUtc(ymd).toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
  }
  return noonUtc(ymd).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export interface Chip {
  text: string;
  /** Paid, or not due yet: worth knowing, not worth chasing. */
  muted: boolean;
  /** The label a screen reader hears, which names the action. */
  label: string;
}

/**
 * The chip on a chore row, in one of five states: paid, not due yet, at the
 * cap, a rescue that pays the person looking, or plain. A task pays the same
 * before its due day, so it never shows "from" a day.
 */
export function pointsChip(points: PointsInfo, due: boolean, today: string, task = false): Chip {
  const open = "Open the points receipt";
  if (points.paid) {
    const text =
      points.paysAgainOn === null ? "Paid" : `Paid · again ${dayLabel(points.paysAgainOn, today)}`;
    return { text, muted: true, label: `${text}. ${open}` };
  }
  if (!due && !task && points.dueOn !== null && points.dueOn > today) {
    const text = `${pts(points.now)} from ${dayLabel(points.dueOn, today)}`;
    return { text, muted: true, label: `${text}. ${open}` };
  }
  // It has ended, or it ends before it comes round again. Or it is a task that
  // doesn't show yet.
  if (!due && (task || points.dueOn === null)) {
    return { text: pts(points.now), muted: true, label: `${pointsWord(points.now)}. ${open}` };
  }
  if (points.now >= points.cap) {
    return {
      text: `${points.cap} pts max`,
      muted: false,
      label: `${points.cap} points, the most a chore pays. ${open}`,
    };
  }
  if (points.lines.some((line) => line.kind === "rescue")) {
    const rising = points.tomorrow > points.now;
    return {
      text: `${pts(points.now)} to you${rising ? " ↑" : ""}`,
      muted: false,
      label: `${pointsWord(points.now)} to you${rising ? `, ${points.tomorrow} tomorrow` : ""}. ${open}`,
    };
  }
  return { text: pts(points.now), muted: false, label: `${pointsWord(points.now)}. ${open}` };
}

/** "Pays once this week." and the like, for the foot of the receipt. */
export function windowLine(cadence: Cadence, everyDays: number | null): string {
  switch (cadence) {
    case "daily":
      return "Pays once a day.";
    case "weekly":
      return "Pays once a week, Monday to Sunday.";
    case "every":
      return `Pays once every ${everyDays ?? 1} days.`;
    case "once":
      return "Pays once.";
  }
}
