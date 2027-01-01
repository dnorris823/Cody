// What Cody costs: the totals, the runs and the pace. Invented runs only.

import { beforeEach, describe, expect, it } from "vitest";
import { recordRun } from "../server/chat.ts";
import { costMonths, costReport, costRuns, type RunsQuery } from "../server/costs.ts";
import {
  type CostReport,
  type CostRuns,
  daysOf,
  endOf,
  formatUsd,
  kindName,
  LAST_6_MONTHS,
  LAST_30_DAYS,
  lastOf,
  markReached,
  outcomeName,
  paceOf,
  RUN_KINDS,
  readRange,
  stepMonth,
} from "../shared/costs.ts";
import { makeApp } from "./helpers.ts";

const tz = "America/Los_Angeles";
let t: ReturnType<typeof makeApp>;
beforeEach(() => {
  t = makeApp();
});

interface Invented {
  kind?: string;
  model?: string;
  outcome?: string;
  error?: string | null;
  input?: number;
  output?: number;
  ms?: number;
  turns?: number;
}
function run(startedAt: string, costUsd: number, more: Invented = {}) {
  recordRun(t.db, {
    userId: t.alex.id,
    kind: more.kind ?? "chat",
    model: more.model ?? "claude-sonnet-5-5",
    effort: "high",
    startedAt,
    durationMs: more.ms ?? 1000,
    turns: more.turns ?? 1,
    inputTokens: more.input ?? 100,
    outputTokens: more.output ?? 10,
    costUsd,
    outcome: more.outcome ?? "success",
    error: more.error ?? null,
  });
}
const report = (from: string, to: string, now: string) =>
  costReport(t.db, tz, { from, to }, new Date(now));

describe("the report", () => {
  it("has a zero for every day when Cody never ran", () => {
    const r = report("2026-12-01", "2026-12-31", "2026-12-25T20:00:00Z");
    expect(r).toMatchObject({ costUsd: 0, runs: 0, failedUsd: 0, failedRuns: 0, firstDay: null });
    expect(r.byKind).toEqual([]);
    expect(r.days).toHaveLength(25);
    expect(r.days.every((d) => d.costUsd === 0 && d.runs === 0)).toBe(true);
  });

  it("stops at today, because a day still to come has no number", () => {
    run("2026-12-24T20:00:00Z", 0.2);
    const r = report("2026-12-01", "2026-12-31", "2026-12-25T20:00:00Z");
    expect(r.days.at(-1)).toMatchObject({ date: "2026-12-25", runs: 0 });
    expect(r).toMatchObject({ to: "2026-12-31", today: "2026-12-25", firstDay: "2026-12-24" });
    expect(report("2027-01-01", "2027-01-31", "2026-12-25T20:00:00Z").days).toEqual([]);
  });

  it("puts a run at a month's end in the family's day and month", () => {
    run("2026-12-01T07:59:59.999Z", 1); // 11:59 p.m. November 30
    run("2026-12-01T08:00:00.000Z", 2); // Midnight, December 1
    const now = "2026-12-25T20:00:00Z";
    expect(report("2026-11-01", "2026-11-30", now)).toMatchObject({ costUsd: 1, runs: 1 });
    expect(report("2026-11-01", "2026-11-30", now).days.at(-1)?.costUsd).toBe(1);
    expect(report("2026-12-01", "2026-12-31", now).days[0]).toMatchObject({ costUsd: 2, runs: 1 });
  });

  it.each([
    // Clocks go forward on March 8, 2026: that day is 23 hours, 08:00Z to 07:00Z.
    [
      "spring",
      "2026-03",
      "2026-03-08",
      "2026-03-08T08:00:00Z",
      "2026-03-09T06:59:59Z",
      "2026-03-09T07:00:00Z",
    ],
    // They go back on November 1, 2026: 25 hours, 07:00Z to 08:00Z.
    [
      "fall",
      "2026-11",
      "2026-11-01",
      "2026-11-01T07:00:00Z",
      "2026-11-02T07:59:59Z",
      "2026-11-02T08:00:00Z",
    ],
  ])("keeps the day the clocks change in %s whole", (_, month, day, first, last, next) => {
    run(first, 1);
    run(last, 2);
    run(next, 4);
    const { days, costUsd } = report(`${month}-01`, lastOf(month), "2026-12-25T20:00:00Z");
    expect(costUsd).toBe(7);
    const at = days.findIndex((d) => d.date === day);
    expect(days[at]).toMatchObject({ costUsd: 3, runs: 2 });
    expect(days[at + 1]).toMatchObject({ costUsd: 4, runs: 1 });
    expect(new Set(days.map((d) => d.date)).size).toBe(days.length);
  });

  it("splits by kind and by model, and the parts add up", () => {
    run("2026-12-02T20:00:00Z", 0.1);
    run("2026-12-02T21:00:00Z", 0.3, { kind: "tell", model: "claude-opus-5-6" });
    run("2026-12-03T20:00:00Z", 0.15, { outcome: "timeout" });
    run("2026-12-03T21:00:00Z", 0.02, { kind: "reset", outcome: "stopped" });
    const r = report("2026-12-01", "2026-12-31", "2026-12-25T20:00:00Z");
    expect(r.byKind.map((k) => [k.key, k.runs])).toEqual([
      ["tell", 1],
      ["chat", 2],
      ["reset", 1],
    ]);
    expect(r.byModel.map((m) => m.key)).toEqual(["claude-opus-5-6", "claude-sonnet-5-5"]);
    for (const parts of [r.byKind, r.byModel, r.days])
      expect(parts.reduce((sum, p) => sum + p.costUsd, 0)).toBeCloseTo(r.costUsd);
    // One that a person stopped did not fail.
    expect(r).toMatchObject({ failedRuns: 1, failedUsd: 0.15 });
  });
});

