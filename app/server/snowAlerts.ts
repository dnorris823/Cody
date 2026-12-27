// "Tell me about snow": one notification for each spell of snow in the family's town, when it
// will freeze there too (docs/DECISIONS.md, 2026-12-26).
//
// It comes at about six the evening before. When the forecast changes later, it can come the
// same day, but never at night. It is about the family's town only, and never names it. A device
// with its own place changes nothing here.

import { addDays } from "../shared/calendarDates.ts";
import {
  clockOf,
  dayOf,
  FORECAST_OLD_MS,
  type Forecast,
  HOUR_MS,
  type HourAhead,
  hourIn,
  snowInches,
} from "../shared/forecast.ts";
import type { Db } from "./db.ts";
import type { WeatherSources } from "./outlook.ts";
import { type Notifier, notifyUser, type PushMessage } from "./push.ts";
import { listUsers, resolveSettings } from "./repo.ts";
import { dailyDue } from "./schedule.ts";
import type { Job } from "./scheduler.ts";
import { readTown } from "./weather.ts";

/** Less snow than this is a few flakes, and nobody's phone rings for those. In inches. */
export const SNOW_ENOUGH = 0.5;
const FREEZING = 32;
/** The first hour it may come, and the first it may not. */
const AWAKE = { from: 7, until: 21 };
/** From this hour on it looks at tomorrow too. */
const EVENING = 18;
/** A night is from six to six. Snow and frost count together when they fall in the same one. */
const NIGHT = { from: 18, until: 6 };
/** Snow that stops for less than this is one spell. */
const PAUSE_MS = 6 * HOUR_MS;
/** A forecast moves. Snow this near to a spell somebody heard about is that same spell. */
const SAME_MS = 12 * HOUR_MS;
/** How often to look during the day. */
const LOOK_MS = 55 * 60_000;

export interface SnowSpell {
  starts: number;
  ends: number;
  /** Inches from now on. */
  snow: number;
  /** The lowest temperature in the days and nights it snows in. */
  low: number;
}

/** Which day or night an hour belongs to. */
function halfDay(at: number, zone: string): string {
  const hour = hourIn(at, zone);
  const date = dayOf(at, zone);
  if (hour < NIGHT.until) return `${addDays(date, -1)} night`;
  return `${date} ${hour >= NIGHT.from ? "night" : "day"}`;
}

/** Each spell of snow that is still to come or going on, the next one first. */
export function snowSpells(hours: readonly HourAhead[], zone: string): SnowSpell[] {
  const spells: HourAhead[][] = [];
  for (const hour of hours) {
    if (hour.snow < 0.01) continue;
    const last = spells.at(-1);
    const before = last?.at(-1);
    if (last && before && Date.parse(hour.at) - Date.parse(before.at) <= PAUSE_MS) last.push(hour);
    else spells.push([hour]);
  }
  return spells.map((snowy) => {
    const times = snowy.map((h) => Date.parse(h.at));
    const halves = new Set(times.map((t) => halfDay(t, zone)));
    const near = hours.filter((h) => halves.has(halfDay(Date.parse(h.at), zone)));
    return {
      starts: times[0] as number,
      ends: (times.at(-1) as number) + HOUR_MS,
      snow: snowy.reduce((sum, h) => sum + h.snow, 0),
      low: Math.min(...near.map((h) => h.temperature)),
    };
  });
}

/** The spell to tell about at this hour, or null. */
export function spellToTell(forecast: Forecast, now: Date, zone: string): SnowSpell | null {
  const when = now.getTime();
  const hour = hourIn(when, zone);
  if (hour < AWAKE.from || hour >= AWAKE.until) return null;
  if (when - Date.parse(forecast.at) >= FORECAST_OLD_MS) return null;
  const hours = forecast.hours.filter((h) => Date.parse(h.at) + HOUR_MS > when);
  const today = dayOf(when, zone);
  // By day only snow that starts before the evening counts. The evening has the rest.
  const soonEnough = ({ starts }: SnowSpell) => {
    const date = dayOf(starts, zone);
    if (hour >= EVENING) return date <= addDays(today, 1);
    return date === today && hourIn(starts, zone) < EVENING;
  };
  const spell = snowSpells(hours, zone).find(
    (s) => s.snow >= SNOW_ENOUGH && s.low < FREEZING && soonEnough(s),
  );
  return spell ?? null;
}

