// One chore or task waits for another (issue 200): the links, where a waiting
// chore shows, and the migration. What a late task moves is in lateMoves.test.ts.
// Invented people, chores and plans only.

import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { codyTools } from "../server/agent/tools.ts";
import { briefPrompt } from "../server/briefFacts.ts";
import type { Calendar } from "../server/calendar.ts";
import { MIGRATIONS, migrate } from "../server/db.ts";
import { nudgeJobs } from "../server/evening.ts";
import { remindLater, sendDueLater } from "../server/later.ts";
import { archivePlan, createPlan, planCards } from "../server/plans.ts";
import * as repo from "../server/repo.ts";
import { tick } from "../server/scheduler.ts";
import { undo } from "../server/undo.ts";
import { upForGrabs } from "../shared/tasks.ts";
import type { Chore, Summary } from "../shared/types.ts";
import { waitEndLabel, waitingLabel } from "../shared/waits.ts";
import { stateClass } from "../src/lib/late.ts";
import { pointsChip } from "../src/lib/points.ts";
import { dueFor, onList } from "./helpers.ts";
import { minimumId } from "./tagFixture.ts";
import { on, titles, tz, waitsFixture } from "./waitsFixture.ts";

let f: ReturnType<typeof waitsFixture>;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: on("2027-05-03") });
  f = waitsFixture();
});
afterEach(() => {
  vi.useRealTimers();
});

const subscribe = (...users: Array<{ id: number }>) => {
  for (const { id } of users) {
    f.t.db.exec(
      `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, created_at)
       VALUES (${id}, 'https://push.example/${id}', 'k', 'a', 'x')`,
    );
  }
};