describe("month by month", () => {
  it("has six, across a new year, with zeros where there was nothing", () => {
    run("2026-09-10T20:00:00Z", 1);
    run("2027-01-01T07:59:00Z", 2); // Still December.
    run("2027-01-01T08:00:00Z", 3);
    const months = costMonths(t.db, tz, 6, new Date("2027-01-10T20:00:00Z"));
    expect(months.map((m) => [m.month, m.costUsd])).toEqual([
      ["2026-08", 0],
      ["2026-09", 1],
      ["2026-10", 0],
      ["2026-11", 0],
      ["2026-12", 2],
      ["2027-01", 3],
    ]);
  });
});

describe("the runs", () => {
  const ask = (more: Partial<RunsQuery> = {}) =>
    costRuns(t.db, tz, {
      from: "2026-12-01",
      to: "2026-12-31",
      sort: "when",
      dir: "desc",
      limit: 50,
      ...more,
    });

  it("are newest first, and stop at the limit", () => {
    for (let n = 1; n <= 7; n++) run(`2026-12-0${n}T20:00:00Z`, n / 100);
    const { runs, total, costUsd } = ask({ limit: 3 });
    expect(runs.map((r) => r.startedAt.slice(0, 10))).toEqual([
      "2026-12-07",
      "2026-12-06",
      "2026-12-05",
    ]);
    expect(total).toBe(7);
    expect(costUsd).toBeCloseTo(0.28);
  });

  it("sort by every column, both ways", () => {
    run("2026-12-01T20:00:00Z", 0.1, { input: 1, ms: 30, turns: 2, kind: "brief" });
    run("2026-12-02T20:00:00Z", 0.3, { input: 9, ms: 10, turns: 3, model: "claude-haiku-5-5" });
    run("2026-12-03T20:00:00Z", 0.2, { input: 5, ms: 20, turns: 1, outcome: "timeout" });
    const first = (sort: RunsQuery["sort"], dir: RunsQuery["dir"]) =>
      ask({ sort, dir }).runs[0]?.id;
    expect([first("cost", "desc"), first("cost", "asc")]).toEqual([2, 1]);
    expect([first("tokens", "desc"), first("tokens", "asc")]).toEqual([2, 1]);
    expect([first("time", "desc"), first("time", "asc")]).toEqual([1, 2]);
    expect([first("turns", "desc"), first("turns", "asc")]).toEqual([2, 3]);
    expect([first("when", "desc"), first("when", "asc")]).toEqual([3, 1]);
    expect(first("kind", "asc")).toBe(1);
    expect(first("model", "asc")).toBe(2);
    expect(first("outcome", "desc")).toBe(3);
  });

  it("narrow by day, kind, model and how they ended, all at once", () => {
    run("2026-12-02T20:00:00Z", 0.1);
    run("2026-12-02T21:00:00Z", 0.2, { outcome: "error_max_turns" });
    run("2026-12-02T22:00:00Z", 0.4, { kind: "tell", outcome: "bad_answer" });
    run("2026-12-03T20:00:00Z", 0.8, { outcome: "error" });
    const day = { from: "2026-12-02", to: "2026-12-02" };
    expect(ask(day).total).toBe(3);
    expect(ask({ ...day, end: "failed" }).total).toBe(2);
    expect(ask({ ...day, end: "failed", kind: "chat" }).runs.map((r) => r.costUsd)).toEqual([0.2]);
    expect(ask({ model: "claude-opus-5-6" })).toEqual({ runs: [], total: 0, costUsd: 0 });
  });
});

