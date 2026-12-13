// Plan templates (issue 203). Invented people, plans and tasks only.

import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { planTools } from "../server/agent/tools.ts";
import type { Calendar } from "../server/calendar.ts";
import { MIGRATIONS, migrate } from "../server/db.ts";
import { getPlan, listPlans, savePlan, updatePlan } from "../server/plans.ts";
import {
  archivePlanTemplate,
  changesForTemplate,
  getPlanTemplate,
  listPlanTemplates,
  type planLibrary,
  saveAsTemplate,
  updatePlanTemplate,
  updateTemplateFromPlan,
} from "../server/planTemplates.ts";
import * as repo from "../server/repo.ts";
import { undo } from "../server/undo.ts";
import { wouldCircle } from "../shared/planDraft.ts";
import { applyChanges, draftFromTemplate, templateChanges } from "../shared/planTemplates.ts";
import type { Plan, PlanTemplate, PlanTemplateTask } from "../shared/types.ts";
import { planBody, startReview, templateBody } from "../src/lib/planReview.ts";
import { on, tz, waitsFixture } from "./waitsFixture.ts";

const FAKE_CARD = "4111 1111 1111 1111";

let f: ReturnType<typeof waitsFixture>;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: on("2027-04-01") });
  f = waitsFixture();
});
afterEach(() => {
  vi.useRealTimers();
});

const db = () => f.t.db;
const starter = (title: string) =>
  listPlanTemplates(db()).find((t) => t.title === title) as PlanTemplate;

/** A template's tasks as title, day, whether it counts from the end, and what each waits for. */
const shape = ({ tasks }: Pick<PlanTemplate, "tasks">) =>
  tasks.map((t) => [
    t.title,
    t.dueOffset,
    t.fromEnd,
    t.waitsFor.map((n) => tasks[n]?.title).sort(),
  ]);

/** A week away, with waits, steps, a tag, an exact date and a job for afterwards. */
function lakeWeek() {
  const outside = repo.createTag(db(), f.alex, {
    name: "Outside",
    color: "#3f8f5a",
    points: 0,
    goesFirst: false,
  });
  const { plan } = savePlan(db(), f.alex, tz, {
    title: "Lake week",
    kind: "trip",
    eventOn: "2027-06-12",
    endsOn: "2027-06-19",
    tasks: [
      { title: "Unpack", dueOffset: 8, showDays: 1 },
      { title: "Book the cabin", dueOffset: -35, showDays: 14, typedEstimateMinutes: 30 },
      { title: "Renew the pass", dueOn: "2027-06-02", dueOffset: null },
      {
        title: "Pack the boat",
        dueOffset: -2,
        showDays: 2,
        assigneeId: f.t.sam.id,
        steps: ["Oars", "Life vests"],
        tagIds: [outside.id],
        waitsFor: [1, 2],
      },
    ],
  });
  return { plan, outside };
}
const idOf = (title: string) => f.chores().find((c) => c.title === title)?.id as number;

/** Make a plan through the same steps as the sheet: template, review, save. */
function planFrom(template: PlanTemplate, eventOn: string, endsOn = "") {
  const review = { ...startReview(draftFromTemplate(template), false), eventOn, endsOn };
  const { fromCody: _fromCody, ...body } = planBody(review, "2027-04-01");
  return savePlan(db(), f.alex, tz, body);
}

/** A task added to a plan by hand. */
const addTo = (plan: Plan, title: string, dueOffset: number) =>
  repo.createChore(db(), f.alex, tz, {
    title,
    areaId: null,
    assigneeId: f.t.sam.id,
    cadence: "once",
    planId: plan.id,
    dueOffset,
  });

