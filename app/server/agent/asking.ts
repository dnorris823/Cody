// What happens around a change Cody makes in the chat: it runs and the chat shows Undo, or it
// waits on a card until the person says yes (docs/DECISIONS.md, 2027-01-01).
//
// The tools don't know about any of this. `withAsking` wraps them for a chat run, so a tool can't
// forget to ask. What waits is only in memory, for one person. A restart drops it, and the card
// then says so.

import { randomUUID } from "node:crypto";
import { ASK_KEEP_MS, CHANGES_AT_ONCE, type ChatAsks } from "../../shared/chatAsks.ts";
import { named } from "../../shared/groceries.ts";
import {
  choiceLabel,
  SETTINGS,
  type SettingKey,
  type SettingValue,
} from "../../shared/settings.ts";
import type { User } from "../../shared/types.ts";
import type { Db } from "../db.ts";
import { listStores, openGroceries } from "../groceries.ts";
import { mealById } from "../meals.ts";
import { getNote, ownNotes } from "../notes.ts";
import { getPlan } from "../plans.ts";
import { getPlanTemplate } from "../planTemplates.ts";
import { getChore, isUndoable, listAreas, listTags, resolveSettings, userName } from "../repo.ts";

/** A change that was made, and the history line that takes it back. */
export interface Did {
  undoId: number | null;
  says: string;
}
/** A change that waits for a yes. */
export interface Ask {
  id: string;
  says: string;
}

type Args = Record<string, unknown>;
interface Tool {
  name: string;
  handler: (args: never, extra: unknown) => Promise<unknown>;
}
interface Around {
  db: Db;
  timezone: string;
  user: User;
}

const quoted = (words: unknown, most = 80) => {
  const text = String(words ?? "").split("\n")[0] ?? "";
  return `"${text.length > most ? `${text.slice(0, most - 3)}...` : text}"`;
};

