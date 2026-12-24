// Every page in the app, in one list.
//
// To add a page: write a component in this folder, then add one entry here.
// The router, the bar and the House page all read this list, through usePages,
// so nothing else needs to change.
//
//   nav: "bar"     in the bar on every page (keep it to three, next to Add and Cody)
//   nav: "house"   a link on the House page, under "Everything else"
//   nav: "hidden"  routed but not listed, for detail pages

import type { ComponentType } from "react";
import type { IconName } from "../components/Icon.tsx";
import { AreaPage } from "./AreaPage.tsx";
import { CalendarPage } from "./CalendarPage.tsx";
import { CheckPage } from "./CheckPage.tsx";
import { ChorePage } from "./ChorePage.tsx";
import { HistoryPage } from "./HistoryPage.tsx";
import { HousePage } from "./HousePage.tsx";
import { JustOnePage } from "./JustOnePage.tsx";
import { ListPage } from "./ListPage.tsx";
import { MePage } from "./MePage.tsx";
import { NotesPage } from "./NotesPage.tsx";
import { PerksPage } from "./PerksPage.tsx";
import { PlanPage } from "./PlanPage.tsx";
import { ResetPage } from "./ResetPage.tsx";
import { SettingsPage } from "./SettingsPage.tsx";
import { TellPage } from "./TellPage.tsx";
import { TodayPage } from "./TodayPage.tsx";

export interface PageDef {
  path: string;
  title: string;
  description: string;
  icon: IconName;
  nav: "bar" | "house" | "hidden";
  /** For a page that isn't in the bar: the one there that stays lit. The House by default. */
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
    path: "/house",
    title: "House",
    description: "Areas, plans and everything else",
    icon: "home",
    nav: "bar",
    component: HousePage,
  },
  {
    path: "/tell",
    title: "Tell Cody",
    description: "Say everything on your mind, and Cody sets it up",
    icon: "mic",
    nav: "house",
    component: TellPage,
  },
  {
    path: "/reset",
    title: "Sunday reset",
    description: "Talk the week through, and Cody writes it up",
    icon: "talk",
    nav: "house",
    component: ResetPage,
  },
  {
    path: "/check",
    title: "Check what Cody made",
    description: "Keep, fix or remove what Cody made for the house",
    icon: "checklist",
    nav: "house",
    component: CheckPage,
  },
  {
    path: "/calendar",
    title: "Calendar",
    description: "The day, the week or the month in full, and which calendars show",
    icon: "calendar",
    nav: "house",
    component: CalendarPage,
  },
  {
    path: "/notes",
    title: "Notes",
    description: "What Cody knows, in plain words you can edit",
    icon: "notes",
    nav: "house",
    component: NotesPage,
  },
  {
    path: "/history",
    title: "History",
    description: "What changed, with undo and high fives",
    icon: "history",
    nav: "house",
    component: HistoryPage,
  },
  {
    path: "/me",
    title: "You",
    description: "Your totals, and what you signed in as",
    icon: "me",
    nav: "house",
    component: MePage,
  },
  {
    path: "/perks",
    title: "Perks",
    description: "Spend points on what the family agreed on",
    icon: "perks",
    nav: "house",
    needsPoints: true,
    component: PerksPage,
  },
  {
    path: "/settings",
    title: "Settings",
    description: "Theme, notifications, calendars and Cody",
    icon: "settings",
    nav: "house",
    component: SettingsPage,
  },
  {
    path: "/one",
    title: "Just one",
    description: "One chore at a time, so there is nothing to choose",
    icon: "chores",
    nav: "hidden",
    parent: "/",
    component: JustOnePage,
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
    component: AreaPage,
  },
  {
    path: "/plans/:id",
    title: "Plan",
    description: "One event and everything to do before it",
    icon: "chores",
    nav: "hidden",
    component: PlanPage,
  },
];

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
      return "/house";
    case "/chores": {
      const tab = params.get("tab");
      if (tab === "areas") return "/house";
      if (tab === "plans") return "/house#plans";
      return `/list${search}${hash}`;
    }
    default:
      return null;
  }
}