describe("the starters", () => {
  it("are six plain lists, with no names, dates or people", () => {
    const templates = listPlanTemplates(db());
    expect(templates.map((t) => [t.title, t.kind, t.tasks.length])).toEqual([
      ["Birthday", "birthday", 12],
      ["End of school", "school", 10],
      ["Holiday", "holiday", 12],
      ["Start of school", "school", 12],
      ["Trip", "trip", 13],
      ["Visitors", "visitors", 9],
    ]);
    const words = JSON.stringify(templates.map((t) => t.tasks));
    for (const person of [f.t.alex, f.t.sam]) expect(words).not.toContain(person.name);
    expect(words).not.toMatch(/\d{4}|@|January|June|December/);
  });

  it("hold waits that make sense: never for a later task, and never in a circle", () => {
    const day = (t?: PlanTemplateTask) => (t ? t.dueOffset + (t.fromEnd ? 1000 : 0) : Number.NaN);
    for (const { title, tasks } of listPlanTemplates(db())) {
      const waits = new Map<number, number[]>();
      for (const [i, task] of tasks.entries()) {
        for (const first of task.waitsFor) {
          expect(day(tasks[first]), `${title}: ${task.title}`).toBeLessThanOrEqual(day(task));
          expect(wouldCircle(waits, i, first)).toBe(false);
          waits.set(i, [...(waits.get(i) ?? []), first]);
        }
      }
    }
  });
});

describe("saving a plan as a template", () => {
  it("keeps the days from the event, steps, tags, time and waits, and no person or date", () => {
    const { plan, outside } = lakeWeek();
    const template = saveAsTemplate(db(), f.alex, tz, plan.id, { title: " Lake week " });
    expect(template).toMatchObject({ title: "Lake week", kind: "trip" });
    const plain = { estimateMinutes: null, steps: [], tagIds: [], waitsFor: [], fromEnd: false };
    expect(template.tasks).toEqual([
      { ...plain, title: "Book the cabin", dueOffset: -35, showDays: 14, estimateMinutes: 30 },
      // June 2 is 10 days before June 12.
      { ...plain, title: "Renew the pass", dueOffset: -10, showDays: 7 },
      {
        ...plain,
        title: "Pack the boat",
        dueOffset: -2,
        showDays: 2,
        steps: ["Oars", "Life vests"],
        tagIds: [outside.id],
        waitsFor: expect.arrayContaining([0, 1]),
      },
      // One day after the last day, whatever the length.
      { ...plain, title: "Unpack", dueOffset: 1, fromEnd: true, showDays: 1 },
    ]);
    const stored = db().prepare("SELECT * FROM plan_template_tasks WHERE template_id = ?");
    expect(JSON.stringify(stored.all(template.id))).not.toMatch(/2027|assignee/);
    expect(getPlan(db(), plan.id).template).toEqual({ id: template.id, title: "Lake week" });
    expect(f.latest()).toMatchObject({
      entity: "plan_template",
      summary: "Saved Lake week as a template with 4 tasks",
      undoable: true,
    });
  });

  it("is undone as one change, and the plan then has no template", () => {
    const { plan } = lakeWeek();
    saveAsTemplate(db(), f.alex, tz, plan.id, { title: "Lake" });
    f.undoLatest();
    expect(listPlanTemplates(db())).toHaveLength(6);
    expect(getPlan(db(), plan.id)).toMatchObject({ template: null, tasks: 4 });
  });

  it("refuses a name that is taken, an empty plan and a secret, and then saves nothing", () => {
    const { plan } = lakeWeek();
    const empty = savePlan(db(), f.alex, tz, {
      title: "Picnic",
      kind: "other",
      eventOn: "2027-06-12",
    });
    const before = f.history().length;
    const save = (title: string, id = plan.id) => saveAsTemplate(db(), f.alex, tz, id, { title });
    expect(() => save("birthday")).toThrow("There is already a template called Birthday.");
    expect(() => save(`Card ${FAKE_CARD}`)).toThrow(/looks like a secret/);
    expect(() => save("  ")).toThrow("A template needs a name.");
    expect(() => save("Picnic", empty.plan.id)).toThrow("at least one task");
    expect(f.history()).toHaveLength(before);
    expect(listPlanTemplates(db())).toHaveLength(6);
  });

  it("takes back a delay, so one late task doesn't move next year's list", () => {
    const { plan, tasks } = savePlan(db(), f.alex, tz, {
      title: "Lake week",
      kind: "trip",
      eventOn: "2027-06-12",
      tasks: [
        { title: "Book the cabin", dueOffset: -35 },
        { title: "Book the boat", dueOffset: -20, waitsFor: [0] },
        { title: "Pay for the boat", dueOffset: -3, waitsFor: [1] },
      ],
    });
    // Due May 8, done May 15.
    vi.setSystemTime(on("2027-05-15"));
    f.done(tasks[0]?.id as number);
    expect(f.get(tasks[1]?.id as number).plan?.dueOffset).toBe(-13);
    // It had room for only 3 of the 7 days.
    expect(f.get(tasks[2]?.id as number).plan?.dueOffset).toBe(0);
    const template = saveAsTemplate(db(), f.alex, tz, plan.id, { title: "Lake" });
    const days = () => template.tasks.map((t) => [t.title, t.dueOffset]);
    expect(days()).toEqual([
      ["Book the cabin", -35],
      ["Book the boat", -20],
      ["Pay for the boat", -3],
    ]);
    // A day someone picks after the delay is the one to keep.
    repo.updateChore(db(), f.alex, tz, tasks[1]?.id as number, { dueOffset: -10 });
    expect(changesForTemplate(db(), f.alex, tz, plan.id).changes.map((c) => c.details)).toEqual([
      ["10 days before, not 20 days before"],
    ]);
  });
});