describe("over the API", () => {
  const range = "from=2026-12-01&to=2026-12-31";

  it("says nothing about who asked, or about what an error said", async () => {
    run("2026-12-02T20:00:00Z", 0.1, {
      kind: "tell",
      outcome: "error",
      error: "Secret words from a talk",
    });
    for (const path of [`costs?${range}`, "costs/months", `costs/runs?${range}`, "spend"]) {
      const res = await t.request(t.sam, `/api/agent/${path}`);
      expect(res.status, path).toBe(200);
      const text = await res.text();
      expect(text, path).not.toMatch(/user|person|alex|sam|"error":|Secret/i);
    }
    const { runs } = await t.json<CostRuns>(t.request(t.sam, `/api/agent/costs/runs?${range}`));
    expect(outcomeName(runs[0]?.outcome ?? "")).toBe("Got no answer");
  });

  it("refuses a range that is backwards, too long or not a date, and an unknown sort", async () => {
    for (const bad of [
      "from=2026-12-31&to=2026-12-01",
      "from=2020-01-01&to=2026-12-01",
      "from=2026-02-30&to=2026-03-01",
      "",
      `${range}&sort=user_id`,
    ])
      expect((await t.request(t.sam, `/api/agent/costs/runs?${bad}`)).status, bad).toBe(400);
  });

  it("has the family's own limit, and nobody can have another", async () => {
    const limit = async () =>
      (await t.json<CostReport>(t.request(t.sam, `/api/agent/costs?${range}`))).limitUsd;
    expect(await limit()).toBe(40);
    const set = (scope: string, value: number) =>
      t.request(t.alex, "/api/settings/monthlyLimit", "PUT", { scope, value });
    expect((await set("mine", 60)).status).toBe(400);
    expect((await set("family", 0)).status).toBe(400);
    expect((await set("family", 60)).status).toBe(200);
    expect(await limit()).toBe(60);
  });

  it("answers for 5,000 runs over six months in well under a second", () => {
    const start = Date.parse("2026-07-01T08:00:00Z");
    t.db.exec("BEGIN");
    for (let n = 0; n < 5000; n++) run(new Date(start + n * 3_000_000).toISOString(), 0.01);
    t.db.exec("COMMIT");
    const began = performance.now();
    const r = report("2026-07-01", "2026-12-31", "2026-12-25T20:00:00Z");
    expect(performance.now() - began).toBeLessThan(1000);
    expect(r.runs).toBe(5000);
    expect(r.days.reduce((sum, d) => sum + d.runs, 0)).toBe(5000);
  });
});

