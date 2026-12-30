// Reading a typed line in the Add box. Invented people and areas only. May 5, 2027 is a
// Wednesday.

import { describe, expect, it } from "vitest";
import { type Mark, readLine } from "../shared/readLine.ts";

const world = {
  today: "2027-05-05",
  users: [
    { id: 1, name: "Alex" },
    { id: 2, name: "Sam" },
  ],
  areas: [
    { id: 7, name: "Laundry" },
    { id: 8, name: "Laundry room" },
    { id: 9, name: "Bathrooms" },
  ],
};
const read = (text: string, skip: Mark["what"][] = []) => {
  const { marks, ...rest } = readLine(text, world, skip);
  return { ...rest, words: marks.map((m) => text.slice(m.at, m.at + m.length)) };
};

describe("the Add box", () => {
  it("reads a day, a person and minutes, and leaves the rest as the title", () => {
    expect(read("buy wipes by Friday for Sam, 20 min")).toEqual({
      title: "Buy wipes",
      dueOn: "2027-05-07",
      whoIds: [2],
      minutes: 20,
      words: ["by Friday", "20 min", "for Sam"],
    });
  });

  it.each([
    ["Sign the form for Alex and Sam", [1, 2], "Sign the form"],
    ["Sign the form for both of us by Friday", [1, 2], "Sign the form"],
    ["Pack a bag for each of us", [1, 2], "Pack a bag"],
    ["Buy snacks for everyone", undefined, "Buy snacks for everyone"],
    ["Get a gift for Sam and Robin", [2], "Get a gift and Robin"],
  ])("reads several people: %s", (text, whoIds, title) => {
    expect(read(text)).toMatchObject({ title });
    expect(read(text).whoIds).toEqual(whoIds);
  });

  it("says where the words are, so the box can mark them", () => {
    expect(readLine("Mop every 3 days", world).marks).toEqual([
      { what: "often", at: 4, length: 12 },
    ]);
  });

  it.each([
    ["Sweep every day", { cadence: "daily" }],
    ["Sweep nightly", { cadence: "daily" }],
    ["Sweep every other day", { cadence: "every", everyDays: 2 }],
    ["Sweep every 3 days", { cadence: "every", everyDays: 3 }],
    ["Sweep every 7 days", { cadence: "weekly" }],
    ["Sweep every 2 weeks", { cadence: "every", everyDays: 14 }],
    ["Sweep every week", { cadence: "weekly" }],
    ["Sweep every tue", { cadence: "weekly", weekday: 2 }],
    ["Sweep on Tuesdays", { cadence: "weekly", weekday: 2 }],
    ["Sweep monthly", { cadence: "every", everyDays: 30 }],
  ])("reads how often: %s", (text, often) => {
    expect(read(text)).toMatchObject({ title: "Sweep", ...often });
    expect(read(text).dueOn).toBeUndefined();
  });

  it.each([
    ["Pay rent today", "2027-05-05"],
    ["Pay rent tonight", "2027-05-05"],
    ["Pay rent tomorrow", "2027-05-06"],
    ["Pay rent by wednesday", "2027-05-12"],
    ["Pay rent on Sat", "2027-05-08"],
    ["Pay rent by June 1st", "2027-06-01"],
    ["Pay rent Jan 3", "2028-01-03"],
    ["Pay rent by 5/20", "2027-05-20"],
    ["Pay rent in 2 weeks", "2027-05-19"],
  ])("reads the day: %s", (text, dueOn) => {
    expect(read(text)).toMatchObject({ title: "Pay rent", dueOn });
  });

  it.each([
    "Call Sam",
    "Wrap the gift for Sam's party",
    "Put sun screen in the bag",
    "Sat nav needs an update",
    "Sort 1/2 of the toys",
    "Sweep every 45 days",
    "Pay rent by February 31",
    "May want new towels",
  ])("leaves the words alone in: %s", (title) => {
    expect(read(title)).toEqual({ title, words: [] });
  });

  it("knows the area from its name, and picks the longest one", () => {
    expect(read("Sweep the laundry room")).toMatchObject({
      areaId: 8,
      title: "Sweep the laundry room",
    });
    expect(read("Scrub the bathroom")).toMatchObject({ areaId: 9 });
    expect(read("Fold laundry")).toMatchObject({ areaId: 7 });
  });

  it("gives words back when somebody says no to a mark", () => {
    expect(read("Pack for Friday by Thursday")).toMatchObject({
      title: "Pack for Friday",
      dueOn: "2027-05-06",
    });
    expect(read("Pack for Friday by Thursday", ["day"])).toEqual({
      title: "Pack for Friday by Thursday",
      words: [],
    });
    expect(read("Water plants every day", ["often"])).toEqual({
      title: "Water plants every day",
      words: [],
    });
  });
});