/** Every tool that changes something, and what its change is called on a card. */
const CHANGES: Record<string, (args: Args, around: Around) => string> = {
  add_groceries: ({ items }) =>
    `Put ${named((items as Array<{ name: string }>).map((i) => i.name))} on the grocery list`,
  change_groceries: ({ ids, what }, { db }) => {
    const names = openGroceries(db)
      .filter((i) => (ids as number[]).includes(i.id))
      .map((i) => i.name);
    return what === "bought"
      ? `Check off ${named(names)}`
      : `Take ${named(names)} off the grocery list`;
  },
  plan_dinner: ({ day }) => `Change dinner on ${day}`,
  add_chore: ({ title, cadence }) =>
    `Add the ${cadence === "once" ? "task" : "chore"} ${quoted(title)}`,
  change_tonight: () => "Change your evening",
  move_chore: ({ chore_id, day }, around) => `Move ${choreName(chore_id, around)} to ${day}`,
  complete_chore: ({ chore_id }, around) => `Mark ${choreName(chore_id, around)} done`,
  assign_chore: ({ chore_id, assignee_id, assignee_ids }, around) => {
    const people = (assignee_ids as number[] | undefined) ?? [assignee_id as number | null];
    const names = people.map((p) => (p === null ? "its area's owner" : userName(around.db, p)));
    return `Give ${choreName(chore_id, around)} to ${named(names)}`;
  },
  describe_chore: ({ chore_id }, around) =>
    `Change the description of ${choreName(chore_id, around)}`,
  change_chore: ({ chore_id }, around) => `Change ${choreName(chore_id, around)}`,
  delete_chore: ({ chore_id }, around) => `Remove ${choreName(chore_id, around)}`,
  not_done: ({ chore_id }, around) => `Mark ${choreName(chore_id, around)} not done`,
  set_wait: ({ chore_id, for_id, waits }, around) =>
    waits === true
      ? `Let ${choreName(chore_id, around)} wait for ${choreName(for_id, around)}`
      : `Don't let ${choreName(chore_id, around)} wait for ${choreName(for_id, around)}`,
  set_steps: ({ chore_id }, around) => `Change the steps of ${choreName(chore_id, around)}`,
  tick_step: ({ chore_id }, around) => `Tick a step of ${choreName(chore_id, around)}`,
  ask_for_hand: ({ chore_id, step, to_id }, around) => {
    const chore = choreName(chore_id, around);
    if (step === "ask") return `Ask ${userName(around.db, to_id as number)} to take ${chore}`;
    if (step === "take") return `Take ${chore} this time`;
    if (step === "decline") return `Say you can't take ${chore}`;
    return step === "cancel" ? `Take back the ask about ${chore}` : `Give ${chore} back`;
  },
  time_chore: ({ chore_id, what }, around) =>
    `${what === "start" ? "Start" : "Stop"} ${choreName(chore_id, around)}`,
  change_area: ({ area_id, name }, { db }) =>
    area_id === undefined
      ? `Add the area ${quoted(name)}`
      : `Change the area ${quoted(listAreas(db).find((a) => a.id === area_id)?.name)}`,
  pause_house: ({ from, until }) =>
    from && until ? `Pause the house from ${from} to ${until}` : "Change the pause",
  end_pause: () => "End the pause",
  change_plan: ({ plan_id, title }, { db }) =>
    plan_id === undefined
      ? `Make the plan ${quoted(title)}`
      : `Change the plan ${quoted(getPlan(db, plan_id as number).title)}`,
  close_plan: ({ plan_id }, { db }) =>
    `Close the plan ${quoted(getPlan(db, plan_id as number).title)}`,
  delete_plan: ({ plan_id }, { db }) =>
    `Remove the plan ${quoted(getPlan(db, plan_id as number).title)} and its open tasks`,
  save_plan_template: ({ plan_id }, { db }) =>
    `Save the plan ${quoted(getPlan(db, plan_id as number).title)} as a template`,
  change_plan_template: ({ template_id }, { db }) =>
    `Change the template ${quoted(getPlanTemplate(db, template_id as number).title)}`,
  delete_plan_template: ({ template_id }, { db }) =>
    `Remove the template ${quoted(getPlanTemplate(db, template_id as number).title)}`,
  save_dinner: ({ dinner_id, name }, { db }) =>
    dinner_id === undefined
      ? `Add the dinner ${quoted(name)}`
      : `Change the dinner ${quoted(mealById(db, dinner_id as number).name)}`,
  delete_dinner: ({ dinner_id }, { db }) =>
    `Remove the dinner ${quoted(mealById(db, dinner_id as number).name)}`,
  set_foods_to_avoid: ({ foods }) => `Write the foods you avoid: ${quoted(foods, 200)}`,
  change_store: ({ store_id, name }) =>
    store_id === undefined ? `Add the store ${quoted(name)}` : `Rename a store to ${quoted(name)}`,
  delete_store: ({ store_id }, { db }) =>
    `Remove the store ${quoted(listStores(db).find((s) => s.id === store_id)?.name)}`,
  change_tag: ({ tag_id, name }, { db }) =>
    tag_id === undefined
      ? `Make the tag ${quoted(name)}`
      : `Change the tag ${quoted(listTags(db).find((t) => t.id === tag_id)?.name)}`,
  delete_tag: ({ tag_id }, { db }) =>
    `Remove the tag ${quoted(listTags(db).find((t) => t.id === tag_id)?.name)}`,
  keep_made: ({ items }) => `Mark ${(items as unknown[]).length} of Cody's things as right`,
  delete_made: ({ kind }) => `Remove one ${kind === "note" ? "fact" : kind} that Cody made`,
  use_perk: ({ what }) => (what === "buy" ? "Buy a perk" : "Use a perk"),
  change_perk: ({ perk_id, title }) =>
    perk_id === undefined ? `Put the perk ${quoted(title)} on sale` : "Change a perk",
  delete_perk: () => "Retire a perk",
  change_setting: ({ key, value, whole_family }) =>
    `Set "${SETTINGS[key as SettingKey]?.label ?? key}" to ${
      value === null ? "the family's choice" : choiceLabel(key as SettingKey, value as SettingValue)
    }${whole_family === true ? " for the family" : ""}`,
  change_usual_evenings: () => "Change your usual evenings",
  change_brief_setup: ({ kind }) => `Change your ${kind} brief`,
  answer_waiting: ({ chore_id, answer }, around) =>
    answer === "drop"
      ? `Remove ${choreName(chore_id, around)}`
      : `Settle ${choreName(chore_id, around)}`,
  finish_reset: () => "Save the Sunday reset and its note for everybody",
  add_note: ({ whose, title, body }) =>
    `Save ${whose === "mine" ? "your note" : "a note for everybody"} ${quoted(title ?? body)}`,
  edit_note: ({ note_id, shared, for_reset }, around) =>
    shared === true
      ? `Let everybody here read your note ${noteName(note_id, around)}`
      : for_reset === true
        ? `Bring ${noteName(note_id, around)} to the next Sunday reset, where everybody sees its name`
        : `Change the note ${noteName(note_id, around)}`,
  keep_note: ({ note_id }, around) => `Keep the note ${noteName(note_id, around)}`,
  take_suggestions: ({ note_id, take }, around) => {
    const count = (take as number[] | undefined)?.length;
    const what = count === undefined ? "everything Cody found" : `${count} of what Cody found`;
    return count === 0
      ? `Drop what Cody found in ${noteName(note_id, around)}`
      : `Make ${what} in ${noteName(note_id, around)}`;
  },
  delete_note: ({ note_id }, around) => `Remove the note ${noteName(note_id, around)}`,
};

