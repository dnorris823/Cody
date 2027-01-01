// Every behavior is a setting. The family sets a default, and each person can
// override it. A new setting is one entry here.

import { APP_ICONS, DEFAULT_ICON } from "./appIcons.ts";
import { CHAT_ASKS, DEFAULT_CHAT_ASKS } from "./chatAsks.ts";
import {
  CHAT_EFFORTS,
  CHAT_MODELS,
  DEFAULT_CHAT_EFFORT,
  DEFAULT_CHAT_MODEL,
} from "./chatModels.ts";
import { CHAT_STYLES, DEFAULT_CHAT_STYLE } from "./chatStyles.ts";
import { CODY_BUTTONS, DEFAULT_CODY_BUTTONS } from "./codyButtons.ts";
import { BY_CALENDAR, HOLIDAYS, NO_HOLIDAY } from "./holidays.ts";
import { DEFAULT_NOTE_FADING, DEFAULT_NOTE_SORTING, NOTE_FADING, NOTE_SORTING } from "./notes.ts";
import { APPEARANCES, DEFAULT_THEME, THEMES } from "./themes.ts";
import { OUTSIDE, PICTURE_WEATHER } from "./weather.ts";

export interface SettingChoice {
  value: string;
  label: string;
}

/**
 * The group a setting is in on the Settings page. "admin" settings come last, for whoever
 * runs Cody. "look" settings are on the Themes page, with controls of their own.
 */
export type SettingGroup =
  | "notifications"
  | "briefs"
  | "plans"
  | "chat"
  | "notes"
  | "points"
  | "look"
  | "admin";

/** The Settings page's groups, in order. Each one is a line until someone opens it. */
export const SETTING_GROUPS: ReadonlyArray<{ group: SettingGroup; title: string; about: string }> =
  [
    {
      group: "notifications",
      title: "Notifications",
      about: "The evening reminder, and what else to tell you",
    },
    { group: "briefs", title: "Briefs", about: "They have a page of their own" },
    { group: "plans", title: "Plans", about: "How early Cody offers one for an event" },
    { group: "chat", title: "Chat", about: "How Cody talks, and when it asks" },
    { group: "notes", title: "Notes", about: "Sorting a new one, and old ones" },
    { group: "points", title: "Points and perks", about: "Off until you turn them on" },
    { group: "admin", title: "For whoever runs Cody", about: "The model, the costs and the jobs" },
  ];

export interface SettingDef<T> {
  label: string;
  help: string;
  group: SettingGroup;
  default: T;
  /** "hour" is a time, or "clock" to follow the clock. */
  kind: "time" | "hour" | "boolean" | "number" | "choice";
  /** The smallest and largest value a number setting takes. */
  range?: { min: number; max: number };
  /** Every value a choice setting takes, in the order the page shows them. */
  choices?: readonly SettingChoice[];
  /** Each person sets this for themselves, so there is no family default to change. */
  personal?: true;
  /** One value for the whole family, so nobody has their own. */
  familyOnly?: true;
  /**
   * A personal switch that starts on for the person who was added first, because they set
   * Cody up. `default` is for everyone after them.
   */
  onForFirstPerson?: true;
  /** Hidden from a person who has points and perks off. */
  needsPoints?: true;
}

/** How a brief arrives: on a schedule, only when asked for, or never. */
export type BriefMode = "scheduled" | "on-demand" | "off";

const BRIEF_MODES = [
  { value: "scheduled", label: "On" },
  { value: "on-demand", label: "Only when I ask" },
  { value: "off", label: "Off" },
] as const satisfies ReadonlyArray<{ value: BriefMode; label: string }>;

/** What Cody does with an event on the calendar that could use a plan. */
export type OfferMode = "ask" | "offer" | "draft";

const OFFER_MODES = [
  { value: "ask", label: "Wait until I ask" },
  { value: "offer", label: "Offer a plan" },
  { value: "draft", label: "Draft a plan" },
] as const satisfies ReadonlyArray<{ value: OfferMode; label: string }>;

const PICTURE_WEATHERS: readonly SettingChoice[] = [
  { value: OUTSIDE, label: "Follow the weather outside" },
  ...Object.entries(PICTURE_WEATHER).map(([value, { label }]) => ({ value, label })),
];