describe("a plan from a template", () => {
  it("has every task and wait, nobody on it, and the template it came from", () => {
    const { plan: first } = lakeWeek();
    const template = saveAsTemplate(db(), f.alex, tz, first.id, { title: "Lake" });
    // Three days this time, not eight.
    const { plan, tasks } = planFrom(template, "2027-08-06", "2027-08-08");
    expect(plan.template).toEqual({ id: template.id, title: "Lake" });
    expect(tasks.map((t) => [t.title, t.dueOn, t.assigneeId])).toEqual([
      ["Book the cabin", "2027-07-02", null],
      ["Renew the pass", "2027-07-27", null],
      ["Pack the boat", "2027-08-04", null],
      ["Unpack", "2027-08-09", null],
    ]);
    const boat = tasks[2];
    expect(boat?.waitsFor.map((w) => w.title).sort()).toEqual(["Book the cabin", "Renew the pass"]);
    expect(boat?.waitsFor.every((w) => w.lateDays === 0)).toBe(true);
    expect(boat?.steps.map((s) => s.text)).toEqual(["Oars", "Life vests"]);
    expect(boat?.tags.map((t) => t.name)).toEqual(["Outside"]);
    expect(f.latest().via).toBe("app");
    // And back again, with nothing lost on the way.
    const again = saveAsTemplate(db(), f.alex, tz, plan.id, { title: "Lake again" });
    expect(shape(again)).toEqual(shape(template));
  });

  it("still saves when someone removed the template in the meantime", () => {
    const trip = starter("Trip");
    archivePlanTemplate(db(), f.sam, trip.id);
    expect(planFrom(trip, "2027-08-06").plan.template).toBeNull();
  });

  it("keeps a task in the middle of the event where it was", () => {
    const { plan } = savePlan(db(), f.alex, tz, {
      title: "Lake week",
      kind: "trip",
      eventOn: "2027-06-12",
      endsOn: "2027-06-19",
      tasks: [{ title: "Refill the water", dueOffset: 3 }],
    });
    const template = saveAsTemplate(db(), f.alex, tz, plan.id, { title: "Lake" });
    expect(template.tasks[0]).toMatchObject({ dueOffset: 3, fromEnd: false });
    const { tasks } = planFrom(template, "2027-08-01", "2027-08-08");
    expect(tasks[0]?.dueOn).toBe("2027-08-04");
  });
});

