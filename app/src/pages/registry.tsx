// Every page in the app, in one list.
//
// To add a page: write a component in this folder, then add one entry here.
// The router, the desktop sidebar, the phone bottom bar and the More page all
// read this list, through usePages, so nothing else needs to change.
//
//   nav: "primary"   sidebar and the phone bottom bar (keep it to four)
//   nav: "secondary" sidebar and the More page on phones
//   nav: "hidden"    routed but not listed, for detail pages

import type { ComponentType } from "react";
import type { IconName } from "../components/Icon.tsx";
import { AreaPage } from "./AreaPage.tsx";
import { CalendarPage } from "./CalendarPage.tsx";
import { CheckPage } from "./CheckPage.tsx";
import { ChorePage } from "./ChorePage.tsx";
import { ChoresPage } from "./ChoresPage.tsx";
import { FamilyPage } from "./FamilyPage.tsx";
import { HistoryPage } from "./HistoryPage.tsx";
import { JustOnePage } from "./JustOnePage.tsx";
import { ListPage } from "./ListPage.tsx";
import { MePage } from "./MePage.tsx";
import { MorePage } from "./MorePage.tsx";
import { NotesPage } from "./NotesPage.tsx";
import { PerksPage } from "./PerksPage.tsx";
import { PlanPage } from "./PlanPage.tsx";
import { ResetPage } from "./ResetPage.tsx";
import { SettingsPage } from "./SettingsPage.tsx";
import { SummaryPage } from "./SummaryPage.tsx";
import { TellPage } from "./TellPage.tsx";
import { TodayPage } from "./TodayPage.tsx";

export interface PageDef {
  path: string;
  title: string;
  description: string;
  icon: IconName;
  nav: "primary" | "secondary" | "hidden";
  /** For a details page at a path of its own: the page whose tab stays lit. */
  parent?: string;
  /** Only for people who have points and perks on. Everyone else goes to Summary. */
  needsPoints?: true;
  component: ComponentType;
}

export const pages: PageDef[] = [
  {
    path: "/",
    title: "Summary",
    description: "Tonight's list and this week's wins",
    icon: "home",
    nav: "primary",
    component: SummaryPage,
  },
  {
    path: "/chores",
    title: "Chores",
    description: "Areas, owners and who does what",
    icon: "chores",
    nav: "primary",
    component: ChoresPage,
  },
  {
    path: "/calendar",
    title: "Calendar",
    description: "Both calendars, read-only",
    icon: "calendar",
    nav: "primary",
    component: CalendarPage,
  },
  {
    path: "/family",
    title: "Family",
    description: "Everyone at a glance",
    icon: "family",
    nav: "primary",
    component: FamilyPage,
  },
  {
    path: "/tell",
    title: "Tell Cody",
    description: "Say everything on your mind, and Cody sets it up",
    icon: "mic",
    nav: "secondary",
    component: TellPage,
  },
  {
    path: "/check",
    title: "Check what Cody made",
    description: "Keep, fix or remove what Cody made for the house",
    icon: "checklist",
    nav: "secondary",
    component: CheckPage,
  },
  {
    path: "/reset",
    title: "Sunday reset",
    description: "Talk the week through, and Cody writes it up",
    icon: "talk",
    nav: "secondary",
    component: ResetPage,
  },
  {
    path: "/notes",
    title: "Notes",
    description: "What Cody knows, in plain words you can edit",
    icon: "notes",
    nav: "secondary",
    component: NotesPage,
  },
  {
    path: "/perks",
    title: "Perks",
    description: "Spend points on what the family agreed on",
    icon: "perks",
    nav: "secondary",
    needsPoints: true,
    component: PerksPage,
  },
  {
    path: "/history",
    title: "History",
    description: "Every change, by whom and when",
    icon: "history",
    nav: "secondary",
    component: HistoryPage,
  },
  {
    path: "/me",
    title: "Me",
    description: "Your profile and your chores",
    icon: "me",
    nav: "secondary",
    component: MePage,
  },
  {
    path: "/settings",
    title: "Settings",
    description: "Family defaults and your overrides",
    icon: "settings",
    nav: "secondary",
    component: SettingsPage,
  },
  {
    path: "/more",
    title: "More",
    description: "Everything else",
    icon: "more",
    nav: "hidden",
    component: MorePage,
  },
  // The new first page. It takes the place of Summary once it is finished. See
  // docs/redesign/PLAN.md.
  {
    path: "/today",
    title: "Today",
    description: "Tonight, and the days ahead",
    icon: "home",
    nav: "hidden",
    component: TodayPage,
  },
  {
    path: "/list",
    title: "List",
    description: "Every chore and task, and your views",
    icon: "chores",
    nav: "hidden",
    component: ListPage,
  },
  {
    path: "/one",
    title: "Just one",
    description: "One chore at a time, so there is nothing to choose",
    icon: "chores",
    nav: "hidden",
    component: JustOnePage,
  },
  // Details pages sit under /chores, so the Chores tab stays lit on them.
  {
    path: "/chores/:id",
    title: "Chore",
    description: "One chore and all its settings",
    icon: "chores",
    nav: "hidden",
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
    parent: "/chores",
    component: PlanPage,
  },
];