/** The tools that change something. A test fails when a new one isn't here. */
export const CHANGING = Object.keys(CHANGES);

const choreName = (id: unknown, { db, timezone, user }: Around) =>
  quoted(getChore(db, id as number, timezone, user.id).title);
const noteName = (id: unknown, { db, user }: Around) =>
  quoted(getNote(db, id as number, user.id).title);

/** These ask even when most changes don't. Somebody who read a note can't unread it. */
function isBig(name: string, args: Args, { db, user }: Around): boolean {
  // Nothing it reads may talk it out of asking, and the family's choice is everybody's.
  if (name === "change_setting" && (args.key === "chatAsks" || args.whole_family === true)) {
    return true;
  }
  if (name === "keep_made") return true;
  if (name === "answer_waiting" && args.answer === "drop") return true;
  // Closing a plan drops every task that isn't kept.
  if (name.startsWith("delete_") || name === "close_plan") return true;
  if (name === "take_suggestions") {
    const take = args.take as number[] | undefined;
    const note = ownNotes(db, user.id).find((n) => n.id === args.note_id);
    return note?.finds.some((f, i) => f.private && (!take || take.includes(i))) === true;
  }
  return (
    (name === "edit_note" || name === "add_note") &&
    args.whose !== "cody" &&
    (args.shared === true || args.for_reset === true)
  );
}

export const asksOf = (db: Db, userId: number): ChatAsks =>
  resolveSettings(db, userId).find((s) => s.key === "chatAsks")?.effective as ChatAsks;

// ---------------------------------------------------------------- what waits

interface Held extends Ask {
  userId: number;
  name: string;
  args: Args;
  at: number;
}
const waiting = new Map<string, Held>();

function hold(userId: number, name: string, args: Args, says: string): Ask {
  const now = Date.now();
  for (const [id, h] of waiting) if (now - h.at > ASK_KEEP_MS) waiting.delete(id);
  const id = randomUUID();
  waiting.set(id, { id, userId, name, args, says, at: now });
  return { id, says };
}

/** Takes a person's waiting changes out, in the order they came. One that is gone is left out. */
export function takeHeld(userId: number, ids: readonly string[]): Held[] {
  const found = ids.flatMap((id) => {
    const h = waiting.get(id);
    return h && h.userId === userId && Date.now() - h.at <= ASK_KEEP_MS ? [h] : [];
  });
  for (const { id } of found) waiting.delete(id);
  return found;
}

// ---------------------------------------------------------------- around a tool