describe("waiting", () => {
  it("links several chores each way, and shows both sides", () => {
    const { add, wait, get, done, t } = f;
    const dates = add("Pick the dates", { dueOn: "2027-05-05", assigneeId: t.sam.id });
    const money = add("Move the money", { dueOn: "2027-05-04" });
    const train = add("Book the train", { dueOn: "2027-05-08" });
    const sitter = add("Book the pet sitter");
    wait(train, dates, money);
    wait(sitter, dates);

    // The soonest due comes first.
    expect(get(train).waitsFor).toMatchObject([
      { id: money, title: "Move the money", done: false, holding: true, dueOn: "2027-05-04" },
      { id: dates, effectiveAssigneeId: t.sam.id, done: false, dueOn: "2027-05-05" },
    ]);
    expect(titles(get(dates).holdsUp)).toEqual(["Book the pet sitter", "Book the train"]);
    expect(get(train)).toMatchObject({ waiting: true, due: false, holdsUp: [] });
    expect(get(dates)).toMatchObject({ waiting: false, due: true, waitsFor: [] });
    expect(waitingLabel(get(train))).toBe("Waiting for Move the money and 1 more");
    // The list and a single chore agree.
    expect(f.chores().find((c) => c.id === train)).toEqual(get(train));

    done(money);
    expect(waitingLabel(get(train))).toBe("Waiting for Pick the dates");
    expect(titles(get(train).waitsFor)).toEqual(["Pick the dates", "Move the money"]);
    done(dates);
    expect(get(train)).toMatchObject({ waiting: false, due: true });
    expect(get(train).waitsFor.map((w) => [w.done, w.holding])).toEqual([
      [true, false],
      [true, false],
    ]);
    expect(waitingLabel(get(train))).toBeNull();
  });

  it("becomes ready on its own dates", () => {
    const { add, wait, get, done } = f;
    const first = add("Pick the dates");
    const then = add("Pack", { startsOn: "2027-05-20", dueOn: "2027-05-25" });
    wait(then, first);
    // It doesn't show yet, and it still says what it waits for.
    expect(get(then)).toMatchObject({ waiting: true, closed: { opensOn: "2027-05-20" } });
    done(first);
    expect(get(then)).toMatchObject({ waiting: false, due: false });
    vi.setSystemTime(on("2027-05-20"));
    expect(get(then).due).toBe(true);
  });

  it("waits each week for a repeating chore", () => {
    const { add, wait, get, done } = f;
    const wash = add("Run the washer", { cadence: "weekly" });
    const fold = add("Fold the laundry", { cadence: "weekly" });
    done(wash);
    vi.setSystemTime(on("2027-05-04"));
    // Washed before the link was made, so it doesn't count.
    wait(fold, wash);
    expect(get(fold)).toMatchObject({ waiting: true, due: false });

    vi.setSystemTime(on("2027-05-10"));
    done(wash);
    expect(get(fold)).toMatchObject({ waiting: false, due: true });
    vi.setSystemTime(on("2027-05-11"));
    done(fold);
    // Done for now, so it isn't waiting, though the next wash is still to come.
    expect(get(fold)).toMatchObject({ waiting: false, due: false });
    expect(get(fold).waitsFor[0]).toMatchObject({ done: false });

    vi.setSystemTime(on("2027-05-18"));
    expect(get(fold)).toMatchObject({ waiting: true, due: false, freshness: null });
    done(wash);
    expect(get(fold)).toMatchObject({ waiting: false, due: true });
  });

  it("counts the last time for a chore that was done before the link", () => {
    const { add, wait, get, done } = f;
    const wash = add("Run the washer", { cadence: "daily" });
    const fold = add("Fold the laundry", { cadence: "daily" });
    done(fold);
    vi.setSystemTime(on("2027-05-04"));
    done(wash);
    vi.setSystemTime(on("2027-05-05"));
    wait(fold, wash);
    expect(get(fold)).toMatchObject({ waiting: false, due: true });
  });

  it("needs a task only once, for good", () => {
    const { add, wait, get, done } = f;
    const line = add("Put up the clothes line");
    const hang = add("Hang the laundry", { cadence: "daily" });
    wait(hang, line);
    expect(get(hang).waiting).toBe(true);
    done(line);
    done(hang);
    vi.setSystemTime(on("2027-05-06"));
    expect(get(hang)).toMatchObject({ waiting: false, due: true });
  });

  it("is never held up by a chore that is removed, ended or out of season", () => {
    const { add, wait, get, undoLatest, t, alex } = f;
    const then = add("Put the mower away");
    const gone = add("Borrow a ramp");
    const ended = add("Feed the neighbour's cat", { cadence: "daily", endsOn: "2027-05-02" });
    const winter = add("Clear the snow", {
      cadence: "weekly",
      seasonFrom: "11-01",
      seasonTo: "03-01",
    });
    const later = add("Rake the lawn", { startsOn: "2027-05-20" });
    wait(then, gone, ended, winter);
    expect(waitingLabel(get(then))).toBe("Waiting for Borrow a ramp");
    repo.archiveChore(t.db, alex, tz, gone);
    expect(get(then)).toMatchObject({ waiting: false, due: true });
    const lines = get(then).waitsFor.map((w) => [w.title, waitEndLabel(w, "2027-05-03")]);
    expect(Object.fromEntries(lines)).toEqual({
      "Clear the snow": "Starts November 1",
      "Feed the neighbour's cat": "Ended",
    });
    // Bringing it back brings the wait back.
    undoLatest();
    expect(get(then).waiting).toBe(true);
    repo.archiveChore(t.db, alex, tz, gone);

    // A task that only doesn't show yet still has to be done.
    wait(then, later);
    expect(waitingLabel(get(then))).toBe("Waiting for Rake the lawn");
  });

  it("refuses a circle and names the chores in it", async () => {
    const { add, wait, get, t } = f;
    const [a, b, c] = [add("Wash"), add("Dry"), add("Fold")] as const;
    wait(b, a);
    wait(c, b);
    const post = (id: number, waitsForId: number) =>
      t.request(t.alex, `/api/chores/${id}/waits`, "POST", { waitsForId });
    const problem = async (id: number, waitsForId: number) => {
      const res = await post(id, waitsForId);
      expect(res.status).toBe(409);
      return (await t.json<{ error: string }>(res)).error;
    };
    expect(await problem(a, c)).toBe(
      'That would make a circle: "Wash" waits for "Fold", "Fold" waits for "Dry", and "Dry" waits for "Wash".',
    );
    expect(await problem(a, b)).toBe(
      'That would make a circle: "Wash" waits for "Dry", and "Dry" waits for "Wash".',
    );
    expect(await problem(a, a)).toBe('"Wash" can\'t wait for itself.');
    expect((await post(a, 999)).status).toBe(404);
    expect(get(a).waitsFor).toEqual([]);

    // Two ways to the same chore are fine.
    expect((await post(c, a)).status).toBe(201);
  });

  it("won't bring back a chore into a circle made while it was gone", () => {
    const { add, wait, get, latest, t, alex } = f;
    const [a, b, c] = [add("Wash"), add("Dry"), add("Fold")] as const;
    wait(b, a);
    wait(c, b);
    repo.archiveChore(t.db, alex, tz, b);
    const removed = latest().id;
    wait(a, c);
    expect(() => undo(t.db, alex, tz, removed)).toThrow("would make a circle");
    expect(() => get(b)).toThrow(repo.NotFoundError);
    repo.removeWait(t.db, alex, tz, a, c);
    undo(t.db, alex, tz, removed);
    expect(waitingLabel(get(c))).toBe("Waiting for Dry");
  });

  it("records each link, with undo", async () => {
    const { add, wait, get, done, history, latest, undoLatest, t } = f;
    const wash = add("Run the washer", { cadence: "daily" });
    const fold = add("Fold the laundry", { cadence: "daily" });
    await t.request(t.sam, `/api/chores/${fold}/waits`, "POST", { waitsForId: wash });
    expect(latest()).toMatchObject({
      actorId: t.sam.id,
      summary: '"Fold the laundry" now waits for "Run the washer"',
      undoable: true,
    });
    // A second time changes nothing.
    const count = history().length;
    wait(fold, wash);
    expect(history()).toHaveLength(count);
    undoLatest();
    expect(get(fold).waitsFor).toEqual([]);
    // And the undo can be undone.
    expect(latest().undoable).toBe(true);
    undoLatest();
    expect(get(fold).waiting).toBe(true);

    vi.setSystemTime(on("2027-05-04"));
    done(wash);
    const res = await t.request(t.alex, `/api/chores/${fold}/waits/${wash}`, "DELETE");
    expect(res.status).toBe(200);
    expect(latest()).toMatchObject({
      summary: '"Fold the laundry" no longer waits for "Run the washer"',
      undoable: true,
    });
    vi.setSystemTime(on("2027-05-05"));
    undoLatest();
    // The link is as old as it was, so the wash since then still counts.
    expect(get(fold)).toMatchObject({ waiting: false, due: true });
    expect(titles(get(fold).waitsFor)).toEqual(["Run the washer"]);
  });

  it("can be made in the same change as the plan it is in", () => {
    const { wait, get, latest, undoLatest, t, alex } = f;
    const { plan, tasks } = repo.inBatch(t.db, () => {
      const made = createPlan(t.db, alex, tz, {
        title: "Beach trip",
        kind: "trip",
        eventOn: "2027-06-12",
        tasks: [{ title: "Pick the dates", dueOffset: -30 }, { title: "Pack" }],
      });
      wait(made.tasks[1]?.id ?? 0, made.tasks[0]?.id ?? 0);
      return made;
    });
    const [first, pack] = tasks as [Chore, Chore];
    expect(latest()).toMatchObject({
      summary: "Made the plan Beach trip with 2 tasks",
      undoable: true,
    });
    expect(get(pack.id).waiting).toBe(true);

    archivePlan(t.db, alex, tz, plan.id);
    undoLatest();
    expect(titles(get(pack.id).waitsFor)).toEqual(["Pick the dates"]);
    expect(titles(get(first.id).holdsUp)).toEqual(["Pack"]);
  });
});

