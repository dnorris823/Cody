// The chat's tools for what somebody sets up for themselves, and for the Sunday reset as a talk in
// the chat.
//
// The one thing the chat can't do is spend more money (docs/DECISIONS.md, 2027-01-01). It never
// touches the monthly limit, and never picks a model or how hard one thinks.

import { randomUUID } from "node:crypto";
import { tool } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import {
  BRIEF_LENGTHS,
  type BriefForm,
  type BriefPart,
  hasPart,
  PROMPT_MAX,
  partsOf,
  TOPIC_MAX,
  TOPICS_MAX,
} from "../../shared/briefs.ts";
import { CHAT_STYLES } from "../../shared/chatStyles.ts";
import { resetWeekOf, SUMMARY_MAX } from "../../shared/reset.ts";
import { SETTINGS, type SettingDef, type SettingKey } from "../../shared/settings.ts";
import { EVENING_MAX } from "../../shared/tonight.ts";
import { SLIP_ANSWERS, WEEKDAYS } from "../../shared/types.ts";
import { briefWhen, readForm, saveForm } from "../briefForms.ts";
import { localDate } from "../dates.ts";
import { handoffAsked } from "../handoffs.ts";
import { newestBrief } from "../pastBriefs.ts";
import * as repo from "../repo.ts";
import { finishReset, lastReset, resetAgenda } from "../reset.ts";
import { answerSlip } from "../slips.ts";
import { setUsualEvenings, usualEvenings } from "../tonight.ts";
import { dayNumber, guarded, id, ToolError, weekday, ymd } from "./toolParts.ts";
import type { ToolContext } from "./tools.ts";

/** What costs money. A person picks these on a page, or under the message box. */
export const OFF_LIMITS: readonly SettingKey[] = ["monthlyLimit", "chatModel", "chatEffort"];

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM.");
const kind = z.enum(["morning", "weekly"]);
const values = <T extends string>(list: ReadonlyArray<{ value: T }>) =>
  z.enum(list.map((o) => o.value) as [T, ...T[]]);