describe("updating a template from a plan", () => {
  const changes = (plan: Plan) => changesForTemplate(db(), f.alex, tz, plan.id).changes;

  /** A template saved from the lake plan, and a new plan made from it. */
  function lakeAgain() {
    const { plan: first } = lakeWeek();
    const template = saveAsTemplate(db(), f.alex, tz, first.id, { title: "Lake" });
    // Both plans name their tasks alike, and idOf finds the first one.
    for (const c of f.chores()) repo.archiveChore(db(), f.alex, tz, c.id);
    const { plan } = planFrom(template, "2027-08-06", "2027-08-08");
    return { template, plan };
  }

  it("finds nothing to change in a plan nobody touched", () => {
    expect(changes(lakeAgain().plan)).toEqual([]);
    for (const title of ["Trip", "Birthday", "Holiday", "Visitors", "Start of school"]) {
      expect(changes(planFrom(starter(title), "2027-08-06", "2027-08-08").plan)).toEqual([]);
    }
  });

  it("lists what would change, changes it, and keeps the name", () => {
    const { template, plan } = lakeAgain();
    updatePlan(db(), f.alex, tz, plan.id, { title: "Lake with friends" });
    repo.archiveChore(db(), f.alex, tz, idOf("Renew the pass"));
    repo.updateChore(db(), f.alex, tz, idOf("Book the cabin"), {
      dueOffset: -42,
      typedEstimateMinutes: null,
    });
    f.wait(idOf("Pack the boat"), addTo(plan, "Rent a kayak", -14).id);

    expect(changes(plan)).toEqual([
      { key: "rent a kayak#1", action: "add", title: "Rent a kayak", details: ["2 weeks before"] },
      {
        key: "book the cabin#1",
        action: "change",
        title: "Book the cabin",
        details: ["6 weeks before, not 5 weeks before", "No time set"],
      },
      {
        key: "pack the boat#1",
        action: "change",
        title: "Pack the boat",
        details: [expect.stringMatching(/^Waits for .* and .*$/)],
      },
      { key: "renew the pass#1", action: "remove", title: "Renew the pass", details: [] },
    ]);

    const before = shape(template);
    const updated = updateTemplateFromPlan(db(), f.alex, tz, plan.id);
    expect(updated).toMatchObject({ id: template.id, title: "Lake" });
    expect(shape(updated)).toEqual([
      ["Book the cabin", -42, false, []],
      ["Rent a kayak", -14, false, []],
      ["Pack the boat", -2, false, ["Book the cabin", "Rent a kayak"]],
      ["Unpack", 1, true, []],
    ]);
    expect(changes(plan)).toEqual([]);
    expect(f.latest().summary).toBe("Changed the Lake template");
    f.undoLatest();
    expect(shape(getPlanTemplate(db(), template.id))).toEqual(before);
  });

  it("leaves out what a person unticked, with any wait for it", () => {
    const { plan } = lakeAgain();
    repo.archiveChore(db(), f.alex, tz, idOf("Renew the pass"));
    f.wait(idOf("Pack the boat"), addTo(plan, "Rent a kayak", -14).id);
    const left = ["rent a kayak#1", "renew the pass#1"];
    expect(shape(updateTemplateFromPlan(db(), f.alex, tz, plan.id, left))).toEqual([
      ["Book the cabin", -35, false, []],
      ["Renew the pass", -10, false, []],
      ["Pack the boat", -2, false, ["Book the cabin"]],
      ["Unpack", 1, true, []],
    ]);
  });

  it("ignores a day that only a late start or a late task changed", () => {
    // Two weeks before the trip, half of the list is due today.
    const { plan, tasks } = planFrom(starter("Trip"), "2027-04-15", "2027-04-22");
    expect(tasks[0]?.dueOn).toBe("2027-04-01");
    expect(changes(plan)).toEqual([]);
    // The travel is booked 4 days late, so what waits for it moves.
    vi.setSystemTime(on("2027-04-05"));
    f.done(idOf("Book the travel"));
    expect(f.get(idOf("Check everyone's travel documents")).dueOn).toBe("2027-04-05");
    expect(changes(plan)).toEqual([]);
  });

  it("says so when the plan has no template, or it was removed", () => {
    const { plan } = lakeWeek();
    expect(() => changes(plan)).toThrow(repo.NotFoundError);
    const birthday = starter("Birthday");
    const from = planFrom(birthday, "2027-08-06").plan;
    archivePlanTemplate(db(), f.alex, birthday.id);
    expect(getPlan(db(), from.id).template).toBeNull();
    expect(() => updateTemplateFromPlan(db(), f.alex, tz, from.id)).toThrow(repo.NotFoundError);
    // Undo brings back the template, and the plan is linked to it again.
    f.undoLatest();
    expect(getPlan(db(), from.id).template?.id).toBe(birthday.id);
  });
});

