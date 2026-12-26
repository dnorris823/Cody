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
    costs: "rp-chickadee",
    brief: "rp-cup",
    me: "rp-cone",
    history: "rp-lantern",
    themes: "rp-lupine",
    weather: "rp-lantern",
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
    costs: "op-shell",
    brief: "op-heron",
    me: "op-seal",
    history: "op-shell",
    themes: "op-puffin",
    weather: "op-light",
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
    costs: "bp-oyster",
    brief: "bp-thermos",
    me: "bp-boat",
    history: "bp-rope",
    themes: "bp-gull",
    weather: "bp-bell",
    settings: "bp-berry",
    perks: "bp-thermos",
    one: "bp-bell",
    day: ["bp-berry", "bp-oyster", "bp-crab", "bp-rope"],
  },
};

type Page = Exclude<PrintName, "day">;
/** A holiday's prints take turns, so pages next to each other in the menu differ. */
const inTurn = (prints: readonly string[], n: number) => prints[n % prints.length] as string;
const turnOf = (theme: PnwTheme, name: Page) => Object.keys(PRINTS[theme]).indexOf(name);

/** The print in a page's header. `festive` are the holiday's, while there is one. */
export const headPrint = (theme: PnwTheme, name: Page, festive?: readonly string[]): string =>
  festive ? inTurn(festive, turnOf(theme, name)) : PRINTS[theme][name];

/** The print for an empty list. It is never the one in the header over it. */
export function emptyPrint(
  theme: PnwTheme,
  name: PrintName,
  n = 0,
  festive?: readonly string[],
): string {
  if (festive) return inTurn(festive, name === "day" ? n : turnOf(theme, name) + 1);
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
  [/^\/costs/, "costs"],
  [/^\/brief/, "brief"],
  [/^\/me/, "me"],
  [/^\/history/, "history"],
  [/^\/themes/, "themes"],
  [/^\/weather/, "weather"],
  [/^\/settings/, "settings"],
  [/^\/perks/, "perks"],
];
export const placeOf = (path: string): Exclude<PrintName, "day"> | undefined =>
  PLACES.find(([is]) => is.test(path))?.[1];
