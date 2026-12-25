import type { PrintName } from "../touches.ts";
import type { PnwTheme } from "./light.ts";

// The small prints. Each page has one of its own, and an empty list shows one too. They
// load with the page that shows them. Their files start with "rp-", "op-" and "bp-".

const PRINTS: Record<
  PnwTheme,
  Record<Exclude<PrintName, "day">, string> & { day: readonly string[] }
> = {
  rainier: {
    list: "rp-sign",
    calendar: "rp-lupine",
    plans: "rp-boots",
    areas: "rp-cabin",
    notes: "rp-chickadee",
    tell: "rp-cup",
    reset: "rp-trillium",
    check: "rp-goat",
    me: "rp-cone",
    history: "rp-lantern",
    themes: "rp-lupine",
    settings: "rp-cone",
    perks: "rp-cup",
    one: "rp-lantern",
    day: ["rp-trillium", "rp-cone", "rp-lupine", "rp-chickadee"],
  },
  "orcas-island": {
    list: "op-heron",
    calendar: "op-shell",
    plans: "op-kayak",
    areas: "op-light",
    notes: "op-puffin",
    tell: "op-jelly",
    reset: "op-star",
    check: "op-crab",
    me: "op-seal",
    history: "op-shell",
    themes: "op-puffin",
    settings: "op-star",
    perks: "op-seal",
    one: "op-light",
    day: ["op-star", "op-shell", "op-crab", "op-puffin"],
  },
  bainbridge: {
    list: "bp-gull",
    calendar: "bp-bell",
    plans: "bp-bike",
    areas: "bp-buoy",
    notes: "bp-oyster",
    tell: "bp-thermos",
    reset: "bp-rope",
    check: "bp-crab",
    me: "bp-boat",
    history: "bp-rope",
    themes: "bp-gull",
    settings: "bp-berry",
    perks: "bp-thermos",
    one: "bp-bell",
    day: ["bp-berry", "bp-oyster", "bp-crab", "bp-rope"],
  },
};

/** The print in a page's header. */
export const headPrint = (theme: PnwTheme, name: Exclude<PrintName, "day">): string =>
  PRINTS[theme][name];

/** The print for an empty list. It is never the one in the header over it. */
export function emptyPrint(theme: PnwTheme, name: PrintName, n = 0): string {
  const { day, ...pages } = PRINTS[theme];
  if (name === "day") return day[n % day.length] as string;
  // "Just one" has no header, so it shows its own.
  if (name === "one") return pages.one;
  const others = day.filter((art) => art !== pages[name]);
  return others[Object.keys(pages).indexOf(name) % others.length] as string;
}

/** The page an address belongs to: "/plans/12" is the page about plans. */
const PLACES: Array<[RegExp, Exclude<PrintName, "day">]> = [
  [/^\/(areas|chores\/areas)/, "areas"],
  [/^\/(list|chores)/, "list"],
  [/^\/calendar/, "calendar"],
  [/^\/plans/, "plans"],
  [/^\/notes/, "notes"],
  [/^\/tell/, "tell"],
  [/^\/reset/, "reset"],
  [/^\/check/, "check"],
  [/^\/me/, "me"],
  [/^\/history/, "history"],
  [/^\/themes/, "themes"],
  [/^\/settings/, "settings"],
  [/^\/perks/, "perks"],
];
export const placeOf = (path: string): Exclude<PrintName, "day"> | undefined =>
  PLACES.find(([is]) => is.test(path))?.[1];