describe("comparing two lists", () => {
  const task = (title: string, dueOffset: number, waitsFor: number[] = []): PlanTemplateTask => ({
    title,
    dueOffset,
    fromEnd: false,
    showDays: 7,
    estimateMinutes: null,
    steps: [],
    tagIds: [],
    waitsFor,
  });

  it("never mixes old and new waits into a circle", () => {
    const old = [task("Wash", -4, [1]), task("Dry", -4)];
    const now = [task("Wash", -4), task("Dry", -4, [0])];
    expect(templateChanges(old, now, String).map((c) => c.details)).toEqual([
      ["Waits for nothing"],
      ["Waits for Wash"],
    ]);
    const merged = applyChanges(old, now, new Set(["wash#1"]));
    expect(merged.map((t) => t.waitsFor)).toEqual([[1], []]);
  });

  it("tells two tasks with one title apart", () => {
    const old = [task("Call the school", -9), task("Call the school", -2)];
    expect(templateChanges(old, old, String)).toEqual([]);
    expect(templateChanges(old, old.slice(0, 1), String)).toMatchObject([
      { key: "call the school#2", action: "remove" },
    ]);
  });
});

describe("changing a template", () => {
  it("sorts the tasks, keeps their waits, and can be undone", () => {
    const { id } = starter("Visitors");
    const before = getPlanTemplate(db(), id);
    const review = startReview(draftFromTemplate(before), false);
    // The form gives back exactly what it was given.
    expect({ id, ...templateBody(review) }).toEqual(before);
    const body = templateBody({
      ...review,
      title: "Grandparents",
      tasks: review.tasks.map((t) =>
        t.title === "Wash the guest bedding and towels"
          ? { ...t, days: { ...t.days, unit: "weeks-before", count: "3" } }
          : t.title === "Plan the meals"
            ? { ...t, keep: false }
            : t,
      ),
    });
    const after = updatePlanTemplate(db(), f.alex, id, body);
    expect(after.tasks[0]).toMatchObject({ title: "Wash the guest bedding and towels" });
    expect(shape(after)).toContainEqual([
      "Make up the guest bed",
      -1,
      false,
      ["Wash the guest bedding and towels"],
    ]);
    expect(shape(after)).toContainEqual(["Buy the groceries", -2, false, []]);
    expect(f.latest().summary).toBe("Renamed the Visitors template to Grandparents");
    f.undoLatest();
    expect(getPlanTemplate(db(), id)).toEqual(before);
  });

  it("refuses a secret, a circle and a day too far away", () => {
    const { id, tasks } = starter("Visitors");
    const first = tasks[0] as PlanTemplateTask;
    const save = (patch: Partial<PlanTemplateTask>) => () =>
      updatePlanTemplate(db(), f.alex, id, { tasks: [{ ...first, ...patch }] });
    const before = f.history().length;
    expect(save({ steps: [`Card ${FAKE_CARD}`] })).toThrow(/Task 1: .*secret/);
    expect(save({ title: `Pay with ${FAKE_CARD}` })).toThrow(/secret/);
    expect(save({ waitsFor: [0] })).toThrow("around a circle");
    expect(save({ waitsFor: [4] })).toThrow("isn't in the template");
    expect(save({ dueOffset: -400 })).toThrow("at most 366 days");
    expect(getPlanTemplate(db(), id).tasks).toEqual(tasks);
    expect(f.history()).toHaveLength(before);
  });

  it("lets go of a deleted tag, and finds it again after undo", () => {
    const { plan, outside } = lakeWeek();
    const { id } = saveAsTemplate(db(), f.alex, tz, plan.id, { title: "Lake" });
    const tags = () => getPlanTemplate(db(), id).tasks.flatMap((t) => t.tagIds);
    repo.archiveTag(db(), f.alex, outside.id);
    expect(tags()).toEqual([]);
    f.undoLatest();
    expect(tags()).toEqual([outside.id]);
  });

  it("goes away and comes back, and its plans stay", () => {
    const { plan } = planFrom(starter("Trip"), "2027-08-06");
    archivePlanTemplate(db(), f.alex, starter("Trip").id);
    expect(listPlanTemplates(db())).toHaveLength(5);
    expect(getPlan(db(), plan.id).tasks).toBe(13);
    // Its name is free while it is gone, and undo says so once someone took it.
    updatePlanTemplate(db(), f.alex, starter("Visitors").id, { title: "Trip" });
    const removed = f.history().find((h) => h.summary === "Removed the Trip template");
    expect(() => undo(db(), f.alex, tz, removed?.id as number)).toThrow("already a template");
    f.undoLatest();
    undo(db(), f.alex, tz, removed?.id as number);
    expect(listPlanTemplates(db())).toHaveLength(6);
  });
});

