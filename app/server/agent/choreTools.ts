// The chat's tools for what somebody does by hand on a chore's page, on Areas and when they go
// away. Each calls the same function the page does, so the guard, the history and Undo are the same.

import { tool } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import { canPause, type PauseInput } from "../../shared/pause.ts";
import { cleanSteps, MAX_STEP_LENGTH, MAX_STEPS } from "../../shared/steps.ts";
import { isFinished } from "../../shared/tasks.ts";
import { EVERY_DAYS_MAX, EVERY_DAYS_MIN } from "../../shared/types.ts";
import { areaAssigned, choreAssigned } from "../assignments.ts";
import {
  acceptHandoff,
  askHandoff,
  cancelHandoff,
  declineHandoff,
  giveBackHandoff,
  HandoffError,
  handoffAnswered,
  handoffAsked,
  listHandoffs,
} from "../handoffs.ts";
import { createPause, currentPause, endPause, PauseError, updatePause } from "../pause.ts";
import * as repo from "../repo.ts";
import { sessionStarted } from "../sessions.ts";
import { changeForAll, removeForAll, saveStepsForAll, waitForAll } from "../together.ts";
import { notDone } from "../undo.ts";
import { cadence, dayNumber, energy, guarded, id, title, weekday, ymd } from "./toolParts.ts";
import type { ToolContext } from "./tools.ts";

const day = z.string().max(10).nullable().optional();
const monthDay = z.string().max(5).nullable().optional();

