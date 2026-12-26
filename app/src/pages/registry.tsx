// Every page in the app, in one list.
//
// To add a page: write a component in this folder, then add one entry here.
// The router, the phone's bar and the menu all read this list, through usePages,
// so nothing else needs to change. The menu keeps the order of this list.
//
//   nav: "bar"     in the bar on a phone, next to Add, Menu and Cody (keep it to two),
//                  and first in the menu
//   nav: "home"    in the menu, with the pages about the home
//   nav: "cody"    in the menu, under "With Cody"
//   nav: "you"     in the menu, under "You and the app"
//   nav: "hidden"  routed but not listed, for detail pages

import type { ComponentType } from "react";
import type { IconName } from "../components/Icon.tsx";
import { AreaPage } from "./AreaPage.tsx";
import { AreasPage } from "./AreasPage.tsx";
import { BriefPage } from "./BriefPage.tsx";
import { BriefSettingsPage } from "./BriefSettingsPage.tsx";
import { CalendarPage } from "./CalendarPage.tsx";
import { CheckPage } from "./CheckPage.tsx";
import { ChorePage } from "./ChorePage.tsx";
import { CostsPage } from "./CostsPage.tsx";
import { GroceriesPage } from "./GroceriesPage.tsx";
import { HistoryPage } from "./HistoryPage.tsx";
import { JustOnePage } from "./JustOnePage.tsx";
import { ListPage } from "./ListPage.tsx";
import { MealsPage } from "./MealsPage.tsx";
import { MePage } from "./MePage.tsx";
import { NotesPage } from "./NotesPage.tsx";
import { PastBriefsPage } from "./PastBriefsPage.tsx";
import { PerksPage } from "./PerksPage.tsx";
import { PlanPage } from "./PlanPage.tsx";
import { PlansPage } from "./PlansPage.tsx";
import { ResetPage } from "./ResetPage.tsx";
import { SettingsPage } from "./SettingsPage.tsx";
import { TellPage } from "./TellPage.tsx";
import { ThemesPage } from "./ThemesPage.tsx";
import { TodayPage } from "./TodayPage.tsx";
import { WeatherPage } from "./WeatherPage.tsx";

export interface PageDef {
  path: string;
  title: string;
  /** Its name in the menu, when the title is too long for one line there. */
  short?: string;
  description: string;
  icon: IconName;
  nav: "bar" | "home" | "cody" | "you" | "hidden";
  /** For a details page: the page in the menu that stays lit. */
  parent?: string;
  /** Only for people who have points and perks on. Everyone else goes to Today. */
  needsPoints?: true;
  component: ComponentType;
}