describe("days spent waiting", () => {
  /** Sam's weekly "Fold" was last done on May 3, so it falls due on May 10. */
  function weekly(first: Partial<repo.ChoreInput> = {}, fields: Partial<repo.ChoreInput> = {}) {
    const wash = f.add("Wash", { cadence: "weekly", ...first });
    const fold = f.add("Fold", { cadence: "weekly", assigneeId: f.t.sam.id, ...fields });
    f.done(fold, f.sam);
    return { wash, fold };
  }
  const at = (day: string) => vi.setSystemTime(on(day));
  /** The days late that Alex would earn for, and the day it fell due. */
  const late = (id: number) => {
    const { lines, dueOn } = f.get(id).points;
    return [dueOn, lines.find((l) => l.kind === "rescue")?.amount ?? 0];
  };

  it("never count as late once it is free again", () => {
    const { wash, fold } = weekly();
    f.wait(fold, wash);
    at("2027-05-15");
    expect(f.get(fold)).toMatchObject({ waiting: true });
    expect(late(fold)).toEqual(["2027-05-15", 0]);
    expect(f.get(fold).points.tomorrow).toBe(f.get(fold).points.now);
    f.done(wash);
    expect(f.get(fold)).toMatchObject({ waiting: false, due: true, freshness: "due" });
    expect(late(fold)).toEqual(["2027-05-15", 0]);
    expect(stateClass(f.get(fold), "2027-05-15")).toBe("due");
    // It is late only from the next day, and everything that asks agrees.
    at("2027-05-17");
    f.done(wash);
    expect(late(fold)).toEqual(["2027-05-15", 2]);
    const day = repo.choresByDay(f.t.db, tz, "2027-05-17", 1, null).days[0];
    expect(day?.chores).toMatchObject([{ chore: { id: fold }, overdue: true }]);
    expect(f.done(fold).pointsLines).toContainEqual({
      kind: "rescue",
      label: "Waited 2 days",
      amount: 2,
    });
  });

  it("pay no rescue points to someone who does it while it waits", () => {
    const { wash, fold } = weekly();
    f.wait(fold, wash);
    at("2027-05-15");
    expect(f.done(fold).pointsLines.map((l) => l.kind)).not.toContain("rescue");
  });

  it("leave the days it was late before and after", () => {
    const { wash, fold } = weekly();
    at("2027-05-12");
    f.wait(fold, wash);
    at("2027-05-15");
    expect(late(fold)).toEqual(["2027-05-13", 2]);
    f.done(wash);
    at("2027-05-16");
    expect(late(fold)).toEqual(["2027-05-13", 3]);
  });

  it("count once when it waits for two things at a time", () => {
    const { wash, fold } = weekly();
    const iron = f.add("Fix the iron");
    f.wait(fold, wash, iron);
    at("2027-05-12");
    f.done(wash);
    at("2027-05-14");
    f.done(iron);
    at("2027-05-15");
    expect(late(fold)).toEqual(["2027-05-14", 1]);
  });

  it("end when the other chore is removed, or the wait is taken off", () => {
    const { t, alex } = f;
    const { wash, fold } = weekly();
    const hang = f.add("Hang", { cadence: "weekly", assigneeId: t.sam.id });
    f.done(hang, f.sam);
    f.wait(fold, wash);
    f.wait(hang, wash);
    at("2027-05-13");
    repo.removeWait(t.db, alex, tz, hang, wash);
    at("2027-05-14");
    repo.archiveChore(t.db, alex, tz, wash);
    at("2027-05-15");
    expect(late(hang)).toEqual(["2027-05-13", 2]);
    expect(late(fold)).toEqual(["2027-05-14", 1]);
    // The undo makes it wait again, as if nothing had happened.
    f.undoLatest();
    expect(f.get(fold).waiting).toBe(true);
    expect(late(fold)).toEqual(["2027-05-15", 0]);
  });

  it("end when the other chore stops running", () => {
    const { wash, fold } = weekly({ endsOn: "2027-05-12" });
    const mow = f.add("Mow", { cadence: "daily", seasonFrom: "04-01", seasonTo: "05-13" });
    const bags = f.add("Empty the bags", { cadence: "daily", assigneeId: f.t.sam.id });
    f.done(bags, f.sam);
    f.wait(fold, wash);
    f.wait(bags, mow);
    at("2027-05-15");
    expect(late(fold)).toEqual(["2027-05-13", 2]);
    expect(late(bags)).toEqual(["2027-05-14", 1]);
  });

  it("change nothing for a wait that never held it up", () => {
    const { wash, fold } = weekly();
    at("2027-05-12");
    f.done(wash);
    at("2027-05-13");
    f.wait(fold, wash);
    expect(f.get(fold).waiting).toBe(false);
    expect(late(fold)).toEqual(["2027-05-10", 3]);
    expect(f.get(fold).waited).toBeUndefined();
  });

  it("keep an area fresh while it can't be helped", () => {
    const { t, alex } = f;
    const laundry = repo.createArea(t.db, alex, { name: "Laundry", ownerId: t.sam.id });
    const { wash, fold } = weekly({}, { areaId: laundry.id });
    f.wait(fold, wash);
    at("2027-05-17");
    f.done(wash);
    const health = () => repo.listAreasWithHealth(t.db, tz)[0]?.health;
    // As fresh as any weekly chore on the day it falls due.
    expect(health()).toBe(0.5);
  });

  it("start the clock again for a task with no due day, and never move one that has it", () => {
    const first = f.add("Pick the dates");
    const open = f.add("Buy a map", { assigneeId: f.t.sam.id });
    const dated = f.add("Book the train", { dueOn: "2027-05-10", assigneeId: f.t.sam.id });
    f.wait(open, first);
    f.wait(dated, first);
    at("2027-05-12");
    f.done(first);
    expect(late(open)).toEqual(["2027-05-12", 0]);
    expect(late(dated)).toEqual(["2027-05-10", 2]);
  });
});

