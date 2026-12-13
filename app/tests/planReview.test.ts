// The sheet for looking over a drafted plan (issue 202). Invented tasks only.

import { describe, expect, it } from "vitest";
import type { PlanDraft, PlanDraftTask } from "../shared/types.ts";
import {
  blankTask,
  type PlanReview,
  personFor,
  planBody,
  type ReviewTask,
  reviewProblem,
  startReview,
  waitChoices,
  waitsOf,
  whenLabel,
} from "../src/lib/planReview.ts";

const TODAY = "2027-05-03";

const task = (title: string, dueOffset: number, more: Partial<PlanDraftTask> = {}) => ({
  title,
  dueOffset,
  showDays: 7,
  estimateMinutes: null,
  steps: [],
  tagIds: [],
  waitsFor: [],
  suggestedId: null,
  ...more,
});

const DRAFT: PlanDraft = {
  title: "Beach trip",
  kind: "trip",
  eventOn: "2027-06-12",
  endsOn: "2027-06-19",
  note: null,
  templateId: null,
  tasks: [
    task("Book the travel", -35, { suggestedId: 1, estimateMinutes: 45 }),
    task("Wash the clothes", -4, { suggestedId: 2 }),
    task("Pack the clothes", -2, { waitsFor: [1], steps: ["Alex", "Sam"], suggestedId: 1 }),
    task("Check in online", -1, { waitsFor: [0] }),
    task("Unpack", 8),
  ],
};

const review = (change: Partial<PlanDraft> = {}) => startReview({ ...DRAFT, ...change }, true);
const at = (r: PlanReview, i: number) => r.tasks[i] as ReviewTask;
const withTask = (r: PlanReview, i: number, patch: Partial<ReviewTask>): PlanReview => ({
  ...r,
  tasks: r.tasks.map((t, n) => (n === i ? { ...t, ...patch } : t)),
});
const labels = (r: PlanReview, today = TODAY) => r.tasks.map((t) => whenLabel(r, t, today));
const offsets = (r: PlanReview, today = TODAY) => planBody(r, today).tasks.map((t) => t.dueOffset);

describe("looking over a draft", () => {
  it("saves it as it came, with nobody on any task", () => {
    expect(planBody(review(), TODAY)).toEqual({
      title: "Beach trip",
      kind: "trip",
      eventOn: "2027-06-12",
      endsOn: "2027-06-19",
      fromCody: true,
      templateId: null,
      tasks: DRAFT.tasks.map(({ suggestedId: _suggested, estimateMinutes, ...rest }) => ({
        ...rest,
        dueOn: null,
        typedEstimateMinutes: estimateMinutes,
        assigneeId: null,
      })),
    });
  });

  it("puts Cody's people in only while the switch is on, and keeps a person's own pick", () => {
    const picked = withTask(review(), 1, { pickedId: null });
    const people = (r: PlanReview) => r.tasks.map((t) => personFor(r, t));
    expect(people(picked)).toEqual([null, null, null, null, null]);
    expect(people({ ...picked, suggest: true })).toEqual([1, null, 1, null, null]);
    const mine = withTask(picked, 4, { pickedId: 2 });
    expect(people(mine)).toEqual([null, null, null, null, 2]);
  });

  it("leaves out an unticked task and every wait for it", () => {
    const r = withTask(review(), 0, { keep: false });
    const { tasks } = planBody(r, TODAY);
    expect(tasks.map((t) => [t.title, t.waitsFor])).toEqual([
      ["Wash the clothes", []],
      ["Pack the clothes", [0]],
      ["Check in online", []],
      ["Unpack", []],
    ]);
    expect(waitsOf(r, at(r, 3))).toEqual([]);
    // Ticking it again brings the wait back.
    expect(planBody(withTask(r, 0, { keep: true }), TODAY).tasks[3]?.waitsFor).toEqual([0]);
  });

  it("offers only waits that make no circle, even through an unticked task", () => {
    const r = review();
    const names = (from: PlanReview, i: number) =>
      waitChoices(from, at(from, i)).map((t) => t.title);
    expect(names(r, 1)).toEqual(["Book the travel", "Check in online", "Unpack"]);
    const chained = withTask(r, 1, { waitsFor: [at(r, 3).key], keep: false });
    expect(names(chained, 0)).toEqual(["Unpack"]);
  });
});

