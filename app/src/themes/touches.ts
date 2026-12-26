import type { ComponentType } from "react";
import type { Mode, ThemeId } from "../../shared/themes.ts";
import type { SceneTime } from "./hour.ts";

// A theme's special touches: the parts of a theme that CSS tokens can't do on
// their own. Every theme has all of them. See "Special touches" in app/DESIGN.md.

export interface DoneMarkProps {
  mode: Mode;
  /** The theme on screen, for a touch that several themes share. */
  theme: ThemeId;
  /** The person asked for less motion. Show the end state with no animation. */
  reducedMotion: boolean;
}

export interface AmbientProps {
  mode: Mode;
  theme: ThemeId;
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

export interface ThemeTouches {
  /**
   * The colour of the theme's sky at a time. It colours the slider for the time of day on
   * the Themes page. The picture asks `useSceneTime` in hour.ts for its time.
   */
  skyAt: (theme: ThemeId, mode: Mode, time: SceneTime) => string;
  /** A small piece of the picture over the controls, so each one shows what it does. */
  HourView: ComponentType<RestProps>;
  /**
   * Shows inside a chore row, and on the chore's page, for a moment after it is
   * marked done. The row also carries the class `just-done` for that moment, so
   * a theme can animate with CSS too.
   */
  DoneMark: ComponentType<DoneMarkProps>;
  /**
   * A picture for a list with nothing left on it: "Yours tonight" on Today,
   * "Just one" after the last chore, and Check with nothing to check. The
   * page's own words stay under it.
   */
  Rest: ComponentType<RestProps>;
  /**
   * The picture on the first page's line of seven days. A fuller day has more of it, such
   * as a higher ridge.
   */
  DayLine: ComponentType<DayLineProps>;
  /** What stands on the line over the chosen day. It travels when you pick another. */
  DayMark: ComponentType<RestProps>;
  /** How far down the line the mark stands on a day with this many minutes, in pixels. */
  markDrop: (minutes: number, theme: ThemeId) => number;
  /**
   * A small picture for a list with nothing in it. `name` is the page, or "day" for a day
   * with nothing on it, and then `n` picks one of several.
   */
  Print: ComponentType<PrintProps>;
  /** A small picture beside the title of every main page but Today. */
  HeadPrint: ComponentType<RestProps>;
  /**
   * Mounted once for the whole app while the theme is active. Use it for a
   * touch that needs code, such as a tint that follows the time of day. Set CSS
   * variables on document.documentElement and remove them when it unmounts.
   */
  Ambient: ComponentType<AmbientProps>;
}
