// Every behavior is a setting. The family sets a default, and each person can
// override it. A new setting is one entry here.

export interface SettingDef<T> {
  label: string;
  help: string;
  default: T;
  kind: "time" | "boolean" | "number";
  /** The smallest and largest value a number setting takes. */
  range?: { min: number; max: number };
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
    help: "A notification when someone else spends points on a perk, so you know to honor it.",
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
} as const;

export type SettingKey = keyof typeof SETTINGS;
export type SettingValue = string | boolean | number;

export interface ResolvedSetting {
  key: SettingKey;
  family: SettingValue;
  mine: SettingValue | null;
  effective: SettingValue;
}

export function isSettingKey(key: string): key is SettingKey {
  return Object.hasOwn(SETTINGS, key);
}