describe("the days", () => {
  it("read as a date and a count, with what comes after counted from the end", () => {
    expect(labels(review())).toEqual([
      "May 8, 5 weeks before",
      "Jun 8, 4 days before",
      "Jun 10, 2 days before",
      "Jun 11, 1 day before",
      "Jun 20, 1 day after it ends",
    ]);
  });

  it("show only the count while the event has no day, then follow the day someone picks", () => {
    const r = review({
      eventOn: null,
      endsOn: null,
      tasks: [task("Book", -35), task("Unpack", 1)],
    });
    expect(labels(r)).toEqual(["5 weeks before", "1 day after"]);
    expect(reviewProblem(r, TODAY)).toEqual({
      key: null,
      message: "Pick the day, or the first day.",
    });
    const dated = { ...r, eventOn: "2027-07-10", endsOn: "2027-07-12" };
    expect(reviewProblem(dated, TODAY)).toBeNull();
    expect(offsets(dated)).toEqual([-35, 3]);
  });

  it("move the tasks after the event with its last day, and leave the rest", () => {
    expect(offsets({ ...review(), endsOn: "2027-06-15" })).toEqual([-35, -4, -2, -1, 4]);
    expect(offsets({ ...review(), endsOn: "" })).toEqual([-35, -4, -2, -1, 1]);
    // Once someone picks the day, it stays.
    const days = { unit: "days-after", count: "9", date: "", showDays: "7" } as const;
    const picked = withTask(review(), 4, { days, afterEnd: null });
    expect(offsets({ ...picked, endsOn: "2027-06-15" }).at(-1)).toBe(9);
  });

  it("make a task due today when its day has passed", () => {
    const r = review();
    expect(whenLabel(r, at(r, 0), "2027-06-09")).toBe("Today, because May 8 has passed");
    expect(offsets(r, "2027-06-09")).toEqual([-3, -3, -2, -1, 8]);
  });

  it("can be an exact date", () => {
    const days = { unit: "date", count: "", date: "2027-05-20", showDays: "3" } as const;
    const r = withTask(review(), 0, { days });
    expect(planBody(r, TODAY).tasks[0]).toMatchObject({
      dueOffset: null,
      dueOn: "2027-05-20",
      showDays: 3,
    });
    expect(whenLabel(r, at(r, 0), TODAY)).toBe("May 20");
  });
});

describe("what stops a save", () => {
  it("names the task to fix, and ignores one that is unticked", () => {
    const blank = { ...review(), tasks: [...review().tasks, blankTask()] };
    const { key } = at(blank, 5);
    expect(reviewProblem(blank, TODAY)).toEqual({
      key,
      message: "Give this task a name, or untick it.",
    });
    expect(reviewProblem(withTask(blank, 5, { keep: false }), TODAY)).toBeNull();
  });

  it.each<[string, Partial<ReviewTask>]>([
    ["no count", { days: { unit: "days-before", count: "", date: "", showDays: "7" } }],
    ["half a day", { days: { unit: "days-before", count: "1.5", date: "", showDays: "7" } }],
    ["no date", { days: { unit: "date", count: "1", date: "", showDays: "7" } }],
    ["no days early", { days: { unit: "day", count: "1", date: "", showDays: "" } }],
    ["minutes that aren't", { minutes: "0" }],
    ["a card number in the steps", { steps: "Use 4111 1111 1111 1111" }],
  ])("finds %s", (_what, patch) => {
    const r = withTask(review(), 1, patch);
    expect(reviewProblem(r, TODAY)?.key).toBe(at(r, 1).key);
  });

  it("finds a day that has passed, and a last day before the first", () => {
    expect(reviewProblem(review(), "2027-07-01")?.message).toBe("That day has passed.");
    expect(reviewProblem({ ...review(), endsOn: "2027-06-01" }, TODAY)?.key).toBeNull();
    expect(reviewProblem({ ...review(), title: " " }, TODAY)?.key).toBeNull();
  });
});
