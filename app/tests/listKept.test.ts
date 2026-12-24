// What the list keeps on a device, and the tabs over it. Invented people only.

import { describe, expect, it } from "vitest";
import { readKept } from "../src/list/kept.ts";
import { daysAgo } from "../src/list/ListRow.tsx";
import { tabsFor } from "../src/list/views.ts";

describe("what a device keeps", () => {
  it("starts with everything, and with more in a row on a computer", () => {
    const first = readKept(null);
    expect(first).toMatchObject({ view: "all", changes: {}, rows: { area: false } });
    expect(first.wideRows.area).toBe(true);
  });

  it("keeps what it knows, and drops the rest", () => {
    const raw = JSON.stringify({
      view: "mine",
      changes: { sort: "name", mood: "good" },
      rows: { last: true },
    });
    expect(readKept(raw)).toMatchObject({
      view: "mine",
      changes: { sort: "name" },
      rows: { last: true, minutes: true },
    });
    expect(readKept(raw).changes).not.toHaveProperty("mood");
    expect(readKept("{broken")).toEqual(readKept(null));
  });
});

describe("the tabs", () => {
  const none = { others: [], plans: [], saved: [], asking: false, unchecked: false };
  const names = (over: Partial<Parameters<typeof tabsFor>[0]>) =>
    tabsFor({ ...none, ...over }).map((t) => t.name);

  it("leaves out the people when somebody lives alone", () => {
    expect(names({})).toEqual(["Everything", "Waiting", "Low energy", "Nobody has it"]);
  });

  it("has one for each person, plan and saved view, and for what needs a look", () => {
    const tabs = names({
      others: [{ id: 2, name: "Sam" }],
      plans: [{ id: 5, title: "Beach trip" }],
      saved: [{ id: 9, userId: null, name: "Outside", filters: { area: 3 } }],
      asking: true,
      unchecked: true,
    });
    expect(tabs).toEqual([
      "Everything",
      "Mine",
      "Sam",
      "Waiting",
      "Low energy",
      "Nobody has it",
      "Beach trip",
      "Asking on Sunday",
      "New from Cody",
      "Outside",
    ]);
  });
});

it("counts days by the calendar and not by hours", () => {
  const now = new Date(2027, 4, 5, 8);
  const at = (day: number, hour: number) => new Date(2027, 4, day, hour).toISOString();
  expect(daysAgo(at(5, 1), now)).toBe("today");
  expect(daysAgo(at(4, 23), now)).toBe("yesterday");
  expect(daysAgo(at(1, 9), now)).toBe("4 days ago");
});