describe("what Cody sees", () => {
  const calendar = {} as Calendar;
  type Library = ReturnType<typeof planLibrary>;

  async function look(kinds?: string[]): Promise<Library> {
    const tool = planTools({ db: db(), timezone: tz, calendar }).find(
      (x) => x.name === "list_plan_templates",
    );
    // biome-ignore lint/suspicious/noExplicitAny: the tool's own schema checks this
    const result = await tool?.handler({ kinds } as any, undefined);
    return JSON.parse((result?.content[0] as { text: string } | undefined)?.text ?? "") as Library;
  }

  it("is every template by name, with the tasks of the kind it asks for", async () => {
    const { templates } = await look(["visitors"]);
    expect(templates.map((t) => [t.title, t.tasks?.length])).toEqual([
      ["Birthday", undefined],
      ["End of school", undefined],
      ["Holiday", undefined],
      ["Start of school", undefined],
      ["Trip", undefined],
      ["Visitors", 9],
    ]);
    expect(templates.at(-1)?.tasks?.[2]).toEqual({
      n: 3,
      title: "Plan the meals",
      days_before: 6,
      show_days: 7,
      minutes: 20,
      waits_for: [1],
    });
    expect(templates.at(-1)?.tasks?.at(-1)).toMatchObject({ days_after: 1 });
    expect((await look()).templates.every((t) => t.tasks === undefined)).toBe(true);
  });

  it("is the past plans too, and what nobody did in them, but not one still to come", async () => {
    const { plan } = lakeWeek();
    expect((await look(["trip"])).pastPlans).toEqual([]);
    f.done(idOf("Book the cabin"));
    vi.setSystemTime(on("2027-06-20"));
    const past = (await look(["trip"])).pastPlans;
    expect(past).toHaveLength(1);
    expect(past[0]).toMatchObject({ id: plan.id, title: "Lake week", eventOn: "2027-06-12" });
    const { tasks, neverDone } = past[0] as { tasks: unknown[]; neverDone: string[] } & object;
    expect(tasks).toHaveLength(4);
    expect(neverDone.sort()).toEqual(["Pack the boat", "Renew the pass", "Unpack"]);
    // Another kind comes by name alone.
    const other = (await look(["birthday"])).pastPlans[0];
    expect(Object.keys(other ?? {})).toEqual(["id", "title", "kind", "eventOn", "endsOn"]);
  });
});

