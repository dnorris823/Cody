import type { ThemeTouches } from "./touches.ts";

// The touches of a theme with no picture. Each one draws nothing.

const Nothing = () => null;

export const plainTouches: ThemeTouches = {
  // Nobody sees it. A theme with `bare` has no slider for the time of day.
  skyAt: (_theme, mode) => (mode === "dark" ? "#1b1b1b" : "#ffffff"),
  HourView: Nothing,
  Ambient: Nothing,
  DoneMark: Nothing,
  Rest: Nothing,
  DayLine: Nothing,
  DayMark: Nothing,
  markDrop: () => 0,
  Print: Nothing,
  HeadPrint: Nothing,
};
