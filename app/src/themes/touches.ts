import type { ComponentType } from "react";
import type { Mode, ThemeId } from "../../shared/themes.ts";
import type { SceneTime } from "./hour.ts";

// A theme's special touches: the parts of a theme that CSS tokens can't do on
// their own. Each one is optional. A theme without one gets today's behaviour.
// See "Special touches" in app/DESIGN.md.

export interface CelebrationProps {
  mode: Mode;
  /** How long the celebration stays mounted. Finish the animation inside it. */
  durationMs: number;
}

export interface DoneMarkProps {
  mode: Mode;
  /** The theme on screen, for a touch that several themes share. */
  theme: ThemeId;
  /** The person asked for less motion. Show the end state with no animation. */
  reducedMotion: boolean;
  /** How long the mark stays mounted after the chore is marked done. */
  durationMs: number;
}

export interface AmbientProps {
  mode: Mode;
  theme: ThemeId;
  reducedMotion: boolean;
  /**
   * The signed-in person's day at a glance. It loads only when called, so an
   * Ambient that doesn't need it costs nothing.
   */
  loadDay: () => Promise<DayBrief>;
}

export interface RestProps {
  mode: Mode;
  theme: ThemeId;
}

/** The pages that have a small picture of their own, and an empty day. */
export type PrintName =
  | "list"
  | "calendar"
  | "plans"
  | "areas"
  | "notes"
  | "tell"
  | "reset"
  | "check"
  | "costs"
  | "brief"
  | "me"
  | "history"
  | "themes"
  | "weather"
  | "settings"
  | "perks"
  | "one"
  | "day";
export interface PrintProps extends RestProps {
  name: PrintName;
  n?: number;
}

export interface DayLineProps extends RestProps {
  /** Your minutes on each of the seven days, today first. */
  minutes: readonly number[];
  /** The size to draw at, in pixels. The picture stretches a little to fit. */
  width: number;
  height: number;
  /** What is left of the first day, and right of the last one. Neither belongs to a day. */
  lead: number;
  tail: number;
}

/** What an Ambient touch can know about today, from the summary endpoint. */
export interface DayBrief {
  /** The signed-in person's first name. */
  name: string;
  /** Chores due for them now. */
  dueTonight: number;
  /** Their minimum-evening chores, and how many are done. */
  minimum: { total: number; done: number };
  /** Their point balance. Null when they have points off, so show nothing about them. */
  points: number | null;
}

export interface ThemeTouches {
  /**
   * The colour of the theme's sky at a time, for a theme with a picture that follows the
   * clock. It is what puts "Time of day" on the Themes page, and it colours that slider. Null when
   * this mode has only one light. The picture asks `useSceneTime` in hour.ts for its time.
   */
  skyAt?: (theme: ThemeId, mode: Mode, time: SceneTime) => string | null;
  /**
   * The weather in a few words, beside the date on Today, for a theme whose picture shows
   * the weather. It is what puts the weather and the town on the Themes page. The words are
   * always the real weather. See `useWeather` in lib/weather.ts.
   */
  Weather?: ComponentType;
  /** Its pictures dress up for a holiday. It puts the holidays on the Themes page. */
  holidays?: true;
  /** A small piece of the picture over the controls, so each one shows what it does. */
  HourView?: ComponentType<RestProps>;
  /**
   * Plays when a chore's surprise is a celebration. The default is confetti in
   * the theme's --celebrate-1 to --celebrate-5. Never mounted when the person
   * asked for less motion.
   */
  Celebration?: ComponentType<CelebrationProps>;
  /**
   * Shows inside a chore row, and on the chore's page, for a moment after it is
   * marked done. The row also carries the class `just-done` for that moment, so
   * a theme can animate with CSS alone. The default is no mark: the check fills.
   */
  DoneMark?: ComponentType<DoneMarkProps>;
  /**
   * A picture for a list with nothing left on it: Summary's "Yours tonight",
   * "Just one" after the last chore, and Check with nothing to check. The
   * page's own words stay under it. The default is the words alone.
   */
  Rest?: ComponentType<RestProps>;
  /**
   * The picture on the first page's line of seven days. A fuller day has more of it, such
   * as a higher ridge. The default is a bar for each day.
   */
  DayLine?: ComponentType<DayLineProps>;
  /** What stands on the line over the chosen day. It travels when you pick another. */
  DayMark?: ComponentType<RestProps>;
  /** How far down the line the mark stands on a day with this many minutes, in pixels. */
  markDrop?: (minutes: number, theme: ThemeId) => number;
  /**
   * A small picture for a list with nothing in it. `name` is the page, or "day" for a day
   * with nothing on it, and then `n` picks one of several.
   */
  Print?: ComponentType<PrintProps>;
  /** A small picture beside the title of every main page but Today. */
  HeadPrint?: ComponentType<RestProps>;
  /**
   * Mounted once for the whole app while the theme is active. Use it for a
   * touch that needs code, such as a tint that follows the time of day. Set CSS
   * variables on document.documentElement and remove them when it unmounts.
   */
  Ambient?: ComponentType<AmbientProps>;
}