export function personTools(ctx: ToolContext) {
  const { db, timezone: tz, calendar, notifier, user } = ctx;
  const actor: repo.Actor & { userId: number } = { userId: user.id, via: "cody", from: "chat" };
  const named = (name: string) => ctx.onTool?.(name);
  const today = () => localDate(new Date(), tz);
  const evenings = () => {
    const now = usualEvenings(db, user.id);
    return Object.fromEntries(WEEKDAYS.map((d) => [d.name, now[d.value]]));
  };

  return [
    tool(
      "list_settings",
      `Every setting: what it does, its value for ${user.name}, what it can be, and whether it is one value for the whole family. ` +
        "The minutes of an evening are in read_usual_evenings, and what is in a brief is in read_brief_setup.",
      {},
      async () => {
        named("list_settings");
        const points = repo.showsPoints(db, user.id);
        return guarded(() =>
          repo
            .resolveSettings(db, user.id)
            .filter((s) => !OFF_LIMITS.includes(s.key))
            .flatMap((s) => {
              const def = SETTINGS[s.key] as SettingDef<unknown>;
              if (def.needsPoints && !points) return [];
              return [
                {
                  key: s.key,
                  name: def.label,
                  about: def.help,
                  value: s.effective,
                  ...(def.choices ? { choices: def.choices.map((c) => [c.value, c.label]) } : {}),
                  ...(def.range ? { range: def.range } : {}),
                  ...(def.familyOnly ? { wholeFamily: true } : {}),
                },
              ];
            }),
        );
      },
    ),
    tool(
      "change_setting",
      `Change one setting from list_settings, for ${user.name} alone. With whole_family it changes for everyone who hasn't picked their own, so do that only when they say everyone. ` +
        "value null goes back to the family's. You can't change the monthly limit, the model or the thinking level, because those cost money. The model and the thinking level are under the message box, and the limit is in Settings.",
      {
        key: z.string().max(60),
        value: z.union([z.string().max(200), z.number(), z.boolean(), z.null()]),
        whole_family: z.boolean().optional(),
      },
      async (args) => {
        named("change_setting");
        return guarded(() => {
          if ((OFF_LIMITS as readonly string[]).includes(args.key)) {
            throw new ToolError("Only a person changes that one, because it costs money.");
          }
          const def = (SETTINGS as Record<string, SettingDef<unknown>>)[args.key];
          const family = args.whole_family === true || def?.familyOnly === true;
          try {
            repo.setSetting(db, actor, { userId: family ? null : user.id }, args.key, args.value);
          } catch (error) {
            // It says what the value has to be.
            if (error instanceof TypeError) throw new ToolError(error.message);
            throw error;
          }
          const now = repo.resolveSettings(db, user.id).find((s) => s.key === args.key);
          return { setting: def?.label, value: now?.effective };
        });
      },
    ),
    tool(
      "read_usual_evenings",
      `How many minutes ${user.name} usually has for chores on each evening. Only they see these. For tonight alone use the tonight tool.`,
      {},
      async () => {
        named("read_usual_evenings");
        return guarded(evenings);
      },
    ),
    tool(
      "change_usual_evenings",
      `Change how many minutes ${user.name} usually has on an evening. Send only the days that change. For tonight alone use change_tonight.`,
      {
        days: z
          .array(z.object({ weekday, minutes: z.number().int().min(0).max(EVENING_MAX) }))
          .min(1)
          .max(7),
      },
      async (args) => {
        named("change_usual_evenings");
        return guarded(() => {
          const next = [...usualEvenings(db, user.id)];
          for (const d of args.days) next[dayNumber(d.weekday) ?? 0] = d.minutes;
          setUsualEvenings(db, actor, tz, user.id, next);
          return evenings();
        });
      },
    ),
    tool(
      "read_brief",
      `The newest brief ${user.name} got, in full. The older ones are on the page Your brief.`,
      { kind: kind.optional() },
      async (args) => {
        named("read_brief");
        return guarded(() => {
          const brief = newestBrief(db, user.id, args.kind ?? null);
          return brief ? { kind: brief.kind, at: brief.createdAt, text: brief.body } : null;
        });
      },
    ),
    tool(
      "read_brief_setup",
      `How ${user.name}'s morning or weekly brief is set up: when it comes, which parts are in it, and their own prompt, topics, voice and length. Nobody else sees this.`,
      { kind },
      async (args) => {
        named("read_brief_setup");
        return guarded(() => {
          const form = readForm(db, user.id, args.kind);
          const when = briefWhen(db, user.id, args.kind);
          return {
            arrives: when.mode,
            times: Object.fromEntries(WEEKDAYS.map((d) => [d.name, when.timeOn(d.value)])),
            parts: partsOf(args.kind).map(([part, def]) => ({
              part,
              name: def.label,
              about: def.help,
              on: form.parts[part] ?? def.on,
            })),
            webTopics: form.topics,
            prompt: form.prompt,
            voice: form.voice,
            length: form.length,
            ideasLike: form.ideasLike,
          };
        });
      },
    ),
    tool(
      "change_brief_setup",
      `Change ${user.name}'s own brief. Send only what changes. arrives is scheduled, on-demand or off. days are the days it comes, and a weekly brief has one. ` +
        "parts turns parts from read_brief_setup on or off. web_topics is the whole list of things to look up on the web. Each costs a cent or two for every brief, so say that when you add one, and never put a name or anything about the household in one. " +
        "prompt is the person's own instructions for the writer, in their words, and null goes back to yours. It replaces everything, so show it to them first. You can't pick the model here, because that costs money.",
      {
        kind,
        arrives: z.enum(["scheduled", "on-demand", "off"]).optional(),
        time: time.optional(),
        weekend_time: time.nullable().optional(),
        days: z.array(weekday).min(1).max(7).optional(),
        parts: z
          .array(z.object({ part: z.string().max(20), on: z.boolean() }))
          .max(30)
          .optional(),
        web_topics: z.array(z.string().trim().min(1).max(TOPIC_MAX)).max(TOPICS_MAX).optional(),
        prompt: z.string().max(PROMPT_MAX).nullable().optional(),
        voice: values(CHAT_STYLES).nullable().optional(),
        length: values(BRIEF_LENGTHS).nullable().optional(),
      },
      async (args) => {
        named("change_brief_setup");
        return guarded(() => {
          const before = readForm(db, user.id, args.kind);
          const known = new Set<string>(partsOf(args.kind).map(([part]) => part));
          const wrong = args.parts?.find((p) => !known.has(p.part));
          if (wrong) throw new ToolError(`There is no part ${wrong.part} in that brief.`);
          if (args.kind === "weekly" && args.days && args.days.length > 1) {
            throw new ToolError("A weekly brief comes on one day.");
          }
          const next: BriefForm = {
            ...before,
            ...(args.arrives === undefined ? {} : { mode: args.arrives }),
            ...(args.time === undefined ? {} : { time: args.time }),
            ...(args.weekend_time === undefined ? {} : { weekendTime: args.weekend_time }),
            ...(args.days === undefined
              ? {}
              : { days: args.days.flatMap((d) => dayNumber(d) ?? []) }),
            ...(args.web_topics === undefined ? {} : { topics: args.web_topics }),
            ...(args.prompt === undefined ? {} : { prompt: args.prompt }),
            ...(args.voice === undefined ? {} : { voice: args.voice }),
            ...(args.length === undefined ? {} : { length: args.length }),
            parts: {
              ...before.parts,
              // Topics nobody switched on would be looked up by nobody.
              ...(args.web_topics && args.web_topics.length > 0 ? { topics: true } : {}),
              ...Object.fromEntries((args.parts ?? []).map((p) => [p.part as BriefPart, p.on])),
            },
          };
          saveForm(db, actor, args.kind, next);
          const now = readForm(db, user.id, args.kind);
          return {
            saved: true,
            on: partsOf(args.kind).flatMap(([part]) =>
              hasPart(args.kind, now, part) ? [part] : [],
            ),
          };
        });
      },
    ),
    tool(
      "reset_agenda",
      "What to go through in the Sunday reset, the household's weekly talk: last week's wins, chores that kept waiting, what is late, dinners, and ideas people brought. done is set when this week had its reset. " +
        "Use it when they want to do the reset here. Say first that this chat stays in their past chats until they delete it, and that the page Sunday reset keeps nothing of what is said. " +
        "Then take one topic at a time, in a few words, and make each change with your other tools as they decide. Read the days ahead with read_calendar. " +
        "asks are questions for the person in whoId alone, answered with answer_waiting. Never count or compare who did what. At the end, save it with finish_reset.",
      {},
      async () => {
        named("reset_agenda");
        return guarded(async () => {
          const week = resetWeekOf(today());
          const { calendar: _, ...agenda } = await resetAgenda(
            { db, timezone: tz, calendar },
            user,
          );
          return { weekOf: week, done: lastReset(db, week), ...agenda };
        });
      },
    ),
    tool(
      "answer_waiting",
      `Settle a chore that kept waiting, from asks in reset_agenda, when it is ${user.name}'s. keep leaves it, less makes it come round less often, ` +
        "date gives a task a new due_on, ask asks to_id to take this round, and drop removes it.",
      {
        chore_id: id,
        answer: z.enum(SLIP_ANSWERS),
        due_on: ymd.optional(),
        to_id: id.optional(),
      },
      async (args) => {
        named("answer_waiting");
        return guarded(() => {
          const { handoff } = answerSlip(db, actor, tz, args.chore_id, {
            answer: args.answer,
            ...(args.due_on === undefined ? {} : { dueOn: args.due_on }),
            ...(args.to_id === undefined ? {} : { toId: args.to_id }),
          });
          if (handoff) {
            handoffAsked(db, notifier, handoff).catch((error) =>
              console.error("Notification failed:", error),
            );
          }
          return { settled: true };
        });
      },
    ),
    tool(
      "finish_reset",
      "Save the week's Sunday reset once they are through. summary becomes a note that everybody in the household reads, and next week's briefs use it. " +
        "Write two to eight short lines on what they decided and what matters that week. Show it and get a yes first. Leave out anything said in confidence, and who did more.",
      { summary: z.string().trim().min(1).max(SUMMARY_MAX) },
      async (args) => {
        named("finish_reset");
        return guarded(() => {
          const saved = finishReset(db, user, tz, {
            session: randomUUID(),
            summary: args.summary,
            changes: [],
          });
          return { weekOf: saved.weekOf, saved: true };
        });
      },
    ),
  ];
}
