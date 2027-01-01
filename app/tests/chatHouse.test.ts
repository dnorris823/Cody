// What the chat does that so far only a page did: chores, plans, templates, areas and pausing.
// Invented people and chores.

import { beforeEach, describe, expect, it } from "vitest";
import { codyTools } from "../server/agent/tools.ts";
import { calendarFor } from "../server/calendar.ts";
import { localDate } from "../server/dates.ts";
import { googleFor } from "../server/google.ts";
import { currentPause } from "../server/pause.ts";
import { listPlans } from "../server/plans.ts";
import { listPlanTemplates } from "../server/planTemplates.ts";
import * as repo from "../server/repo.ts";
import { undo } from "../server/undo.ts";
import { addDays } from "../shared/calendarDates.ts";
import type { User } from "../shared/types.ts";
import { makeApp, testConfig } from "./helpers.ts";

const tz = testConfig.timezone;
const calendar = calendarFor(googleFor(null, "unused"), tz);
const today = localDate(new Date(), tz);
let t: ReturnType<typeof makeApp>;
beforeEach(() => {
  t = makeApp();
});

const chat =
  (user: User) =>
  async (name: string, args: Record<string, unknown> = {}) => {
    const list = codyTools({ db: t.db, timezone: tz, notifier: t.notifier, calendar, user });
    const found = list.find((x) => x.name === name);
    if (!found) throw new Error(`no tool ${name}`);
    // biome-ignore lint/suspicious/noExplicitAny: each tool checks its own input
    const result = (await found.handler(args as any, undefined)) as any;
    const text = result.content[0].text as string;
    return result.isError ? { error: text } : JSON.parse(text);
  };
const chores = () => repo.listChores(t.db, tz, null);
const titled = (title: string) => chores().find((c) => c.title === title);
const add = (title: string, more: Record<string, unknown> = {}) =>
  repo.createChore(t.db, { userId: t.alex.id, via: "app" }, tz, {
    title,
    areaId: null,
    assigneeId: t.alex.id,
    cadence: "weekly",
    ...more,
  });
const undoLast = () => {
  const [last] = repo.listHistory(t.db, 1, t.alex.id);
  undo(t.db, { userId: t.alex.id, via: "app" }, tz, last?.id ?? 0);
  return last;
};

describe("chores in the chat", () => {
  it("changes only what is said, and Undo takes it back", async () => {
    const { id } = add("Mop the hall");
    const use = chat(t.alex);
    await use("change_chore", { chore_id: id, cadence: "every", every_days: 10, minutes: 25 });
    expect(titled("Mop the hall")).toMatchObject({
      cadence: "every",
      everyDays: 10,
      estimateMinutes: 25,
      assigneeId: t.alex.id,
    });
    expect(undoLast()).toMatchObject({ via: "cody" });
    expect(titled("Mop the hall")?.cadence).toBe("weekly");
    await use("change_chore", { chore_id: id, cadence: "weekly", weekday: "saturday" });
    expect(titled("Mop the hall")?.weekday).toBe(6);
  });

  it("says why when it can't", async () => {
    const { id } = add("Mop the hall");
    const said = await chat(t.alex)("change_chore", { chore_id: id, cadence: "every" });
    expect(said.error).toBeTruthy();
    expect((await chat(t.alex)("change_chore", { chore_id: 999, title: "x" })).error).toBeTruthy();
  });

  it("removes one, takes back a done one, and writes and ticks steps", async () => {
    const { id } = add("Mop the hall");
    const use = chat(t.alex);
    await use("complete_chore", { chore_id: id });
    await use("not_done", { chore_id: id });
    expect(titled("Mop the hall")?.lastDoneAt).toBeNull();
    await use("set_steps", { chore_id: id, steps: ["Fill the bucket", "Mop"] });
    const listed = (await use("list_chores")).find((c: { id: number }) => c.id === id);
    await use("tick_step", { chore_id: id, step_id: listed.steps[0].id, done: true });
    expect(titled("Mop the hall")?.steps.map((s) => s.done)).toEqual([true, false]);
    await use("delete_chore", { chore_id: id });
    expect(chores()).toEqual([]);
  });

  it("makes one wait for another, and lets it go", async () => {
    const [first, second] = [add("Wash the towels"), add("Fold the towels")];
    const use = chat(t.alex);
    await use("set_wait", { chore_id: second.id, for_id: first.id, waits: true });
    expect(titled("Fold the towels")?.waitsFor.map((w) => w.id)).toEqual([first.id]);
    const round = await use("set_wait", { chore_id: first.id, for_id: second.id, waits: true });
    expect(round.error).toBeTruthy();
    await use("set_wait", { chore_id: second.id, for_id: first.id, waits: false });
    expect(titled("Fold the towels")?.waitsFor).toEqual([]);
  });

  it("asks for a hand, and the other person answers in their own chat", async () => {
    const { id } = add("Mop the hall");
    await chat(t.alex)("ask_for_hand", { chore_id: id, step: "ask", to_id: t.sam.id });
    const [seen] = await chat(t.sam)("list_chores");
    expect(seen.asked).toEqual({ state: "asked", by: t.alex.id, to: t.sam.id });
    await chat(t.sam)("ask_for_hand", { chore_id: id, step: "take" });
    expect(titled("Mop the hall")?.effectiveAssigneeId).toBe(t.sam.id);
    await chat(t.sam)("ask_for_hand", { chore_id: id, step: "give_back" });
    expect(titled("Mop the hall")?.effectiveAssigneeId).toBe(t.alex.id);
    const none = await chat(t.alex)("ask_for_hand", { chore_id: id, step: "take" });
    expect(none.error).toBe("Nobody asked about that one.");
  });

  it("starts the clock and stops it", async () => {
    const { id } = add("Mop the hall");
    await chat(t.alex)("time_chore", { chore_id: id, what: "start" });
    expect(repo.openSessionFor(t.db, t.alex.id)?.choreId).toBe(id);
    expect((await chat(t.sam)("time_chore", { chore_id: id, what: "stop" })).error).toBeTruthy();
    await chat(t.alex)("time_chore", { chore_id: id, what: "stop" });
    expect(repo.openSessionFor(t.db, t.alex.id)).toBeNull();
  });

  it("adds an area and gives it to somebody", async () => {
    const area = await chat(t.alex)("change_area", { name: "Garden", owner_id: t.sam.id });
    await chat(t.alex)("change_area", { area_id: area.id, owner_id: null });
    expect(repo.listAreas(t.db).find((a) => a.name === "Garden")?.ownerId).toBeNull();
    expect((await chat(t.alex)("change_area", {})).error).toBeTruthy();
  });
});