describe("where a waiting chore shows", () => {
  /** Alex's "Fold" waits for Sam's "Wash". Both would be ready. */
  function pair(fields: Partial<repo.ChoreInput> = {}) {
    const wash = f.add("Wash", { assigneeId: f.t.sam.id, cadence: "daily" });
    const fold = f.add("Fold", { cadence: "daily", ...fields });
    f.wait(fold, wash);
    return { wash, fold };
  }

  it("stays off Summary, and out of the minimum count", async () => {
    const { t, sam } = f;
    const { wash } = pair({ tagIds: [minimumId(t.db)] });
    const summary = () => t.json<Summary>(t.request(t.alex, "/api/summary"));
    expect(await summary()).toMatchObject({ minimum: { total: 0, done: 0 } });
    expect(dueFor(t.db, t.alex, tz)).toEqual([]);
    f.done(wash, sam);
    const after = await summary();
    expect(dueFor(t.db, t.alex, tz)).toEqual(["Fold"]);
    expect(after.minimum).toEqual({ total: 1, done: 0 });
  });

  it("stays off the nudge, the briefs, the Family page and Up for grabs", async () => {
    const { t } = f;
    pair();
    const first = f.add("Pick the dates", { assigneeId: t.sam.id });
    f.wait(f.add("Book the pet sitter", { assigneeId: null }), first);
    subscribe(t.alex, t.sam);
    const jobs = nudgeJobs(t.db, t.notifier, tz);
    await tick(jobs, { db: t.db, timezone: tz, now: new Date("2027-05-07T02:00:00Z") });
    await tick(jobs, { db: t.db, timezone: tz, now: new Date("2027-05-07T03:05:00Z") });
    // Only Sam hears anything, and nobody hears of the pet sitter yet.
    const bodies = t.notifier.sent.map((s) => s.message.body).join(" ");
    expect(t.notifier.sent).toHaveLength(1);
    expect(bodies).toMatch(/wash/i);
    expect(bodies).not.toMatch(/fold/i);
    expect(bodies).not.toContain("pet sitter");

    const brief = (kind: "morning" | "weekly", user = t.alex) =>
      briefPrompt(
        t.db,
        tz,
        kind,
        { user, people: [t.alex, t.sam], today: "2027-05-03", days: [] },
        new Date(),
      );
    expect(brief("morning")).not.toContain("Fold");
    expect(brief("weekly")).not.toContain("Fold");
    // Everyone hears about their own, so nobody can count anyone else's.
    expect(brief("weekly", t.sam)).toContain("Wash, for Sam");
    expect(brief("weekly")).not.toContain("Wash");

    expect(upForGrabs(f.chores())).toEqual([]);
    expect(dueFor(t.db, t.alex, tz)).toEqual([]);
    expect(dueFor(t.db, t.sam, tz)).toEqual(["Pick the dates", "Wash"]);
  });

  it("drops a reminder for a chore that waits by the time it is sent", async () => {
    const { t } = f;
    const { wash, fold } = pair();
    subscribe(t.alex);
    for (const id of [fold, wash]) {
      remindLater(t.db, t.notifier, t.alex.id, id, { title: "Tonight", body: "Do it" });
    }
    expect(await sendDueLater(t.db, t.notifier, on("2027-05-04"))).toBe(1);
  });

  it("stays on the Chores list, as neither due nor done", () => {
    const { fold } = pair();
    const show = (value: "all" | "tonight" | "done") =>
      onList(f.chores(), { show: value }, "2027-05-05");
    expect(show("all")).toContain("Fold");
    expect(show("tonight")).toEqual(["Wash"]);
    expect(show("done")).toEqual([]);
    expect(stateClass(f.get(fold), "2027-05-05")).toBe("later");
  });

  it("is never late, and doesn't count against its area", () => {
    const { t, alex } = f;
    const area = repo.createArea(t.db, alex, { name: "Laundry", ownerId: t.alex.id });
    const { fold } = pair({ cadence: "weekly", areaId: area.id });
    vi.setSystemTime(on("2027-05-06"));
    expect(repo.listAreasWithHealth(t.db, tz)[0]?.health).toBeNull();
    const month = repo.choresByDay(t.db, tz, "2027-05-06", 1, t.sam.id);
    expect(month.days[0]?.chores).toMatchObject([{ chore: { id: fold }, overdue: false }]);
    expect(month.dailyDue).toBe(1);
    const { points } = repo.getChore(t.db, fold, tz, t.sam.id);
    expect(pointsChip(points, false, "2027-05-06").muted).toBe(true);
  });

  it("stays off a plan's card", () => {
    const { t, alex } = f;
    const { tasks } = createPlan(t.db, alex, tz, {
      title: "Beach trip",
      kind: "trip",
      eventOn: "2027-05-08",
      tasks: [
        { title: "Pick the dates", dueOffset: -4 },
        { title: "Pack", dueOffset: -3 },
      ],
    });
    const [first, pack] = tasks as [Chore, Chore];
    f.wait(pack.id, first.id);
    const ready = () => titles(planCards(t.db, t.alex, tz)[0]?.ready ?? []);
    expect(ready()).toEqual(["Pick the dates"]);
    f.done(first.id);
    expect(ready()).toEqual(["Pack"]);
  });

  it("tells the chat what it waits for", async () => {
    const { t } = f;
    const { wash } = pair();
    const tool = codyTools({
      db: t.db,
      timezone: tz,
      notifier: t.notifier,
      calendar: {} as Calendar,
      user: t.alex,
    }).find((x) => x.name === "list_chores");
    const result = (await tool?.handler({} as never, {})) as { content: Array<{ text: string }> };
    expect(JSON.parse(result.content[0]?.text ?? "[]")).toMatchObject([
      {
        title: "Fold",
        due: false,
        waiting: true,
        waitsFor: [{ id: wash, title: "Wash", done: false }],
      },
      { title: "Wash", due: true, waiting: false, waitsFor: [] },
    ]);
  });
});