const PICTURE_HOLIDAYS: readonly SettingChoice[] = [
  { value: BY_CALENDAR, label: "Follow the calendar" },
  { value: NO_HOLIDAY, label: "No holiday art" },
  ...Object.entries(HOLIDAYS).map(([value, { label }]) => ({ value, label })),
];

/** How many weeks before one kind of event Cody offers a plan for it. */
const offerWeeks = (what: string, weeks: number) =>
  ({
    label: `Offer ${what} this early`,
    help: "Weeks before the first day.",
    group: "plans",
    default: weeks,
    kind: "number",
    range: { min: 1, max: 26 },
  }) satisfies SettingDef<number>;

export const SETTINGS = {
  eveningNudge: {
    label: "Evening nudge",
    help: "One notification with tonight's chores and tasks. Nothing is sent if nothing is due.",
    group: "notifications",
    default: true,
    kind: "boolean",
  } satisfies SettingDef<boolean>,
  nudgeTime: {
    label: "Nudge time",
    help: "When the evening nudge arrives. Before the couch works best.",
    group: "notifications",
    default: "20:00",
    kind: "time",
  } satisfies SettingDef<string>,
  taskNudgeDays: {
    label: "Days of warning for a task",
    help: "How many days before a task is due the evening nudge starts to name it. 0 means on the day.",
    group: "notifications",
    default: 3,
    kind: "number",
    range: { min: 0, max: 60 },
  } satisfies SettingDef<number>,
  resetNudge: {
    label: "Sunday reset",
    help: "One notification on Sunday to plan the week together. Nothing is sent once someone has done it.",
    group: "notifications",
    default: true,
    kind: "boolean",
  } satisfies SettingDef<boolean>,
  resetNudgeTime: {
    label: "Sunday reset time",
    help: "When it arrives on Sunday.",
    group: "notifications",
    default: "18:00",
    kind: "time",
  } satisfies SettingDef<string>,
  notifyOnAssign: {
    label: "Tell me when I'm assigned a chore",
    help: "A notification when someone gives you a chore, a task or an area.",
    group: "notifications",
    default: true,
    kind: "boolean",
  } satisfies SettingDef<boolean>,
  notifyOnChoreStart: {
    label: "Tell me when someone starts a chore",
    help: "A notification when someone else starts a chore, so you can join in.",
    group: "notifications",
    default: false,
    kind: "boolean",
  } satisfies SettingDef<boolean>,
  notifyOnHighFive: {
    label: "Tell me when someone high-fives me",
    help: "A notification when someone high-fives a chore you did.",
    group: "notifications",
    default: true,
    kind: "boolean",
  } satisfies SettingDef<boolean>,
  notifyOnPerkBought: {
    label: "Tell me when someone buys a perk",
    help: "A notification when someone else spends points on a perk. They may use it later.",
    group: "notifications",
    default: false,
    kind: "boolean",
    needsPoints: true,
  } satisfies SettingDef<boolean>,
  notifyOnPerkUsed: {
    label: "Tell me when someone uses a perk",
    help: "A notification when someone else uses a perk they bought, so you know to honor it.",
    group: "notifications",
    default: true,
    kind: "boolean",
    needsPoints: true,
  } satisfies SettingDef<boolean>,
  notifyOnNewPerks: {
    label: "Tell me about new perks",
    help: "One notification when a new set of perks goes on sale.",
    group: "notifications",
    default: false,
    kind: "boolean",
    needsPoints: true,
  } satisfies SettingDef<boolean>,
  notifyOnSnow: {
    label: "Tell me about snow",
    help: "One notification when snow is coming to the family's town and it will be under 32°. It comes at about 6 PM the evening before, or the same day if the forecast changes.",
    group: "notifications",
    default: false,
    kind: "boolean",
    personal: true,
    onForFirstPerson: true,
  } satisfies SettingDef<boolean>,
  notifyOnFeedback: {
    label: "Tell me when my feedback is live",
    help: "One notification when something you asked for with the Feedback tab is done and in Cody.",
    group: "notifications",
    default: true,
    kind: "boolean",
  } satisfies SettingDef<boolean>,
  morningBrief: {
    label: "Morning brief",
    help: "For whoever hasn't picked their own on the page Your brief. Only when I ask puts a button on that page.",
    group: "briefs",
    default: "scheduled",
    kind: "choice",
    choices: BRIEF_MODES,
  } satisfies SettingDef<string>,
  briefTime: {
    label: "Morning brief time",
    help: "When the morning brief arrives. One more than 3 hours late is skipped.",
    group: "briefs",
    default: "07:00",
    kind: "time",
  } satisfies SettingDef<string>,
  weeklyBrief: {
    label: "Weekly brief",
    help: "The week ahead and the week just done. It comes on Sunday, unless somebody picked another day.",
    group: "briefs",
    default: "scheduled",
    kind: "choice",
    choices: BRIEF_MODES,
  } satisfies SettingDef<string>,
  weeklyBriefTime: {
    label: "Weekly brief time",
    help: "When the weekly brief arrives.",
    group: "briefs",
    default: "18:00",
    kind: "time",
  } satisfies SettingDef<string>,
  planOffers: {
    label: "When Cody spots an event",
    help: "Cody looks for trips, birthdays and the like on the calendar. Offer asks on the Today page. Draft also writes the list ahead of time, which costs a few cents each.",
    group: "plans",
    default: "offer",
    kind: "choice",
    choices: OFFER_MODES,
  } satisfies SettingDef<string>,
  offerTripWeeks: offerWeeks("trips", 6),
  offerBirthdayWeeks: offerWeeks("birthdays", 3),
  offerHolidayWeeks: offerWeeks("holidays", 4),
  offerVisitorsWeeks: offerWeeks("visitors", 2),
  offerSchoolWeeks: offerWeeks("school events", 3),
  // Read it with showsPoints in server/repo.ts, or useShowsPoints in the frontend.
  showPoints: {
    label: "Show points and perks",
    help: "Each chore shows what it pays, and the Perks page is where you spend it. Points add up while this is off, so nothing is lost. If someone uses a perk that needs you, Cody still tells you.",
    group: "points",
    default: false,
    kind: "boolean",
    personal: true,
  } satisfies SettingDef<boolean>,
  perkSpendLimit: {
    label: "Most a perk may cost in money",
    help: "Cody never suggests a perk that needs buying something over this many dollars. 0 means nothing that costs money.",
    group: "points",
    default: 20,
    kind: "number",
    range: { min: 0, max: 1000 },
    needsPoints: true,
  } satisfies SettingDef<number>,
  chatModel: {
    label: "Chat model",
    help: "The model a new chat starts on. You can change it in any chat. Bigger models cost more. Anthropic keeps what goes to Opus 5.6 for 30 days.",
    group: "admin",
    default: DEFAULT_CHAT_MODEL,
    kind: "choice",
    choices: CHAT_MODELS,
  } satisfies SettingDef<string>,
  chatEffort: {
    label: "Chat thinking",
    help: "How long Cody thinks before a new chat's answers. More thinking is slower and costs more.",
    group: "admin",
    default: DEFAULT_CHAT_EFFORT,
    kind: "choice",
    choices: CHAT_EFFORTS,
  } satisfies SettingDef<string>,
  // Read it with monthlyLimit in server/costs.ts.
  monthlyLimit: {
    label: "Monthly limit",
    help: "In dollars, for the whole family. The costs page measures against it. Cody keeps working past it. The limit that stops Cody is in the Anthropic console.",
    group: "admin",
    default: 40,
    kind: "number",
    range: { min: 1, max: 1000 },
    familyOnly: true,
  } satisfies SettingDef<number>,
  notifyOnLimit: {
    label: "Tell me when Cody nears its limit",
    help: "One notification at 80% of the monthly limit and one at 100%, each once a month.",
    group: "admin",
    default: false,
    kind: "boolean",
    personal: true,
    onForFirstPerson: true,
  } satisfies SettingDef<boolean>,
  chatStyle: {
    label: "How Cody talks in chat",
    help: "Only Cody's chat replies change. Chores, notes and everything else Cody writes for you stay plain.",
    group: "chat",
    default: DEFAULT_CHAT_STYLE,
    kind: "choice",
    choices: CHAT_STYLES,
  } satisfies SettingDef<string>,
  // Read it with asksOf in server/agent/asking.ts.
  chatAsks: {
    label: "Before Cody changes something in chat",
    help: "A change that waits shows as a card with Do it and Leave it. Every other one shows Undo.",
    group: "chat",
    default: DEFAULT_CHAT_ASKS,
    kind: "choice",
    choices: CHAT_ASKS,
  } satisfies SettingDef<string>,
  codyButtons: {
    label: "What a Cody button shows",
    help: "For the buttons with a spark on notes, steps, dinners, plans and perks.",
    group: "chat",
    default: DEFAULT_CODY_BUTTONS,
    kind: "choice",
    choices: CODY_BUTTONS,
  } satisfies SettingDef<string>,
  noteSorting: {
    label: "When you save a note",
    help: "Cody can name it, give it a label and find the tasks and groceries in it. That sends the note to Cody's AI. Tasks and groceries are on lists that everybody here reads, so anything that looks private waits for your tap.",
    group: "notes",
    default: DEFAULT_NOTE_SORTING,
    kind: "choice",
    choices: NOTE_SORTING,
  } satisfies SettingDef<string>,
  noteFading: {
    label: "Notes you haven't touched in 60 days",
    help: "Nothing is ever deleted. The search finds every note, and a pinned one never gets old.",
    group: "notes",
    default: DEFAULT_NOTE_FADING,
    kind: "choice",
    choices: NOTE_FADING,
  } satisfies SettingDef<string>,
  theme: {
    label: "Theme",
    help: "Colour, type, shape and motion. Each theme has a light and a dark version.",
    group: "look",
    default: DEFAULT_THEME,
    kind: "choice",
    choices: THEMES,
  } satisfies SettingDef<string>,
  appearance: {
    label: "Light or dark",
    help: "Auto follows the phone.",
    group: "look",
    default: "auto",
    kind: "choice",
    choices: APPEARANCES,
  } satisfies SettingDef<string>,
  // Read it with useSceneTime in src/themes/hour.ts.
  timeOfDay: {
    label: "Time of day",
    help: "The light in the picture. It follows the clock, or stays at the hour you pick.",
    group: "look",
    default: "clock",
    kind: "hour",
    personal: true,
  } satisfies SettingDef<string>,
  // Read it with useSceneWeather in src/themes/sceneWeather.ts. It changes a picture and
  // never a word: what a page says about the weather comes from useWeather.
  pictureWeather: {
    label: "Weather in the picture",
    help: "The picture has the weather outside, or the weather you pick.",
    group: "look",
    default: OUTSIDE,
    kind: "choice",
    choices: PICTURE_WEATHERS,
    personal: true,
  } satisfies SettingDef<string>,
  // Read it with useSceneHoliday in src/themes/sceneHoliday.ts.
  pictureHoliday: {
    label: "Holiday in the picture",
    help: "The picture dresses up for each holiday, for the one you pick, or for none.",
    group: "look",
    default: BY_CALENDAR,
    kind: "choice",
    choices: PICTURE_HOLIDAYS,
    personal: true,
  } satisfies SettingDef<string>,
  // server/icons.ts serves it, and src/themes/LookProvider.tsx tells an open page.
  appIcon: {
    label: "App icon",
    help: "The picture for Cody on your home screen.",
    group: "look",
    default: DEFAULT_ICON,
    kind: "choice",
    choices: APP_ICONS,
    personal: true,
  } satisfies SettingDef<string>,
} as const;

export type SettingKey = keyof typeof SETTINGS;
export type SettingValue = string | boolean | number;

export interface ResolvedSetting {
  key: SettingKey;
  family: SettingValue;
  mine: SettingValue | null;
  effective: SettingValue;
}

/** The label a choice setting shows for a value, "on" or "off", or the value itself. */
export function choiceLabel(key: SettingKey, value: SettingValue): string {
  if (typeof value === "boolean") return value ? "on" : "off";
  const def: SettingDef<SettingValue> = SETTINGS[key];
  if (def.kind === "hour" && value === "clock") return "follows the clock";
  return def.choices?.find((c) => c.value === value)?.label ?? String(value);
}

export function isSettingKey(key: string): key is SettingKey {
  return Object.hasOwn(SETTINGS, key);
}
