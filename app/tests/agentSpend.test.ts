import { beforeEach, describe, expect, it } from "vitest";
import { recordRun } from "../server/chat.ts";
import * as repo from "../server/repo.ts";
import type { AgentSpend } from "../shared/types.ts";
import { makeApp } from "./helpers.ts";

const tz = "America/Los_Angeles";

describe("agentSpend", () => {
  let t: ReturnType<typeof makeApp>;

  beforeEach(() => {
    t = makeApp();
  });

  function run(kind: string, startedAt: string, costUsd: number, outcome = "success") {
    recordRun(t.db, {
      userId: t.alex.id,
      kind,
      model: "claude-sonnet-5-5",
      startedAt,
      durationMs: 1000,
      turns: 1,
      inputTokens: 100,
      outputTokens: 10,
      costUsd,
      outcome,
      error: null,
    });
  }

  it("is zero with no runs", () => {
    expect(repo.agentSpend(t.db, tz, new Date("2026-03-15T18:00:00Z"))).toEqual({
      month: "2026-03",
      costUsd: 0,
      runs: 0,
      byKind: [],
    });
  });

  it("sums the month and splits it by kind, highest cost first", () => {
    run("chat", "2026-03-02T18:00:00Z", 0.1);
    run("chat", "2026-03-03T18:00:00Z", 0.05);
    run("tell", "2026-03-04T18:00:00Z", 0.2);
    run("breakdown", "2026-03-05T18:00:00Z", 0.01, "bad_answer");
    const spend = repo.agentSpend(t.db, tz, new Date("2026-03-15T18:00:00Z"));
    expect(spend.runs).toBe(4);
    expect(spend.costUsd).toBeCloseTo(0.36);
    expect(spend.byKind.map((k) => k.kind)).toEqual(["tell", "chat", "breakdown"]);
    expect(spend.byKind[1]).toMatchObject({ kind: "chat", runs: 2 });
    expect(spend.byKind[1]?.costUsd).toBeCloseTo(0.15);
  });

  it("counts the month in the family's timezone", () => {
    // 11:59 p.m. February 28 in Los Angeles, though March 1 in UTC.
    run("chat", "2026-03-01T07:59:00Z", 1);
    // Midnight March 1 in Los Angeles.
    run("chat", "2026-03-01T08:00:00Z", 0.25);
    // 11:59 p.m. March 31 in Los Angeles, though April 1 in UTC.
    run("chat", "2026-04-01T06:59:00Z", 0.5);
    // Midnight April 1 in Los Angeles.
    run("chat", "2026-04-01T07:00:00Z", 2);
    const march = repo.agentSpend(t.db, tz, new Date("2026-03-15T18:00:00Z"));
    expect(march).toMatchObject({ month: "2026-03", costUsd: 0.75, runs: 2 });
    const april = repo.agentSpend(t.db, tz, new Date("2026-04-15T18:00:00Z"));
    expect(april).toMatchObject({ month: "2026-04", costUsd: 2, runs: 1 });
  });

  it("rolls over into January", () => {
    run("chat", "2026-12-31T12:00:00Z", 0.5);
    run("chat", "2027-01-01T12:00:00Z", 0.25);
    const january = repo.agentSpend(t.db, tz, new Date("2027-01-10T18:00:00Z"));
    expect(january).toMatchObject({ month: "2027-01", costUsd: 0.25, runs: 1 });
  });

  it("shows anyone in the family the whole family's total", async () => {
    run("chat", new Date().toISOString(), 0.42);
    const spend = await t.json<AgentSpend>(t.request(t.sam, "/api/agent/spend"));
    expect(spend).toMatchObject({ costUsd: 0.42, runs: 1 });
  });
});