describe("the ranges", () => {
  it("know a month's last day, leap years too", () => {
    expect(["2026-02", "2028-02", "2026-12"].map(lastOf)).toEqual([
      "2026-02-28",
      "2028-02-29",
      "2026-12-31",
    ]);
    expect([stepMonth("2027-01", -1), stepMonth("2026-12", 1)]).toEqual(["2026-12", "2027-01"]);
  });

  it("turn into days", () => {
    expect(daysOf("2026-11", "2026-12-25")).toEqual({ from: "2026-11-01", to: "2026-11-30" });
    expect(daysOf(LAST_30_DAYS, "2026-12-25")).toEqual({ from: "2026-11-26", to: "2026-12-25" });
    expect(daysOf(LAST_6_MONTHS, "2027-01-02")).toEqual({ from: "2026-08-01", to: "2027-01-02" });
  });

  it("fall back to this month", () => {
    for (const odd of [null, "", "2026-13", "2027-01", "everything"])
      expect(readRange(odd, "2026-12-25")).toBe("2026-12");
    expect(readRange("2026-10", "2026-12-25")).toBe("2026-10");
    expect(readRange(LAST_30_DAYS, "2026-12-25")).toBe(LAST_30_DAYS);
  });
});

describe("the pace", () => {
  const month = (until: number, cost: (day: number) => number) =>
    Array.from({ length: until }, (_, n) => ({
      date: `2026-12-${String(n + 1).padStart(2, "0")}`,
      costUsd: cost(n + 1),
      runs: cost(n + 1) > 0 ? 1 : 0,
    }));

  it("says nothing with no runs, one run, or a first day this week", () => {
    expect(
      paceOf(
        month(25, () => 0),
        "2026-12-25",
        null,
      ),
    ).toEqual({ kind: "early", days: 0 });
    const lately = month(25, (d) => (d >= 23 ? 0.5 : 0));
    expect(paceOf(lately, "2026-12-25", "2026-12-23")).toEqual({ kind: "early", days: 2 });
  });

  it("says nothing on the first days of a month, however long Cody has run", () => {
    expect(
      paceOf(
        month(7, () => 1),
        "2026-12-07",
        "2026-09-01",
      ),
    ).toEqual({
      kind: "early",
      days: 6,
    });
  });

  it("says nothing when only one of many days had a run", () => {
    const once = month(20, (d) => (d === 3 ? 5 : 0));
    expect(paceOf(once, "2026-12-20", "2026-09-01").kind).toBe("early");
  });

  it("is the average of the full days, for the whole month", () => {
    // $1 a day, and only ten cents so far today.
    const days = month(11, (d) => (d === 11 ? 0.1 : 1));
    expect(paceOf(days, "2026-12-11", "2026-09-01")).toEqual({
      kind: "ready",
      usd: 31,
      average: 1,
      days: 10,
    });
  });

  it("counts from the day Cody began, not from the first of the month", () => {
    const days = month(18, (d) => (d >= 11 ? 1 : 0));
    // Seven full days at $1, today, and thirteen more. Not 7 over 17 days.
    expect(paceOf(days, "2026-12-18", "2026-12-11")).toMatchObject({ usd: 21, average: 1 });
  });

  it("is never under what is already spent", () => {
    const days = month(31, (d) => (d === 31 ? 30 : 1));
    expect(paceOf(days, "2026-12-31", "2026-09-01")).toMatchObject({ usd: 60 });
  });
});

describe("the words", () => {
  it("name every kind that Cody records", () => {
    expect(Object.keys(RUN_KINDS).sort()).toEqual(
      [
        "ask",
        "breakdown",
        "brief",
        "chat",
        "dinners",
        "extras",
        "feedback",
        "meals",
        "offers",
        "perks",
        "read",
        "plan",
        "reset",
        "sample",
        "sort",
        "topics",
        "tell",
        "title",
      ].sort(),
    );
    expect(kindName("something-new")).toBe("something-new");
  });

  it("say how a run ended", () => {
    expect(["success", "stopped", "timeout", "refusal"].map(endOf)).toEqual([
      "worked",
      "stopped",
      "failed",
      "failed",
    ]);
  });

  it("never call a small cost nothing", () => {
    expect([0, 0.0004, 0.005, 1234.5].map(formatUsd)).toEqual([
      "$0.00",
      "under $0.01",
      "$0.01",
      "$1,234.50",
    ]);
  });

  it("reach a mark at the cent, not before", () => {
    expect([31.99, 32, 39.99, 40, 90].map((usd) => markReached(usd, 40))).toEqual([
      null,
      80,
      80,
      100,
      100,
    ]);
  });
});