export function choreTools(ctx: ToolContext) {
  const { db, timezone: tz, notifier, user } = ctx;
  const actor: repo.Actor & { userId: number } = { userId: user.id, via: "cody", from: "chat" };
  const named = (name: string) => ctx.onTool?.(name);
  const notify = (work: Promise<unknown>) => {
    work.catch((error) => console.error("Notification failed:", error));
  };
  const chore = (choreId: number) => repo.getChore(db, choreId, tz, user.id);
  const standsStill = () =>
    repo.listChores(db, tz, user.id).filter((c) => !isFinished(c) && canPause(c));
  const pauseForChat = () => {
    const pause = currentPause(db, tz);
    if (!pause) return { paused: false };
    const stopped = new Set(pause.stopped);
    const all = standsStill();
    return {
      paused: true,
      from: pause.startsOn,
      until: pause.endsOn,
      onlyFor: pause.whoId,
      standStill: all.filter((c) => stopped.has(c.id)).map((c) => ({ id: c.id, title: c.title })),
      carryOn: all.filter((c) => !stopped.has(c.id)).map((c) => ({ id: c.id, title: c.title })),
    };
  };

  return [
    tool(
      "change_chore",
      "Change a chore or a task that is there already. Send only what changes. The fields mean what they mean in add_chore, and null clears one. " +
        "minutes is how long it usually takes. tag_ids is the whole set of tags, from list_tags. plan_id puts a task in a plan from list_plans, and null takes it out. " +
        "With a new due_on for a task, move_waiting moves every task that waits for it by as many days. " +
        "To give it to somebody use assign_chore, for its description describe_chore, and for one round on another day move_chore.",
      {
        chore_id: id,
        title: title.optional(),
        cadence: cadence.optional(),
        every_days: z.number().int().min(EVERY_DAYS_MIN).max(EVERY_DAYS_MAX).nullable().optional(),
        weekday: weekday.nullable().optional(),
        flexible: z.boolean().optional(),
        starts_on: day,
        ends_on: day,
        season_from: monthDay,
        season_to: monthDay,
        due_on: day,
        area_id: id.nullable().optional(),
        minutes: z.number().int().min(1).max(600).nullable().optional(),
        tag_ids: z.array(id).max(50).optional(),
        energy: energy.optional(),
        first_step: z.string().trim().max(100).nullable().optional(),
        plan_id: id.nullable().optional(),
        move_waiting: z.boolean().optional(),
      },
      async (args) => {
        named("change_chore");
        return guarded(() => {
          const has = <T>(name: string, value: T | undefined) =>
            value === undefined ? {} : { [name]: value };
          const { chore, given } = changeForAll(
            db,
            actor,
            tz,
            args.chore_id,
            {
              ...has("title", args.title),
              ...has("cadence", args.cadence),
              ...has("everyDays", args.every_days),
              ...has(
                "weekday",
                args.weekday === undefined || args.weekday === null
                  ? args.weekday
                  : dayNumber(args.weekday),
              ),
              ...has("flexible", args.flexible),
              ...has("startsOn", args.starts_on),
              ...has("endsOn", args.ends_on),
              ...has("seasonFrom", args.season_from),
              ...has("seasonTo", args.season_to),
              ...has("dueOn", args.due_on),
              ...has("areaId", args.area_id),
              ...has("typedEstimateMinutes", args.minutes),
              ...has("tagIds", args.tag_ids),
              ...has("energy", args.energy),
              ...has("firstStep", args.first_step),
              ...has("planId", args.plan_id),
            },
            { moveWaiting: args.move_waiting === true },
          );
          for (const { before, after } of given) {
            notify(choreAssigned(db, notifier, actor, before, after));
          }
          return chore;
        });
      },
    ),
    tool(
      "delete_chore",
      "Remove a chore or a task for good. Only when the person asks to, and only the one they mean. Ask which one if more than one fits. " +
        "To skip it for now use change_tonight or move_chore.",
      { chore_id: id },
      async (args) => {
        named("delete_chore");
        return guarded(() => {
          const { title } = chore(args.chore_id);
          removeForAll(db, actor, tz, args.chore_id);
          return { removed: title };
        });
      },
    ),
    tool(
      "not_done",
      "Take back that a chore was done today, for 'I didn't do it after all'.",
      { chore_id: id },
      async (args) => {
        named("not_done");
        return guarded(() => {
          notDone(db, actor, tz, args.chore_id);
          return chore(args.chore_id);
        });
      },
    ),
    tool(
      "set_wait",
      "Say that a chore or a task can't start until another one is done, or take that back with waits false. " +
        "chore_id is the one that waits, and for_id is what has to finish first.",
      { chore_id: id, for_id: id, waits: z.boolean() },
      async (args) => {
        named("set_wait");
        return guarded(() =>
          waitForAll(db, actor, tz, args.chore_id, args.for_id, args.waits === true),
        );
      },
    ),
    tool(
      "set_steps",
      "Write a chore's checklist when the person says the steps, or change it. steps is the whole list, in order, and an empty one removes it. " +
        "list_chores shows the steps there are. When they want you to think of the steps, use break_down_chore.",
      { chore_id: id, steps: z.array(z.string().trim().max(MAX_STEP_LENGTH)).max(MAX_STEPS) },
      async (args) => {
        named("set_steps");
        return guarded(() => saveStepsForAll(db, actor, tz, args.chore_id, cleanSteps(args.steps)));
      },
    ),
    tool(
      "tick_step",
      "Tick one step of a chore's checklist, or untick it. list_chores has the steps with their ids.",
      { chore_id: id, step_id: id, done: z.boolean() },
      async (args) => {
        named("tick_step");
        return guarded(() =>
          repo.tickChoreStep(db, actor, tz, args.chore_id, args.step_id, args.done),
        );
      },
    ),
    tool(
      "ask_for_hand",
      "Hand one round of a chore to somebody, and answer when they ask. step is ask, with to_id, to ask somebody to take " +
        `a chore that is ${user.name}'s this time. take or decline answers what somebody asked ${user.name}. ` +
        "cancel takes back an ask, and give_back returns one they took. Cody tells the other person. " +
        "In list_chores, asked says who asked whom. Never ask somebody without the person wanting that.",
      {
        chore_id: id,
        step: z.enum(["ask", "take", "decline", "cancel", "give_back"]),
        to_id: id.optional(),
      },
      async (args) => {
        named("ask_for_hand");
        return guarded(() => {
          if (args.step === "ask") {
            if (args.to_id === undefined) throw new HandoffError("Say who to ask, in to_id.");
            const asked = askHandoff(db, actor, tz, args.chore_id, args.to_id);
            notify(handoffAsked(db, notifier, asked));
            return asked;
          }
          const open = listHandoffs(db, user.id).find((h) => h.choreId === args.chore_id);
          if (!open) throw new HandoffError("Nobody asked about that one.");
          const answer = {
            take: acceptHandoff,
            decline: declineHandoff,
            cancel: cancelHandoff,
            give_back: giveBackHandoff,
          }[args.step];
          const after = answer(db, actor, open.id);
          notify(handoffAnswered(db, notifier, after));
          return after;
        });
      },
    ),
    tool(
      "time_chore",
      `Start ${user.name} on a chore now, with the clock running, or stop without finishing. complete_chore ends it when it is done. ` +
        "Cody tells the others that they started, so start one only when they say so.",
      { chore_id: id, what: z.enum(["start", "stop"]) },
      async (args) => {
        named("time_chore");
        return guarded(() => {
          const open = repo.openSessionFor(db, user.id);
          if (args.what === "stop") {
            if (!open || open.choreId !== args.chore_id) {
              throw new repo.SessionError("They haven't started that one.");
            }
            repo.stopSession(db, actor, open.id);
            return { stopped: true };
          }
          const session = repo.startSession(db, actor, tz, args.chore_id);
          if (session.id !== open?.id) notify(sessionStarted(db, notifier, session));
          return { started: session.startedAt };
        });
      },
    ),
    tool(
      "change_area",
      "Add an area of the house, or change one: its name, who looks after it, and what it covers. Leave area_id out for a new one. " +
        "owner_id is a person, or null for nobody. An area's chores go to its owner unless they are given to somebody.",
      {
        area_id: id.optional(),
        name: title.optional(),
        owner_id: id.nullable().optional(),
        description: z.string().trim().max(500).optional(),
      },
      async (args) => {
        named("change_area");
        return guarded(() => {
          const input = {
            ...(args.name === undefined ? {} : { name: args.name }),
            ...(args.owner_id === undefined ? {} : { ownerId: args.owner_id }),
            ...(args.description === undefined ? {} : { description: args.description }),
          };
          if (args.area_id === undefined) {
            if (!args.name) throw new repo.AreaError("A new area needs a name.");
            return repo.createArea(db, actor, {
              name: args.name,
              ownerId: args.owner_id ?? null,
              description: args.description ?? "",
            });
          }
          const before = repo.listAreas(db).find((a) => a.id === args.area_id);
          const after = repo.updateArea(db, actor, args.area_id, input);
          if (before) notify(areaAssigned(db, notifier, actor, before, after));
          return after;
        });
      },
    ),
    tool(
      "read_pause",
      "Whether the house is paused for a trip, from when until when, which chores stand still, and which carry on.",
      {},
      async () => {
        named("read_pause");
        return guarded(pauseForChat);
      },
    ),
    tool(
      "pause_house",
      "Pause the house while people are away, so chores don't pile up, or change the pause that is there. from and until are the first and last day away, YYYY-MM-DD. " +
        `only_me pauses only ${user.name}'s chores. carry_on_ids are the chores that go on, such as feeding a pet. ` +
        "Before a new pause, say which chores would stand still and ask what has to go on. Left out on a change, a field stays as it is.",
      {
        from: ymd.optional(),
        until: ymd.optional(),
        only_me: z.boolean().optional(),
        carry_on_ids: z.array(id).max(1000).optional(),
      },
      async (args) => {
        named("pause_house");
        return guarded(() => {
          const now = currentPause(db, tz);
          const startsOn = args.from ?? now?.startsOn;
          const endsOn = args.until ?? now?.endsOn;
          if (!startsOn || !endsOn) throw new PauseError("Say the first and the last day away.");
          const still = new Set(now?.stopped ?? []);
          const input: PauseInput = {
            startsOn,
            endsOn,
            onlyMe: args.only_me ?? now?.whoId === user.id,
            carryOn:
              args.carry_on_ids ??
              (now ? standsStill().flatMap((c) => (still.has(c.id) ? [] : [c.id])) : []),
            planId: now?.planId ?? null,
          };
          if (now) updatePause(db, actor, tz, now.id, input);
          else createPause(db, actor, tz, input);
          return pauseForChat();
        });
      },
    ),
    tool(
      "end_pause",
      "End the pause, for when they are back home. The chores carry on from today. One that hasn't begun goes away.",
      {},
      async () => {
        named("end_pause");
        return guarded(() => {
          const now = currentPause(db, tz);
          if (!now) throw new PauseError("The house isn't paused.");
          endPause(db, actor, tz, now.id);
          return { paused: false };
        });
      },
    ),
  ];
}
