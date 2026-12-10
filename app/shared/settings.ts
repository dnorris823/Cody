// Every behavior is a setting. The family sets a default, and each person can
// override it. A new setting is one entry here.

import {
  CHAT_EFFORTS,
  CHAT_MODELS,
  DEFAULT_CHAT_EFFORT,
  DEFAULT_CHAT_MODEL,
} from "./chatModels.ts";
import { CHAT_STYLES, DEFAULT_CHAT_STYLE } from "./chatStyles.ts";
import { APPEARANCES, DEFAULT_THEME, THEMES } from "./themes.ts";

export interface SettingChoice {
  value: string;
  label: string;
}

export interface SettingDef<T> {
  label: string;
  help: string;
  default: T;
  kind: "time" | "boolean" | "number" | "choice";
  /** The smallest and largest value a number setting takes. */
  range?: { min: number; max: number };
  /** Every value a choice setting takes, in the order the page shows them. */
  choices?: readonly SettingChoice[];
}

export const SETTINGS = {
  eveningNudge: {
    label: "Evening nudge",
    help: "One notification with tonight's chores. Nothing is sent if nothing is due.",
    default: true,
    kind: "boolean",
  } satisfies SettingDef<boolean>,
  nudgeTime: {
    label: "Nudge time",
    help: "When the evening nudge arrives. Before the couch works best.",
    default: "20:00",
    kind: "time",
  } satisfies SettingDef<string>,
  notifyOnAssign: {
    label: "Tell me when I'm assigned a chore",
    help: "A notification when someone gives you a chore or an area.",
    default: true,
    kind: "boolean",
  } satisfies SettingDef<boolean>,
  notifyOnChoreStart: {
    label: "Tell me when someone starts a chore",
    help: "A notification when someone else starts a chore, so you can join in.",
    default: true,
    kind: "boolean",
  } satisfies SettingDef<boolean>,
  notifyOnHighFive: {
    label: "Tell me when someone high-fives me",
    help: "A notification when someone high-fives a chore you did.",
    default: true,
    kind: "boolean",
  } satisfies SettingDef<boolean>,
  notifyOnPerkBought: {
    label: "Tell me when someone buys a perk",
    help: "A notification when someone else spends points on a perk. They may use it later.",
    default: true,
    kind: "boolean",
  } satisfies SettingDef<boolean>,
  notifyOnPerkUsed: {
    label: "Tell me when someone uses a perk",
    help: "A notification when someone else uses a perk they bought, so you know to honor it.",
    default: true,
    kind: "boolean",
  } satisfies SettingDef<boolean>,
  notifyOnNewPerks: {
    label: "Tell me about new perks",
    help: "One notification when a new set of perks goes on sale.",
    default: true,
    kind: "boolean",
  } satisfies SettingDef<boolean>,
  perkSpendLimit: {
    label: "Most a perk may cost in money",
    help: "Cody never suggests a perk that needs buying something over this many dollars. 0 means nothing that costs money.",
    default: 20,
    kind: "number",
    range: { min: 0, max: 1000 },
  } satisfies SettingDef<number>,
  briefByEmail: {
    label: "Morning brief by email",
    help: "The brief always shows on the summary page. This also emails it.",
    default: true,
    kind: "boolean",
  } satisfies SettingDef<boolean>,
  chatModel: {
    label: "Chat model",
    help: "The model a new chat starts on. You can change it in any chat. Bigger models cost more.",
    default: DEFAULT_CHAT_MODEL,
    kind: "choice",
    choices: CHAT_MODELS,
  } satisfies SettingDef<string>,
  chatEffort: {
    label: "Chat thinking",
    help: "How long Cody thinks before a new chat's answers. More thinking is slower and costs more.",
    default: DEFAULT_CHAT_EFFORT,
    kind: "choice",
    choices: CHAT_EFFORTS,
  } satisfies SettingDef<string>,
  chatStyle: {
    label: "How Cody talks in chat",
    help: "Only Cody's chat replies change. Chores, notes and everything else Cody writes for you stay plain.",
    default: DEFAULT_CHAT_STYLE,
    kind: "choice",
    choices: CHAT_STYLES,
  } satisfies SettingDef<string>,
  theme: {
    label: "Theme",
    help: "Colour, type, shape and motion. Each theme has a light and a dark version.",
    default: DEFAULT_THEME,
    kind: "choice",
    choices: THEMES,
  } satisfies SettingDef<string>,
  appearance: {
    label: "Light or dark",
    help: "Auto follows the phone.",
    default: "auto",
    kind: "choice",
    choices: APPEARANCES,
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

/** The label a choice setting shows for a value, or the value itself. */
export function choiceLabel(key: SettingKey, value: SettingValue): string {
  const def: SettingDef<SettingValue> = SETTINGS[key];
  return def.choices?.find((c) => c.value === value)?.label ?? String(value);
}

export function isSettingKey(key: string): key is SettingKey {
  return Object.hasOwn(SETTINGS, key);
}
