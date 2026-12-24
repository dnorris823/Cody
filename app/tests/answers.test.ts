// How Cody reads a chore a model wrote. The Sunday reset and Tell Cody share it.
// Invented chores only.

import { describe, expect, it } from "vitest";
import { choreAnswer, schedule } from "../server/agent/answers.ts";
import { ALWAYS } from "../shared/choreDates.ts";
import { sameTask, sameWords } from "../shared/sameTitle.ts";

describe("reading a schedule", () => {
  const one = async (chore: Record<string, unknown>) =>
    schedule(choreAnswer.parse({ title: "Take out the trash", ...chore }));

  it("keeps a weekly chore's day", async () => {
    expect(await one({ cadence: "weekly", weekday: "tuesday" })).toMatchObject({
      cadence: "weekly",
      weekday: 2,
      everyDays: null,
    });
  });

  it("keeps every N days, and a month as 30", async () => {
    expect(await one({ cadence: "every", every_days: 30, flexible: true })).toMatchObject({
      cadence: "every",
      everyDays: 30,
      flexible: true,
    });
  });

  it("falls back to weekly, and says so, when N is missing or out of range", async () => {
    const proposal = await one({ cadence: "every", every_days: 90 });
    expect(proposal).toMatchObject({ cadence: "weekly", everyDays: null });
    expect(proposal.note).toMatch(/weekly/);
  });

  it("passes on what Cody couldn't match", async () => {
    const note = "Twice a week isn't a choice, so this is every 3 days.";
    expect((await one({ cadence: "every", every_days: 3, note })).note).toBe(note);
  });

  it("drops a day from a chore that isn't weekly", async () => {
    expect((await one({ cadence: "daily", weekday: "friday" })).weekday).toBeNull();
  });

  it("turns April to October into a season", async () => {
    const proposal = await one({ cadence: "weekly", season_from: "04-01", season_to: "10-31" });
    expect(proposal).toMatchObject({
      ...ALWAYS,
      cadence: "weekly",
      seasonFrom: "04-01",
      seasonTo: "10-31",
      note: null,
    });
  });

  it("keeps exact dates, with one end open", async () => {
    expect(await one({ cadence: "daily", ends_on: "2027-06-05" })).toMatchObject({
      ...ALWAYS,
      endsOn: "2027-06-05",
      note: null,
    });
  });

  it("drops dates it can't save, and says so", async () => {
    for (const dates of [
      { starts_on: "2027-02-30" },
      { starts_on: "2027-06-05", ends_on: "2027-06-01" },
      { season_from: "04-01" },
      { season_from: "04-01", season_to: "October" },
      { season_from: "04-01", season_to: "10-31", starts_on: "2027-06-05" },
    ]) {
      const proposal = await one({ cadence: "weekly", ...dates });
      expect(proposal).toMatchObject(ALWAYS);
      expect(proposal.note).toMatch(/Always/);
    }
  });

  it("keeps both dates of a task, and leaves a repeating chore's dates off it", async () => {
    const both = { starts_on: "2027-06-01", due_on: "2027-06-05" };
    expect(
      await one({ cadence: "once", ...both, ends_on: "2027-06-09", season_from: "04-01" }),
    ).toMatchObject({ ...ALWAYS, startsOn: "2027-06-01", dueOn: "2027-06-05", note: null });
    expect(await one({ cadence: "once" })).toMatchObject({ ...ALWAYS, note: null });
    expect(await one({ cadence: "weekly", due_on: "2027-06-05" })).toMatchObject(ALWAYS);
  });

  it("drops a task's date it can't save, and says so", async () => {
    const noDue = await one({ cadence: "once", due_on: "June 5" });
    expect(noDue).toMatchObject(ALWAYS);
    expect(noDue.note).toMatch(/no due day/);
    const late = await one({ cadence: "once", starts_on: "2027-06-09", due_on: "2027-06-05" });
    expect(late).toMatchObject({ ...ALWAYS, dueOn: "2027-06-05" });
    expect(late.note).toMatch(/shows right away/);
  });
});

describe("sameTask", () => {
  it("ignores case, punctuation and a leading 'the'", () => {
    expect(sameTask("The bins!")).toBe(sameTask("bins"));
    expect(sameTask("Mow  the lawn")).toBe("mow the lawn");
  });
});

describe("sameWords", () => {
  it("sees the same job in other words, and keeps two jobs apart", () => {
    expect(sameWords("Take out the trash")).toBe(sameWords("take the trash out"));
    expect(sameWords("Wash towels")).toBe(sameWords("Wash the towel"));
    expect(sameWords("Vacuum the stairs")).not.toBe(sameWords("Vacuum the bedroom"));
    expect(sameWords("Clean the glass")).not.toBe(sameWords("Clean the glas"));
  });
});