describe("the migration", () => {
  const index = MIGRATIONS.findIndex(
    (m) => typeof m === "string" && m.includes("CREATE TABLE chore_waits"),
  );

  it("leaves what was there as it was, and works on it", () => {
    const db = new DatabaseSync(":memory:");
    db.exec("PRAGMA foreign_keys = ON");
    migrate(db, index);
    // An entry from before waits, when a plan's task kept no last day either.
    const entry = (due: string, start: string, offset: number) =>
      JSON.stringify({
        title: "Book the train",
        areaId: null,
        assigneeId: null,
        cadence: "once",
        startsOn: start,
        endsOn: null,
        seasonFrom: null,
        seasonTo: null,
        dueOn: due,
        plan: {
          id: 1,
          title: "Beach trip",
          eventOn: "2027-06-12",
          dueOffset: offset,
          showDays: 7,
        },
        tags: [],
        firstStep: null,
        typedEstimateMinutes: null,
      });
    db.exec(`
      INSERT INTO users (id, name, created_at) VALUES (1, 'Alex', 'x'), (2, 'Sam', 'x');
      INSERT INTO plans (id, title, kind, event_on, ends_on, created_at)
        VALUES (1, 'Beach trip', 'trip', '2027-06-12', '2027-06-19', 'x');
      INSERT INTO chores (id, title, assignee_id, cadence, created_at, due_on, starts_on,
                          plan_id, due_offset, show_days, archived)
        VALUES (1, 'Pick the dates', 1, 'once', '2027-04-02T20:00:00.000Z', '2027-05-01',
                '2027-04-24', 1, -42, 7, 0),
               (2, 'Book the train', NULL, 'once', '2027-04-02T20:00:00.000Z', '2027-05-08',
                '2027-05-01', 1, -35, 7, 0),
               (3, 'Feed the fish', 2, 'daily', '2027-04-02T20:00:00.000Z', NULL, NULL, NULL,
                NULL, NULL, 0),
               (4, 'Removed one', 1, 'once', '2027-04-02T20:00:00.000Z', NULL, NULL, NULL, NULL,
                NULL, 1);
      INSERT INTO completions (id, chore_id, user_id, done_at)
        VALUES (1, 3, 2, '2027-05-01T20:00:00.000Z');
    `);
    db.prepare(
      `INSERT INTO history (id, at, actor_id, via, entity, entity_id, action, summary, before, after)
       VALUES (1, 'x', 1, 'app', 'chore', 2, 'update', 'Moved it', ?, ?)`,
    ).run(entry("2027-05-06", "2027-04-29", -37), entry("2027-05-08", "2027-05-01", -35));
    const tables = ["users", "plans", "chores", "completions", "history", "points", "tags"];
    const all = () => tables.map((x) => db.prepare(`SELECT * FROM ${x} ORDER BY id`).all());
    const before = all();

    migrate(db, index + 1);

    expect(all()).toEqual(before);
    expect(db.prepare("SELECT * FROM chore_waits").all()).toEqual([]);
    migrate(db);
    expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);

    const actor: repo.Actor = { userId: 1, via: "app" };
    undo(db, actor, tz, 1);
    expect(repo.getChore(db, 2, tz, 1).dueOn).toBe("2027-05-06");
    repo.addWait(db, actor, tz, 2, 1);
    expect(repo.getChore(db, 2, tz, 1)).toMatchObject({ waiting: true, due: false });
    expect(() => repo.addWait(db, actor, tz, 2, 4)).toThrow(repo.NotFoundError);
    db.close();
  });

  it("refuses a chore that waits for itself, or the same wait twice", () => {
    const [a, b] = [f.add("Wash"), f.add("Fold")];
    const put = (x: number, y: number) =>
      f.t.db
        .prepare("INSERT INTO chore_waits (chore_id, waits_for_id, created_at) VALUES (?, ?, 'x')")
        .run(x, y);
    expect(() => put(a, a)).toThrow("CHECK");
    put(b, a);
    expect(() => put(b, a)).toThrow("UNIQUE");
  });
});
