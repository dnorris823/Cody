// The chat's tools for plans and templates that are saved already. draft_plan in tools.ts writes a
// new one for the person to look over.

import { tool } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import { MAX_STEP_LENGTH, MAX_STEPS } from "../../shared/steps.ts";
import { isFinished } from "../../shared/tasks.ts";
import { PLAN_KINDS } from "../../shared/types.ts";
import { closePlan } from "../closePlans.ts";
import { archivePlan, getPlan, savePlan, updatePlan } from "../plans.ts";
import {
  archivePlanTemplate,
  getPlanTemplate,
  saveAsTemplate,
  TemplateError,
  updatePlanTemplate,
  updateTemplateFromPlan,
} from "../planTemplates.ts";
import * as repo from "../repo.ts";
import { guarded, id, title, ymd } from "./toolParts.ts";
import type { ToolContext } from "./tools.ts";

const templateTask = z.object({
  title,
  days_before: z.number().int().optional(),
  days_after: z.number().int().optional(),
  show_days: z.number().int().min(0),
  minutes: z.number().int().min(1).max(600).optional(),
  steps: z.array(z.string().trim().max(MAX_STEP_LENGTH)).max(MAX_STEPS).optional(),
  tag_ids: z.array(id).max(50).optional(),
  waits_for: z.array(z.number().int().min(1)).max(200).optional(),
});

export function planChatTools(ctx: ToolContext) {
  const { db, timezone: tz, user } = ctx;
  const actor: repo.Actor & { userId: number } = { userId: user.id, via: "cody", from: "chat" };
  const named = (name: string) => ctx.onTool?.(name);

  return [
    tool(
      "change_plan",
      "Change a plan from list_plans: its title, kind or days. When its first day moves, its tasks move with it. " +
        "Without plan_id it makes a new plan with no tasks, which needs a title and event_on. When they want help with what to do for it, use draft_plan instead. " +
        "To put a task in a plan, use plan_id in add_chore or change_chore.",
      {
        plan_id: id.optional(),
        title: title.optional(),
        kind: z.enum(PLAN_KINDS).optional(),
        event_on: ymd.optional(),
        ends_on: ymd.nullable().optional(),
      },
      async (args) => {
        named("change_plan");
        return guarded(() => {
          const ends = args.ends_on === undefined ? {} : { endsOn: args.ends_on };
          if (args.plan_id === undefined) {
            if (!args.title || !args.event_on) {
              throw new repo.PlanError("A new plan needs a title and a day.");
            }
            return savePlan(db, actor, tz, {
              title: args.title,
              kind: args.kind ?? "other",
              eventOn: args.event_on,
              ...ends,
            }).plan;
          }
          return updatePlan(db, actor, tz, args.plan_id, {
            ...(args.title === undefined ? {} : { title: args.title }),
            ...(args.kind === undefined ? {} : { kind: args.kind }),
            ...(args.event_on === undefined ? {} : { eventOn: args.event_on }),
            ...ends,
          });
        });
      },
    ),
    tool(
      "close_plan",
      "Close a plan whose event is over. keep_ids are the tasks in it to keep for later. Every other task that is left goes away. " +
        "Name the tasks that are left and ask which to keep, unless the person said.",
      { plan_id: id, keep_ids: z.array(id).max(400) },
      async (args) => {
        named("close_plan");
        return guarded(() => {
          const left = repo
            .listChores(db, tz, user.id)
            .filter((c) => c.plan?.id === args.plan_id && !isFinished(c))
            .map((c) => c.id);
          const closed = closePlan(db, actor, tz, args.plan_id, args.keep_ids);
          const kept = left.filter((c) => args.keep_ids.includes(c)).length;
          return { closed: closed.title, kept, dropped: left.length - kept };
        });
      },
    ),
    tool(
      "delete_plan",
      "Remove a plan and the tasks in it that aren't done, such as for a trip that is off. Only when the person asks to.",
      { plan_id: id },
      async (args) => {
        named("delete_plan");
        return guarded(() => {
          const { title } = getPlan(db, args.plan_id);
          archivePlan(db, actor, tz, args.plan_id);
          return { removed: title };
        });
      },
    ),
    tool(
      "save_plan_template",
      "Save a plan's tasks as a template to start from next time, under title. " +
        "With update true, the template that the plan came from takes over the plan's tasks instead.",
      { plan_id: id, title: title.optional(), update: z.boolean().optional() },
      async (args) => {
        named("save_plan_template");
        return guarded(() =>
          args.update
            ? updateTemplateFromPlan(db, actor, tz, args.plan_id)
            : saveAsTemplate(db, actor, tz, args.plan_id, {
                title: args.title ?? getPlan(db, args.plan_id).title,
              }),
        );
      },
    ),
    tool(
      "change_plan_template",
      "Change a template from list_plan_templates: its name, its kind or its tasks. tasks is the whole new list, in the words that list_plan_templates uses, " +
        "so read the template with its tasks first and send back the ones that stay. Plans made from it before stay as they are.",
      {
        template_id: id,
        title: title.optional(),
        kind: z.enum(PLAN_KINDS).optional(),
        tasks: z.array(templateTask).min(1).max(200).optional(),
      },
      async (args) => {
        named("change_plan_template");
        return guarded(() => {
          const tasks = args.tasks?.map((t) => {
            const fromEnd = t.days_after !== undefined;
            return {
              title: t.title,
              dueOffset: t.days_after ?? 0 - (t.days_before ?? 0),
              fromEnd,
              showDays: t.show_days,
              estimateMinutes: t.minutes ?? null,
              steps: t.steps ?? [],
              tagIds: t.tag_ids ?? [],
              waitsFor: (t.waits_for ?? []).map((n) => n - 1),
            };
          });
          if (tasks?.some((t) => t.waitsFor.some((n) => n >= tasks.length))) {
            throw new TemplateError("A task waits for one that isn't in the list.");
          }
          return updatePlanTemplate(db, actor, args.template_id, {
            ...(args.title === undefined ? {} : { title: args.title }),
            ...(args.kind === undefined ? {} : { kind: args.kind }),
            ...(tasks === undefined ? {} : { tasks }),
          });
        });
      },
    ),
    tool(
      "delete_plan_template",
      "Remove a template. Plans made from it stay. Only when the person asks to.",
      { template_id: id },
      async (args) => {
        named("delete_plan_template");
        return guarded(() => {
          const { title } = getPlanTemplate(db, args.template_id);
          archivePlanTemplate(db, actor, args.template_id);
          return { removed: title };
        });
      },
    ),
  ];
}
