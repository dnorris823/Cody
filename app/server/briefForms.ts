// What each person chose about their briefs: reading it, saving it and putting it back.
//
// A prompt, the topics and every other choice belong to one person. They go out in one answer,
// GET /briefs/mine, to that person. The history keeps them for undo and says only that
// something changed, and nobody else can undo it.
//
// The mode and the time live in `settings`, because the family has its own values there.

import { z } from "zod";
import { FUN_KINDS } from "../shared/briefBlocks.ts";
import {
  BRIEF_EFFORTS,
  BRIEF_LENGTHS,
  BRIEF_NAME,
  type BriefForm,
  type BriefPart,
  daysOf,
  IDEAS_LIKE_MAX,
  isWeekend,
  NO_CHOICES,
  PROMPT_MAX,
  partsOf,
  TOPIC_MAX,
  TOPICS_MAX,
  tidyForm,
} from "../shared/briefs.ts";
import { CHAT_MODEL_IDS } from "../shared/chatModels.ts";
import { CHAT_STYLES, type ChatStyle } from "../shared/chatStyles.ts";
import { guardWrite } from "../shared/neverStore.ts";
import type { BriefMode, SettingKey } from "../shared/settings.ts";
import type { BriefKind } from "../shared/types.ts";
import { chatStyleFor, voiceWords } from "./agent/chatStyle.ts";
import { type Db, transaction } from "./db.ts";
import { type Actor, NotFoundError, recordChange, resolveSettings, userName } from "./repo.ts";
import type { TimeOn } from "./schedule.ts";

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const values = <T extends string>(list: ReadonlyArray<{ value: T }>) =>
  z.enum(list.map((o) => o.value) as [T, ...T[]]);

/** The whole page for one brief, as a save and "Try it" send it. */
export function briefForm(kind: BriefKind) {
  const names = partsOf(kind).map(([part]) => part) as [BriefPart, ...BriefPart[]];
  const weekday = z.number().int().min(0).max(6);
  return z
    .strictObject({
      mode: z.enum(["scheduled", "on-demand", "off"]).nullable(),
      time: hhmm.nullable(),
      days: z
        .array(weekday)
        .min(1)
        .max(kind === "morning" ? 7 : 1)
        .nullable(),
      weekendTime: hhmm.nullable(),
      prompt: z.string().max(PROMPT_MAX).nullable(),
      parts: z.partialRecord(z.enum(names), z.boolean()),
      topics: z.array(z.string().max(TOPIC_MAX)).max(TOPICS_MAX),
      length: values(BRIEF_LENGTHS).nullable(),
      voice: values(CHAT_STYLES).nullable(),
      model: z.enum(CHAT_MODEL_IDS).nullable(),
      effort: values(BRIEF_EFFORTS).nullable(),
      // A page that was open since before these may leave them out.
      look: z.literal("plain").nullable().default(null),
      deep: z.boolean().default(false),
      ideasLike: z.string().max(IDEAS_LIKE_MAX).default(""),
      fun: values(FUN_KINDS).nullable().default(null),
    })
    .transform((form): BriefForm => tidyForm(kind, form as BriefForm));
}

/** A form's own words. They go to a model, and a saved one goes to the backups. */
export const guardForm = (form: BriefForm): void =>
  guardWrite(form.prompt, form.ideasLike, ...form.topics);

// ---------------------------------------------------------------- reading

const KEYS = {
  morning: { mode: "morningBrief", time: "briefTime" },
  weekly: { mode: "weeklyBrief", time: "weeklyBriefTime" },
} as const satisfies Record<BriefKind, Record<"mode" | "time", SettingKey>>;

interface FormRow {
  id: number;
  user_id: number;
  kind: BriefKind;
  choices: string;
  scheduled_at: string | null;
}

const rowFor = (db: Db, userId: number, kind: BriefKind): FormRow | undefined =>
  db.prepare("SELECT * FROM brief_forms WHERE user_id = ? AND kind = ?").get(userId, kind) as
    | FormRow
    | undefined;

function settingsFor(db: Db, userId: number, kind: BriefKind) {
  const all = resolveSettings(db, userId);
  const of = (key: SettingKey) => all.find((s) => s.key === key);
  const [mode, time] = [of(KEYS[kind].mode), of(KEYS[kind].time)];
  return {
    mine: { mode: mode?.mine as BriefMode | null, time: time?.mine as string | null },
    family: { mode: mode?.family as BriefMode, time: String(time?.family) },
  };
}

