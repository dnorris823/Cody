// The holidays in the pictures: when each one shows, and the setting for it.

import { existsSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  BY_CALENDAR,
  dayIn,
  HOLIDAYS,
  type HolidayId,
  holidayAfter,
  holidayOn,
  holidayUntil,
  NO_HOLIDAY,
} from "../shared/holidays.ts";
import type { ResolvedSetting } from "../shared/settings.ts";
import { HOLIDAY_ART } from "../src/themes/pnw/holidays/holidays.ts";
import { makeApp } from "./helpers.ts";

describe("which holiday a day has", () => {
  it.each([
    ["2026-11-30", null],
    ["2026-12-01", "christmas"],
    ["2026-12-25", "christmas"],
    ["2026-12-26", "christmas"],
    ["2026-12-27", null],
    ["2031-12-10", "christmas"],
  ])("%s has %s", (day, id) => {
    expect(holidayOn(day)).toBe(id);
  });

  it("knows how long it lasts, and what comes next", () => {
    expect(holidayUntil("2026-12-25")).toBe("2026-12-26");
    expect(holidayUntil("2026-11-30")).toBeNull();
    expect(holidayAfter("2026-11-30")).toMatchObject({ id: "christmas", from: "2026-12-01" });
    expect(holidayAfter("2026-12-25").from > "2026-12-25").toBe(true);
  });

  it("has a season around each holiday's own days, in every year", () => {
    for (let year = 2026; year < 2060; year++) {
      for (const [id, holiday] of Object.entries(HOLIDAYS)) {
        const { from, to, days } = holiday.in(year);
        for (const day of days) expect(from <= day && day <= to, `${id} ${year}`).toBe(true);
        // On its own day no other one takes its place.
        for (const day of days) expect(holidayOn(day), `${id} ${day}`).toBe(id);
      }
    }
  });

  it("changes at the family's midnight, wherever the phone is", () => {
    const late = new Date("2026-12-27T06:30:00Z");
    expect(dayIn("America/Los_Angeles", late)).toBe("2026-12-26");
    expect(dayIn("Europe/Paris", late)).toBe("2026-12-27");
  });
});

describe("the art", () => {
  const PRINTS = new URL("../src/themes/pnw/art/", import.meta.url);

  it("is there for every holiday in the list", async () => {
    for (const id of Object.keys(HOLIDAYS) as HolidayId[]) {
      const { art } = await HOLIDAY_ART[id]();
      expect(Object.keys(art.over).length).toBeGreaterThan(0);
      for (const name of [...art.prints, ...Object.keys(art.over)]) {
        expect(existsSync(new URL(`${name}.webp`, PRINTS)), `${id}: ${name}`).toBe(true);
      }
    }
  });

  it("isn't in what every theme loads for later", () => {
    // loadAll in print.ts takes the files that start with a theme's letter.
    const holiday = readdirSync(PRINTS).filter((f) => f.startsWith("h-"));
    expect(holiday.length).toBeGreaterThan(0);
    expect(holiday.some((f) => /^[rob]-/.test(f))).toBe(false);
  });
});

describe("the setting", () => {
  const put = (t: ReturnType<typeof makeApp>, value: unknown, scope = "mine") =>
    t.request(t.sam, "/api/settings/pictureHoliday", "PUT", { scope, value });
  const now = (all: ResolvedSetting[]) => all.find((s) => s.key === "pictureHoliday")?.effective;

  it("follows the calendar, and takes a holiday or none, for one person", async () => {
    const t = makeApp();
    for (const value of ["christmas", NO_HOLIDAY, BY_CALENDAR]) {
      expect(now(await t.json(put(t, value)))).toBe(value);
    }
    await put(t, "christmas");
    expect(now(await t.json(t.request(t.alex, "/api/settings")))).toBe(BY_CALENDAR);
  });

  it("refuses anything else, and a family default", async () => {
    const t = makeApp();
    for (const value of ["birthday", "", 25]) expect((await put(t, value)).status).toBe(400);
    expect((await put(t, "christmas", "family")).status).toBe(400);
  });
});