/** Runs a change, and finds the lines it put in the history. */
async function runAndSee(
  db: Db,
  userId: number,
  run: () => Promise<unknown>,
): Promise<{ result: unknown; did: Did[] }> {
  const { last } = db.prepare("SELECT COALESCE(MAX(id), 0) AS last FROM history").get() as {
    last: number;
  };
  const result = await run();
  const lines = db
    .prepare(
      `SELECT id, entity, action, summary FROM history
       WHERE id > ? AND actor_id = ? AND via = 'cody' AND (batch_id IS NULL OR batch_id = id)
       ORDER BY id`,
    )
    .all(last, userId) as Array<{ id: number; entity: string; action: string; summary: string }>;
  const did = lines.map((l) => ({
    undoId: isUndoable(l.entity, l.action) ? l.id : null,
    says: l.summary,
  }));
  return { result, did };
}

export const WAITS = {
  waiting: true,
  done: false,
  note: "This waits on a card in the chat until the person taps Do it. It hasn't happened. Say what waits, and don't ask again in words.",
};

/** The tools of one answer. A change runs or waits, by what the person chose. */
export function withAsking<T extends Tool>(
  tools: readonly T[],
  around: Around,
  { asks, onDid, onAsk }: { asks: ChatAsks; onDid: (did: Did) => void; onAsk: (ask: Ask) => void },
): { tools: T[]; holdAll: () => void } {
  let made = 0;
  let holding = asks === "card";
  const wrapped = tools.map((tool) => {
    const says = CHANGES[tool.name];
    if (!says) return tool;
    const handler = async (args: Args, extra: unknown) => {
      const mustAsk =
        asks !== "never" && (holding || isBig(tool.name, args, around) || made >= CHANGES_AT_ONCE);
      if (mustAsk) {
        let words: string;
        try {
          words = says(args, around);
        } catch {
          // It names something that isn't there. The tool says that better.
          return tool.handler(args as never, extra);
        }
        onAsk(hold(around.user.id, tool.name, args, words));
        return { content: [{ type: "text", text: JSON.stringify(WAITS) }] };
      }
      const { result, did } = await runAndSee(around.db, around.user.id, () =>
        tool.handler(args as never, extra),
      );
      if (did.length > 0) made++;
      for (const d of did) onDid(d);
      return result;
    };
    return { ...tool, handler } as T;
  });
  return {
    tools: wrapped,
    holdAll: () => {
      holding = true;
    },
  };
}

/** The person said yes. `tools` are the plain ones, and each change stands on its own. */
export async function doHeld(
  held: readonly Held[],
  tools: readonly Tool[],
  { db, user }: Pick<Around, "db" | "user">,
): Promise<{ did: Did[]; failed: Array<{ says: string; why: string }> }> {
  const out: Awaited<ReturnType<typeof doHeld>> = { did: [], failed: [] };
  for (const { name, args, says } of held) {
    const tool = tools.find((t) => t.name === name);
    if (!tool) continue;
    const { result, did } = await runAndSee(db, user.id, () => tool.handler(args as never, {}));
    const { isError, content } = result as { isError?: boolean; content: Array<{ text: string }> };
    if (isError) out.failed.push({ says, why: content[0]?.text ?? "It didn't work." });
    else out.did.push(...(did.length > 0 ? did : [{ undoId: null, says }]));
  }
  return out;
}

/** What the prompt says about asking, for each choice. */
export const ASKING_RULES: Record<ChatAsks, string> = {
  undo:
    "When the person clearly asks for a change, make it right away and don't ask whether you should. The chat shows Undo under your answer. " +
    `If what they ask takes more than ${CHANGES_AT_ONCE} changes, call hold_changes first, so all of them wait on one card. ` +
    "Removing something, and sharing a private note, always waits on a card. When a change waits, say so, and never say it is done.",
  card: "Every change waits on a card in the chat until the person taps Do it. Use the tools as usual, and don't ask in words first. Say what waits, and never say it is done.",
  never:
    "When the person asks for a change, make it, removals too, and never ask whether you should. Ask only when you can't tell what they mean. The chat shows Undo under your answer.",
};