export const pages: PageDef[] = [
  {
    path: "/",
    title: "Today",
    description: "Tonight, and the days ahead",
    icon: "today",
    nav: "bar",
    component: TodayPage,
  },
  {
    path: "/list",
    title: "List",
    description: "Every chore and task, and your views",
    icon: "list",
    nav: "bar",
    component: ListPage,
  },
  {
    path: "/groceries",
    title: "Groceries",
    description: "What to buy, by store and by section. It works without a signal",
    icon: "groceries",
    nav: "home",
    component: GroceriesPage,
  },
  {
    path: "/meals",
    title: "Meals",
    description: "Dinner for the next evenings, and the ones you usually make",
    icon: "meals",
    nav: "home",
    component: MealsPage,
  },
  {
    path: "/calendar",
    title: "Calendar",
    description: "The day, the week or the month in full, and which calendars show",
    icon: "calendar",
    nav: "home",
    component: CalendarPage,
  },
  {
    path: "/weather",
    title: "Weather",
    description: "The next hours and days, warnings, the air, mountains and tides",
    icon: "weather",
    nav: "home",
    component: WeatherPage,
  },
  {
    path: "/plans",
    title: "Plans",
    description: "Trips, birthdays and visits, and going away",
    icon: "plan",
    nav: "home",
    component: PlansPage,
  },
  {
    path: "/areas",
    title: "Areas",
    description: "Who looks after what, and what comes next there",
    icon: "home",
    nav: "home",
    component: AreasPage,
  },
  {
    path: "/notes",
    title: "Notes",
    description: "What Cody knows, in plain words you can edit",
    icon: "notes",
    nav: "home",
    component: NotesPage,
  },
  {
    path: "/one",
    title: "Just one",
    description: "One chore at a time, so there is nothing to choose",
    icon: "one",
    nav: "home",
    component: JustOnePage,
  },
  {
    path: "/brief",
    title: "Your brief",
    description: "Your morning and weekly briefs, the earlier ones, and what is in them",
    icon: "brief",
    nav: "cody",
    component: BriefPage,
  },
  {
    path: "/tell",
    title: "Tell Cody",
    description: "Say everything on your mind, and Cody sets it up",
    icon: "mic",
    nav: "cody",
    component: TellPage,
  },
  {
    path: "/reset",
    title: "Sunday reset",
    description: "Talk the week through, and Cody writes it up",
    icon: "talk",
    nav: "cody",
    component: ResetPage,
  },
  {
    path: "/check",
    title: "Check what Cody made",
    short: "Check its work",
    description: "Keep, fix or remove what Cody made for the house",
    icon: "checklist",
    nav: "cody",
    component: CheckPage,
  },
  {
    path: "/costs",
    title: "What Cody costs",
    short: "Costs",
    description: "What Cody has spent, on what, and how close it is to the limit",
    icon: "costs",
    nav: "cody",
    component: CostsPage,
  },
  {
    path: "/me",
    title: "You",
    description: "Your totals, and what you signed in as",
    icon: "me",
    nav: "you",
    component: MePage,
  },
  {
    path: "/history",
    title: "History",
    description: "What changed, with undo and high fives",
    icon: "history",
    nav: "you",
    component: HistoryPage,
  },
  {
    path: "/themes",
    title: "Themes",
    description: "How Cody looks: the theme, light or dark, and its picture",
    icon: "themes",
    nav: "you",
    component: ThemesPage,
  },
  {
    path: "/settings",
    title: "Settings",
    description: "Notifications, plans, chat and Cody",
    icon: "settings",
    nav: "you",
    component: SettingsPage,
  },
  {
    path: "/perks",
    title: "Perks",
    description: "Spend points on what the family agreed on",
    icon: "perks",
    nav: "you",
    needsPoints: true,
    component: PerksPage,
  },
  {
    path: "/brief/settings",
    title: "Customize your brief",
    description: "What is in your briefs, what Cody is told, and when they come",
    icon: "brief",
    nav: "hidden",
    parent: "/brief",
    component: BriefSettingsPage,
  },
  {
    path: "/brief/all",
    title: "Earlier briefs",
    description: "Every brief Cody wrote for you, by month, with a search",
    icon: "brief",
    nav: "hidden",
    parent: "/brief",
    component: PastBriefsPage,
  },
  {
    path: "/brief/:id",
    title: "Brief",
    description: "One brief",
    icon: "brief",
    nav: "hidden",
    parent: "/brief",
    component: BriefPage,
  },
  {
    path: "/chores/:id",
    title: "Chore",
    description: "One chore and all its settings",
    icon: "chores",
    nav: "hidden",
    parent: "/list",
    component: ChorePage,
  },
  {
    path: "/chores/areas/:id",
    title: "Area",
    description: "One area, what it covers and its chores",
    icon: "chores",
    nav: "hidden",
    parent: "/areas",
    component: AreaPage,
  },
  {
    path: "/plans/:id",
    title: "Plan",
    description: "One event and everything to do before it",
    icon: "chores",
    nav: "hidden",
    parent: "/plans",
    component: PlanPage,
  },
];

/** The menu's groups, in order. The first has no heading, because it is what people open most. */
export const MENU_GROUPS: ReadonlyArray<{
  title: string | null;
  navs: ReadonlyArray<PageDef["nav"]>;
}> = [
  { title: null, navs: ["bar", "home"] },
  { title: "With Cody", navs: ["cody"] },
  { title: "You and the app", navs: ["you"] },
];

/** An address that ends in this opens the menu on a phone. A computer always shows it. */
export const MENU_HASH = "#menu";

/** A brief's notification from before December 26, 2026 leads to /?brief, on any first page. */
export const isOldBriefAddress = (path: string, search: string): boolean =>
  path === "/" && new URLSearchParams(search).has("brief");

/**
 * Where an address from before the first page changed goes now. Saved icons, links in the
 * chat and old notifications still use them. Null for an address that is still a page, or
 * never was one.
 */
export function movedAddress(path: string, search: string, hash: string): string | null {
  const params = new URLSearchParams(search);
  switch (path) {
    case "/today":
    case "/family":
      return `/${search}${hash}`;
    case "/more":
      return `/${MENU_HASH}`;
    case "/theme":
      return "/themes";
    case "/settings":
      return ["#theme", "#themes", "#look"].includes(hash) ? "/themes" : null;
    case "/house":
      return hash === "#plans" ? "/plans" : "/areas";
    case "/chores": {
      const tab = params.get("tab");
      if (tab === "areas") return "/areas";
      if (tab === "plans") return "/plans";
      return `/list${search}${hash}`;
    }
    default:
      return null;
  }
}