describe("the endpoints", () => {
  const req = (method: string, path: string, body?: unknown) =>
    f.t.request(f.t.alex, `/api${path}`, method, body);

  it("list, change and remove templates", async () => {
    const list = await f.t.json<PlanTemplate[]>(req("GET", "/plan-templates"));
    const { id, ...rest } = list.find((t) => t.title === "Trip") as PlanTemplate;
    const changed = await req("PUT", `/plan-templates/${id}`, { ...rest, title: "Road trip" });
    expect(await changed.json()).toEqual({ ...rest, id, title: "Road trip" });
    const taken = await req("PUT", `/plan-templates/${id}`, { ...rest, title: "Birthday" });
    expect(taken.status).toBe(409);
    expect((await req("DELETE", `/plan-templates/${id}`)).status).toBe(204);
    expect((await req("DELETE", `/plan-templates/${id}`)).status).toBe(404);
    const history = await f.t.json<Array<{ summary: string }>>(req("GET", "/history?what=plans"));
    expect(history[0]?.summary).toBe("Removed the Road trip template");
  });

  it("make a plan from one, say what changed, and save it back", async () => {
    const trip = starter("Trip");
    const review = { ...startReview(draftFromTemplate(trip), false), eventOn: "2027-08-06" };
    const made = await req("POST", "/plans", planBody(review, "2027-04-01"));
    const plan = (await made.json()) as Plan;
    expect(plan.template).toEqual({ id: trip.id, title: "Trip" });
    repo.archiveChore(db(), f.alex, tz, idOf("Clear out the fridge"));
    const path = `/plans/${plan.id}`;
    const title = "Clear out the fridge";
    expect(await f.t.json(req("GET", `${path}/template-changes`))).toEqual({
      template: { id: trip.id, title: "Trip" },
      changes: [{ key: "clear out the fridge#1", action: "remove", title, details: [] }],
    });
    const saved = await f.t.json<PlanTemplate>(req("PUT", `${path}/template`, {}));
    expect(saved.tasks).toHaveLength(12);
    const copy = await req("POST", `${path}/template`, { title: "Long trip" });
    expect(copy.status).toBe(201);
    // It still came from Trip.
    expect(getPlan(db(), plan.id).template?.title).toBe("Trip");
  });
});

describe("the migration", () => {
  const index = MIGRATIONS.findIndex(
    (m) => typeof m === "string" && m.includes("CREATE TABLE plan_templates"),
  );

  it("leaves every plan and task as it was, and adds the six templates once", () => {
    const old = new DatabaseSync(":memory:");
    old.exec("PRAGMA foreign_keys = ON");
    migrate(old, index);
    old.exec(`
      INSERT INTO users (id, name, created_at) VALUES (1, 'Alex', 'x');
      INSERT INTO plans (id, title, kind, event_on, ends_on, archived, created_at)
        VALUES (1, 'Lake week', 'trip', '2027-03-12', '2027-03-19', 0, 'x'),
               (2, 'Removed', 'other', '2027-06-12', '2027-06-12', 1, 'x');
      INSERT INTO chores (id, title, cadence, created_at, due_on, starts_on, plan_id, due_offset,
                          show_days)
        VALUES (1, 'Book the cabin', 'once', '2027-01-02T20:00:00.000Z', '2027-02-05',
                '2027-01-29', 1, -35, 7),
               (2, 'Pack the boat', 'once', '2027-01-02T20:00:00.000Z', '2027-03-10',
                '2027-03-03', 1, -2, 7);
      INSERT INTO chore_waits (chore_id, waits_for_id, created_at) VALUES (2, 1, '2027-03-02T20:00:00.000Z');
    `);
    const all = () =>
      ["users", "chores", "chore_waits", "history", "tags"].map((x) =>
        old.prepare(`SELECT * FROM ${x}`).all(),
      );
    const before = all();
    migrate(old, index + 1);
    expect(all()).toEqual(before);
    expect(old.prepare("SELECT id, title, template_id FROM plans").all()).toEqual([
      { id: 1, title: "Lake week", template_id: null },
      { id: 2, title: "Removed", template_id: null },
    ]);
    expect(old.prepare("PRAGMA foreign_key_check").all()).toEqual([]);

    migrate(old);
    expect(listPlanTemplates(old)).toHaveLength(6);
    expect(listPlans(old)).toMatchObject([{ id: 1, tasks: 2, template: null }]);
    const actor: repo.Actor = { userId: 1, via: "app" };
    const template = saveAsTemplate(old, actor, tz, 1, { title: "Lake" });
    expect(shape(template)).toEqual([
      ["Book the cabin", -35, false, []],
      ["Pack the boat", -2, false, ["Book the cabin"]],
    ]);
    // A removed starter stays removed the next time the app starts.
    archivePlanTemplate(old, actor, 1);
    migrate(old);
    expect(listPlanTemplates(old)).toHaveLength(6);
    old.close();
  });
});
