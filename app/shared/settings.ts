// Every behavior is a setting. The family sets a default, and each person can
// override it. A new setting is one entry here.

export interface SettingOption {
  value: string;
  label: string;
}

export interface SettingDef<T> {
  label: string;
  help: string;
  default: T;
  kind: "time" | "boolean" | "choice";
  /** The allowed values of a `choice` setting, in the order they are shown. */
  options?: readonly SettingOption[];
}

/** How a brief arrives: on a schedule, only when asked for, or never. */
export type BriefMode = "scheduled" | "on-demand" | "off";

const BRIEF_MODES: readonly SettingOption[] = [
  { value: "scheduled", label: "On" },
  { value: "on-demand", label: "Only when I ask" },
  { value: "off", label: "Off" },
];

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
  morningBrief: {
    label: "Morning brief",
    help: "Today's events and chores in a few lines. On sends it at the brief time. Only when I ask puts a button on the summary page instead.",
    default: "scheduled",
    kind: "choice",
    options: BRIEF_MODES,
  } satisfies SettingDef<string>,
  briefTime: {
    label: "Morning brief time",
    help: "When the morning brief arrives. A brief more than 3 hours late is skipped.",
    default: "07:00",
    kind: "time",
  } satisfies SettingDef<string>,
  weeklyBrief: {
    label: "Weekly brief",
    help: "The week ahead and the week just done. On sends it every Sunday at the weekly brief time.",
    default: "scheduled",
    kind: "choice",
    options: BRIEF_MODES,
  } satisfies SettingDef<string>,
  weeklyBriefTime: {
    label: "Weekly brief time",
    help: "When the Sunday brief arrives.",
    default: "18:00",
    kind: "time",
  } satisfies SettingDef<string>,
  briefByEmail: {
    label: "Morning brief by email",
    help: "The brief always shows on the summary page. This also emails it, once Cody can send email.",
    default: true,
    kind: "boolean",
  } satisfies SettingDef<boolean>,
} as const;

export type SettingKey = keyof typeof SETTINGS;
export type SettingValue = string | boolean;

export interface ResolvedSetting {
  key: SettingKey;
  family: SettingValue;
  mine: SettingValue | null;
  effective: SettingValue;
}

export function isSettingKey(key: string): key is SettingKey {
  return Object.hasOwn(SETTINGS, key);
}

/** Whether `value` is allowed for the setting `key`. */
export function isValidSettingValue(key: SettingKey, value: SettingValue): boolean {
  const def: SettingDef<SettingValue> = SETTINGS[key];
  if (typeof value !== typeof def.default) return false;
  if (def.kind === "choice") return def.options?.some((o) => o.value === value) ?? false;
  if (def.kind === "time") return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(value));
  return true;
}