/** "Snow tonight, about 2 in", and then how cold and from when. It never says where. */
export function snowMessage(spell: SnowSpell, now: Date, zone: string): PushMessage {
  const when = now.getTime();
  const falling = spell.starts <= when;
  const [day, part] = halfDay(Math.max(spell.starts, when), zone).split(" ");
  const today = dayOf(when, zone);
  const name =
    part === "night"
      ? day === today
        ? "tonight"
        : "tomorrow night"
      : day === today
        ? "today"
        : "tomorrow";
  const time = (at: number) => {
    const date = dayOf(at, zone);
    const clock = clockOf(at, zone);
    if (date === today || (name === "tonight" && at - when < 12 * HOUR_MS)) return clock;
    return date === addDays(today, 1) ? `${clock} tomorrow` : null;
  };
  const end = time(spell.ends);
  const start = falling
    ? end && ` It goes on until about ${end}.`
    : ` It starts about ${name.startsWith("tomorrow") ? clockOf(spell.starts, zone) : time(spell.starts)}.`;
  return {
    title: `Snow ${name}, about ${snowInches(spell.snow)}${falling ? " more" : ""}`,
    body: `Down to ${spell.low}°.${start ?? ""}`,
    url: "/weather",
    tag: "snow",
  };
}

/**
 * Send what is due. It counts as sent once a device took it. The table has only times, so a
 * restart doesn't ring anybody twice and a backup doesn't say where the snow was.
 */
export async function sendSnowAlerts(
  db: Db,
  notifier: Notifier,
  weather: Pick<WeatherSources, "forecast">,
  timezone: string,
  now: Date,
): Promise<number> {
  const hour = hourIn(now.getTime(), timezone);
  if (hour < AWAKE.from || hour >= AWAKE.until) return 0;
  const wants = listUsers(db).filter(
    ({ id }) => resolveSettings(db, id).find((s) => s.key === "notifyOnSnow")?.effective === true,
  );
  const town = wants.length ? readTown(db) : null;
  if (!town) return 0;
  const forecast = await weather.forecast(town, timezone, now.getTime());
  const spell = forecast && spellToTell(forecast, now, timezone);
  if (!spell) return 0;
  const [starts, ends] = [spell.starts, spell.ends].map((t) => new Date(t).toISOString());
  const reach = (at: number, by: number) => new Date(at + by).toISOString();
  let sent = 0;
  for (const { id } of wants) {
    const told = db
      .prepare(
        "SELECT id, ends_at FROM snow_alerts WHERE user_id = ? AND starts_at <= ? AND ends_at >= ?",
      )
      .get(id, reach(spell.ends, SAME_MS), reach(spell.starts, -SAME_MS)) as
      | { id: number; ends_at: string }
      | undefined;
    if (told) {
      // The same snow goes on for longer than it looked.
      if (ends && ends > told.ends_at) {
        db.prepare("UPDATE snow_alerts SET ends_at = ? WHERE id = ?").run(ends, told.id);
      }
      continue;
    }
    if ((await notifyUser(db, notifier, id, snowMessage(spell, now, timezone))) === 0) continue;
    db.prepare(
      "INSERT INTO snow_alerts (user_id, starts_at, ends_at, sent_at) VALUES (?, ?, ?, ?)",
    ).run(id, starts ?? "", ends ?? "", now.toISOString());
    sent++;
  }
  // Last month's snow is of no use to anybody.
  db.prepare("DELETE FROM snow_alerts WHERE ends_at < ?").run(
    reach(now.getTime(), -30 * 24 * HOUR_MS),
  );
  return sent;
}

export function snowAlertsJob(
  db: Db,
  notifier: Notifier,
  weather: Pick<WeatherSources, "forecast">,
): Job {
  return {
    name: "snow",
    due: (last, { now, timezone }) =>
      now.getTime() - Date.parse(last) >= LOOK_MS || dailyDue("18:00", last, now, timezone),
    run: async ({ now, timezone }) => {
      await sendSnowAlerts(db, notifier, weather, timezone, now);
    },
  };
}
