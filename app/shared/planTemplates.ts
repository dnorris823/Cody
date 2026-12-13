// Plan templates (issue 203): turning one into a draft, and working out what a
// plan would change in the template it came from. Nothing here reads or writes the
// database.

import { wouldCircle } from "./planDraft.ts";
import { offsetLabel } from "./plans.ts";
import { sameTask } from "./sameTitle.ts";
import type { PlanDraft, PlanTemplate, PlanTemplateTask, TemplateChange } from "./types.ts";

/** A template's tasks as a draft for the review sheet. It has no day, so the sheet asks. */
export function draftFromTemplate(template: PlanTemplate): PlanDraft {
  return {
    title: template.title,
    kind: template.kind,
    eventOn: null,
    endsOn: null,
    note: null,
    templateId: template.id,
    tasks: template.tasks.map((task) => ({ ...task, suggestedId: null })),
  };
}

/** "3 weeks before", "On the day", "1 day after it ends", "2 days after it starts". */
export function templateDayLabel({
  dueOffset,
  fromEnd,
}: Pick<PlanTemplateTask, "dueOffset" | "fromEnd">): string {
  if (fromEnd) return `${offsetLabel(dueOffset)} it ends`;
  return dueOffset > 0 ? `${offsetLabel(dueOffset)} it starts` : offsetLabel(dueOffset);
}

/** The order a template keeps its tasks in: by day, and as they came within one. */
export function byTemplateDay(a: PlanTemplateTask, b: PlanTemplateTask): number {
  return Number(a.fromEnd) - Number(b.fromEnd) || a.dueOffset - b.dueOffset;
}

/**
 * Each task's name in a comparison. A task is the same one when its title is, so a
 * renamed task is one that goes and one that is new. Two with one title count on.
 */
function keysOf(tasks: readonly PlanTemplateTask[]): string[] {
  const seen = new Map<string, number>();
  return tasks.map(({ title }) => {
    const name = sameTask(title);
    const n = (seen.get(name) ?? 0) + 1;
    seen.set(name, n);
    return `${name}#${n}`;
  });
}

/** Each of the plan's tasks beside the template's task it stands for. Null for a new one. */
export function matchTasks(
  template: readonly PlanTemplateTask[],
  fromPlan: readonly PlanTemplateTask[],
): Array<PlanTemplateTask | null> {
  const keys = keysOf(template);
  return keysOf(fromPlan).map((key) => template[keys.indexOf(key)] ?? null);
}

const sameSet = <T>(a: readonly T[], b: readonly T[]) =>
  a.length === b.length && a.every((x) => b.includes(x));

/** "Waits for Book the travel and Pack", or "Waits for nothing". */
function waitsLabel(titles: readonly string[]): string {
  if (titles.length === 0) return "Waits for nothing";
  return `Waits for ${[titles.slice(0, -1).join(", "), titles.at(-1)].filter(Boolean).join(" and ")}`;
}

const dayCount = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;

/**
 * What the plan's tasks would change in the template: the new ones, the different
 * ones, then the ones that go. The order of tasks due on one day doesn't count.
 * Changes nothing. `tagName` names a tag in the list.
 */
export function templateChanges(
  template: readonly PlanTemplateTask[],
  fromPlan: readonly PlanTemplateTask[],
  tagName: (id: number) => string,
): TemplateChange[] {
  const [oldKeys, newKeys] = [keysOf(template), keysOf(fromPlan)];
  const added: TemplateChange[] = [];
  const changed: TemplateChange[] = [];
  for (const [i, task] of fromPlan.entries()) {
    const key = newKeys[i] as string;
    const was = template[oldKeys.indexOf(key)];
    if (!was) {
      added.push({ key, action: "add", title: task.title, details: [templateDayLabel(task)] });
      continue;
    }
    const details: string[] = [];
    if (was.title !== task.title) details.push(`Was called "${was.title}"`);
    const [day, oldDay] = [templateDayLabel(task), templateDayLabel(was)];
    if (day !== oldDay) details.push(`${day}, not ${oldDay.toLowerCase()}`);
    if (was.showDays !== task.showDays) {
      details.push(`Shows ${dayCount(task.showDays)} early, not ${was.showDays}`);
    }
    if (was.estimateMinutes !== task.estimateMinutes) {
      details.push(
        task.estimateMinutes === null ? "No time set" : `Takes ${task.estimateMinutes} min`,
      );
    }
    if (JSON.stringify(was.steps) !== JSON.stringify(task.steps)) {
      details.push(task.steps.length === 0 ? "No steps" : `Steps: ${task.steps.join(", ")}`);
    }
    if (!sameSet(was.tagIds, task.tagIds)) {
      details.push(
        task.tagIds.length === 0 ? "No tags" : `Tagged ${task.tagIds.map(tagName).join(", ")}`,
      );
    }
    const waits = task.waitsFor.map((n) => newKeys[n]);
    const oldWaits = was.waitsFor.map((n) => oldKeys[n]);
    if (!sameSet(waits, oldWaits)) {
      details.push(waitsLabel(task.waitsFor.flatMap((n) => fromPlan[n]?.title ?? [])));
    }
    if (details.length > 0) changed.push({ key, action: "change", title: task.title, details });
  }
  const gone = template.flatMap((task, i): TemplateChange[] => {
    const key = oldKeys[i] as string;
    return newKeys.includes(key) ? [] : [{ key, action: "remove", title: task.title, details: [] }];
  });
  return [...added, ...changed, ...gone];
}

/**
 * The template's tasks once the plan's changes go in, without the ones a person
 * left out. A wait for a task that isn't there goes, and so does one that would
 * close a circle, which a mix of old and new waits can make.
 */
export function applyChanges(
  template: readonly PlanTemplateTask[],
  fromPlan: readonly PlanTemplateTask[],
  leaveOut: ReadonlySet<string>,
): PlanTemplateTask[] {
  const [oldKeys, newKeys] = [keysOf(template), keysOf(fromPlan)];
  const merged: Array<{ key: string; task: PlanTemplateTask; waits: string[] }> = [];
  const put = (list: readonly PlanTemplateTask[], keys: readonly string[], i: number) => {
    const task = list[i] as PlanTemplateTask;
    merged.push({
      key: keys[i] as string,
      task,
      waits: task.waitsFor.flatMap((n) => keys[n] ?? []),
    });
  };
  for (const [i, key] of newKeys.entries()) {
    const was = oldKeys.indexOf(key);
    if (!leaveOut.has(key)) put(fromPlan, newKeys, i);
    else if (was >= 0) put(template, oldKeys, was);
  }
  for (const [i, key] of oldKeys.entries()) {
    if (!newKeys.includes(key) && leaveOut.has(key)) put(template, oldKeys, i);
  }

  const waits = new Map<string, string[]>();
  for (const { key, waits: wanted } of merged) {
    const kept: string[] = [];
    waits.set(key, kept);
    for (const first of wanted) {
      if (merged.some((m) => m.key === first) && !wouldCircle(waits, key, first)) kept.push(first);
    }
  }
  return merged.map(({ key, task }) => ({
    ...task,
    waitsFor: (waits.get(key) ?? []).map((first) => merged.findIndex((m) => m.key === first)),
  }));
}