/** What this person chose for one brief. Nulls for everything they left alone. */
export function readForm(db: Db, userId: number, kind: BriefKind): BriefForm {
  const row = rowFor(db, userId, kind);
  const kept = row ? (JSON.parse(row.choices) as Partial<BriefForm>) : {};
  return { ...NO_CHOICES, ...kept, ...settingsFor(db, userId, kind).mine };
}

export const familyBrief = (db: Db, userId: number, kind: BriefKind) =>
  settingsFor(db, userId, kind).family;

/** What each voice says, with this person's theme behind "Match my theme". */
export function briefVoices(db: Db, userId: number): Record<ChatStyle, string> {
  const { theme } = chatStyleFor(db, userId);
  return Object.fromEntries(
    CHAT_STYLES.map(({ value }) => [value, voiceWords(value, theme)]),
  ) as Record<ChatStyle, string>;
}

// ---------------------------------------------------------------- when

export interface BriefWhen {
  mode: BriefMode;
  timeOn: TimeOn;
  /** Somebody changed the days or the times on this day. An earlier day's brief is not missing. */
  since: string | null;
}

export function briefWhen(db: Db, userId: number, kind: BriefKind): BriefWhen {
  const form = readForm(db, userId, kind);
  const family = familyBrief(db, userId, kind);
  const time = form.time ?? family.time;
  const days = daysOf(kind, form);
  return {
    mode: form.mode ?? family.mode,
    timeOn: (weekday) =>
      !days.includes(weekday) ? null : isWeekend(weekday) ? (form.weekendTime ?? time) : time,
    since: rowFor(db, userId, kind)?.scheduled_at ?? null,
  };
}

// ---------------------------------------------------------------- saving

const whenOf = ({ days, time, weekendTime }: BriefForm) =>
  JSON.stringify([days, time, weekendTime]);

function put(db: Db, userId: number, kind: BriefKind, key: "mode" | "time", value: string | null) {
  const scope = `user:${userId}`;
  if (value === null) {
    db.prepare("DELETE FROM settings WHERE scope = ? AND key = ?").run(scope, KEYS[kind][key]);
    return;
  }
  db.prepare(
    "INSERT INTO settings (scope, key, value) VALUES (?, ?, ?) ON CONFLICT (scope, key) DO UPDATE SET value = excluded.value",
  ).run(scope, KEYS[kind][key], JSON.stringify(value));
}

/** Save what a person chose for one of their own briefs. */
export function saveForm(
  db: Db,
  actor: Actor,
  kind: BriefKind,
  input: BriefForm,
  at = new Date(),
): void {
  guardForm(input);
  const { userId } = actor;
  if (userId === null) throw new TypeError("A brief belongs to a person.");
  transaction(db, () => {
    const family = familyBrief(db, userId, kind);
    const before = readForm(db, userId, kind);
    const tidy = tidyForm(kind, input);
    // The family's own value is no choice of theirs, so a later change to it reaches them.
    const after: BriefForm = {
      ...tidy,
      mode: tidy.mode === family.mode ? null : tidy.mode,
      time: tidy.time === family.time ? null : tidy.time,
    };
    if (JSON.stringify(before) === JSON.stringify(after)) return;
    const { mode, time, ...choices } = after;
    put(db, userId, kind, "mode", mode);
    put(db, userId, kind, "time", time);
    const moved = whenOf(before) === whenOf(after) ? null : at.toISOString();
    db.prepare(
      `INSERT INTO brief_forms (user_id, kind, choices, scheduled_at) VALUES (?, ?, ?, ?)
       ON CONFLICT (user_id, kind) DO UPDATE SET choices = excluded.choices,
         scheduled_at = COALESCE(excluded.scheduled_at, scheduled_at)`,
    ).run(userId, kind, JSON.stringify(choices), moved);
    recordChange(
      db,
      actor,
      {
        entity: "brief_form",
        entityId: rowFor(db, userId, kind)?.id ?? null,
        action: "update",
        summary: `Changed how ${userName(db, userId)}'s ${BRIEF_NAME[kind]} works`,
      },
      before,
      after,
    );
  });
}

/** Whose choices a history entry is about. Only they may undo it. */
export function formOwner(db: Db, id: number): { userId: number; kind: BriefKind } {
  const row = db.prepare("SELECT user_id, kind FROM brief_forms WHERE id = ?").get(id) as
    | Pick<FormRow, "user_id" | "kind">
    | undefined;
  if (!row) throw new NotFoundError("Nobody has those choices any more.");
  return { userId: row.user_id, kind: row.kind };
}