describe("pausing in the chat", () => {
  it("pauses, changes only the day, and ends it", async () => {
    const [mop, cat] = [add("Mop the hall"), add("Feed the cat", { cadence: "daily" })];
    const use = chat(t.alex);
    const until = addDays(today, 5);
    const first = await use("pause_house", { from: today, until, carry_on_ids: [cat.id] });
    expect(first.standStill.map((c: { id: number }) => c.id)).toEqual([mop.id]);
    await use("pause_house", { until: addDays(today, 8) });
    expect(currentPause(t.db, tz)).toMatchObject({ endsOn: addDays(today, 8), stopped: [mop.id] });
    await use("end_pause");
    expect((await use("read_pause")).paused).toBe(false);
    expect((await use("end_pause")).error).toBe("The house isn't paused.");
  });
});

describe("plans in the chat", () => {
  const eventOn = addDays(today, 30);

  it("makes one, puts a task in it, and moves both", async () => {
    const use = chat(t.alex);
    const plan = await use("change_plan", { title: "Lake trip", kind: "trip", event_on: eventOn });
    await use("add_chore", {
      title: "Book the boat",
      cadence: "once",
      plan_id: plan.id,
      days_before: 10,
    });
    expect(titled("Book the boat")?.dueOn).toBe(addDays(eventOn, -10));
    await use("change_plan", { plan_id: plan.id, event_on: addDays(eventOn, 2) });
    expect(titled("Book the boat")?.dueOn).toBe(addDays(eventOn, -8));
    expect((await use("list_plans"))[0]).toMatchObject({ title: "Lake trip", tasks: 1 });
    await use("delete_plan", { plan_id: plan.id });
    expect(listPlans(t.db)).toEqual([]);
    expect((await use("change_plan", { title: "No day" })).error).toBeTruthy();
  });

  it("saves one as a template, changes it and removes it", async () => {
    const use = chat(t.alex);
    const plan = await use("change_plan", { title: "Lake trip", kind: "trip", event_on: eventOn });
    for (const title of ["Book the boat", "Pack"]) {
      await use("add_chore", { title, cadence: "once", plan_id: plan.id, days_before: 3 });
    }
    const made = await use("save_plan_template", { plan_id: plan.id, title: "Boat trip" });
    const library = await use("list_plan_templates", { kinds: ["trip"] });
    const read = library.templates.find((x: { id: number }) => x.id === made.id);
    expect(read.tasks).toHaveLength(2);
    const { n: _, ...boat } = read.tasks[0];
    await use("change_plan_template", {
      template_id: made.id,
      tasks: [boat, { title: "Wash the boat", days_after: 1, show_days: 1, waits_for: [1] }],
    });
    const now = () => listPlanTemplates(t.db).find((x) => x.id === made.id);
    expect(now()?.tasks.map((x) => [x.title, x.dueOffset, x.fromEnd, x.waitsFor])).toEqual([
      ["Book the boat", -3, false, []],
      ["Wash the boat", 1, true, [0]],
    ]);
    await use("delete_plan_template", { template_id: made.id });
    expect(now()).toBeUndefined();
  });

  it("closes one that is over, and keeps what was said", async () => {
    const use = chat(t.alex);
    const plan = await use("change_plan", { title: "Lake trip", kind: "trip", event_on: eventOn });
    for (const title of ["Send the photos", "Pack"]) {
      await use("add_chore", { title, cadence: "once", plan_id: plan.id, days_before: 3 });
    }
    expect((await use("close_plan", { plan_id: plan.id, keep_ids: [] })).error).toBeTruthy();
    const past = addDays(today, -3);
    t.db
      .prepare("UPDATE plans SET event_on = ?, ends_on = ? WHERE id = ?")
      .run(past, past, plan.id);
    const keep = titled("Send the photos")?.id;
    const closed = await use("close_plan", { plan_id: plan.id, keep_ids: [keep] });
    expect(closed).toEqual({ closed: "Lake trip", kept: 1, dropped: 1 });
    expect(chores().map((c) => c.title)).toEqual(["Send the photos"]);
  });
});
