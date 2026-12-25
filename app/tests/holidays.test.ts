// The holidays in the pictures: when each one shows, and the setting for it.

import { existsSync, readdirSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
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
  nth,
} from "../shared/holidays.ts";
import type { ResolvedSetting } from "../shared/settings.ts";
import { FlagPole, FlagShape, inMourning } from "../src/themes/pnw/holidays/Flag.tsx";
import { HOLIDAY_ART } from "../src/themes/pnw/holidays/holidays.ts";
import { holidayStore } from "../src/themes/pnw/holidays/useHolidayArt.ts";
import { makeApp } from "./helpers.ts";

describe("which holiday a day has", () => {
  it.each([
    ["2026-11-30", null],
    ["2026-12-01", "christmas"],
    ["2026-12-25", "christmas"],
    ["2026-12-26", "christmas"],
    ["2026-12-27", null],
    ["2026-12-31", "new-year"],
    ["2027-01-01", "new-year"],
    ["2027-01-02", null],
    ["2026-01-19", "mlk-day"],
    ["2027-01-18", "mlk-day"],
    ["2027-01-25", null],
    ["2029-01-15", "mlk-day"],
    ["2027-02-11", null],
    ["2027-02-12", "valentines"],
    ["2028-02-14", "valentines"],
    ["2027-03-15", "st-patricks"],
    ["2027-03-18", null],
    // Easter, by the rule the western churches use.
    ["2026-03-28", null],
    ["2026-03-29", "easter"],
    ["2026-04-05", "easter"],
    ["2026-04-06", null],
    ["2027-03-28", "easter"],
    ["2028-04-16", "easter"],
    ["2029-04-01", "easter"],
    ["2030-04-21", "easter"],
    // As early and as late as it gets in this century.
    ["2008-03-23", "easter"],
    ["2038-04-25", "easter"],
    // The second Sunday of May, and the Saturday before it.
    ["2026-05-09", "mothers-day"],
    ["2026-05-10", "mothers-day"],
    ["2027-05-09", "mothers-day"],
    ["2027-05-10", null],
    // The last Monday of May, whether May has four of them or five.
    ["2026-05-25", "memorial-day"],
    ["2027-05-24", null],
    ["2027-05-31", "memorial-day"],
    ["2027-06-16", null],
    ["2027-06-17", "juneteenth"],
    ["2027-06-19", "juneteenth"],
    // The third Sunday of June, and its Saturday unless that is Juneteenth.
    ["2026-06-20", "fathers-day"],
    ["2026-06-21", "fathers-day"],
    ["2026-06-22", null],
    ["2027-06-20", "fathers-day"],
    ["2027-06-30", null],
    ["2027-07-01", "independence-day"],
    ["2027-07-04", "independence-day"],
    ["2027-07-05", null],
    // The first Monday of September, and the weekend before it.
    ["2026-09-04", null],
    ["2026-09-05", "labor-day"],
    ["2026-09-07", "labor-day"],
    ["2026-09-08", null],
    ["2027-09-06", "labor-day"],
    // It can start in August.
    ["2030-08-31", "labor-day"],
    ["2030-09-02", "labor-day"],
    ["2027-10-17", null],
    ["2027-10-18", "halloween"],
    ["2027-10-31", "halloween"],
    ["2027-11-01", null],
    ["2027-11-10", null],
    ["2027-11-11", "veterans-day"],
    ["2027-11-12", null],
    // The fourth Thursday of November, from the Monday to the Sunday of that week.
    ["2026-11-22", null],
    ["2026-11-23", "thanksgiving"],
    ["2026-11-26", "thanksgiving"],
    ["2026-11-29", "thanksgiving"],
    ["2027-11-25", "thanksgiving"],
    // It can end in December. Thanksgiving is nearer than Christmas then.
    ["2030-11-28", "thanksgiving"],
    ["2030-12-01", "thanksgiving"],
    ["2030-12-02", "christmas"],
    ["2031-12-10", "christmas"],
  ])("%s has %s", (day, id) => {
    expect(holidayOn(day)).toBe(id);
  });

  it("knows how long it lasts, and what comes next", () => {
    expect(holidayUntil("2026-12-25")).toBe("2026-12-26");
    expect(holidayUntil("2026-11-30")).toBeNull();
    expect(holidayAfter("2026-11-30")).toMatchObject({ id: "christmas", from: "2026-12-01" });
    // New Year's is one season in two years.
    expect(holidayAfter("2026-12-25")).toMatchObject({ id: "new-year", from: "2026-12-31" });
    expect(holidayUntil("2026-12-31")).toBe("2027-01-01");
    expect(holidayAfter("2027-01-01")).toMatchObject({ id: "mlk-day", from: "2027-01-18" });
  });

  it("has a season around each holiday's own days, in every year", () => {
    for (let year = 2026; year < 2060; year++) {
      for (const [id, holiday] of Object.entries(HOLIDAYS)) {
        const { from, to, days } = holiday.in(year);
        for (const day of days) expect(from <= day && day <= to, `${id} ${year}`).toBe(true);
        // On its own day no other one takes its place. The next test has the one exception.
        for (const day of days) {
          if (id === "juneteenth" && nth(3, 0, 6, year) === day) continue;
          expect(holidayOn(day), `${id} ${day}`).toBe(id);
        }
      }
    }
  });

  it("shows both when Father's Day is on June 19", () => {
    expect(nth(3, 0, 6, 2033)).toBe("2033-06-19");
    expect(holidayOn("2033-06-17")).toBe("juneteenth");
    expect(holidayOn("2033-06-18")).toBe("juneteenth");
    expect(holidayOn("2033-06-19")).toBe("fathers-day");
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
      const pictures = [...art.prints, ...Object.keys(art.over)];
      // What stands in the pictures, too.
      for (const over of Object.values(art.over)) {
        const html = renderToStaticMarkup(createElement("div", null, over?.draw([0, 1])));
        pictures.push(...[...html.matchAll(/data-art="([^"]+)"/g)].map((m) => m[1] ?? ""));
      }
      for (const name of pictures) {
        expect(existsSync(new URL(`${name}.webp`, PRINTS)), `${id}: ${name}`).toBe(true);
      }
    }
  });

  // Today covers the view at the foot, so a phone's first page has only the header.
  it("shows in the header of a phone in all three themes", async () => {
    const HEADERS = {
      rainier: ["r-firs"],
      "orcas-island": ["o-point"],
      // The ferry isn't always in the picture, so it doesn't count.
      bainbridge: ["b-madrona"],
    } as const;
    for (const id of Object.keys(HOLIDAYS) as HolidayId[]) {
      const { art } = await HOLIDAY_ART[id]();
      for (const theme of ["rainier", "orcas-island", "bainbridge"] as const) {
        // Fog and bats alone don't say which holiday it is.
        const parts = [art.Near, id === "halloween" ? undefined : art.Front, art.Sky].map((Part) =>
          Part ? renderToStaticMarkup(createElement(Part, { theme, wide: false })) : "",
        );
        const there =
          parts.join("") || HEADERS[theme].some((name) => art.over[name] && !art.over[name]?.wide);
        expect(Boolean(there), `${id} in ${theme}`).toBe(true);
      }
    }
  });

  it("puts every flag in a phone's header in front of the haze", async () => {
    for (const id of ["memorial-day", "independence-day", "veterans-day"] as const) {
      const { art } = await HOLIDAY_ART[id]();
      for (const theme of ["rainier", "orcas-island", "bainbridge"] as const) {
        const html = art.Near
          ? renderToStaticMarkup(createElement(art.Near, { theme, wide: false }))
          : "";
        expect(html, `${id} in ${theme}`).toContain("pnw-flag");
      }
      // The one by the lighthouse would be a second flag, behind the haze.
      expect(art.over["o-point"]?.wide, id).toBe(true);
    }
  });

  it("reaches a print that starts to listen after the art has come", async () => {
    // The print is drawn, the art comes, and only then does the print start to listen.
    expect(holidayStore.get("labor-day")).toBeNull();
    let told = 0;
    const early = holidayStore.subscribe(() => told++);
    await Promise.all([holidayStore.ask("labor-day"), holidayStore.ask("labor-day")]);
    expect(told).toBe(1);
    const late = holidayStore.subscribe(() => told++);
    // React looks here right after it subscribes, and draws again when the answer is another.
    expect(holidayStore.get("labor-day")?.prints).toContain("h-campfire");
    early();
    late();
  });

  it("draws the flag right", () => {
    const html = renderToStaticMarkup(createElement("svg", null, createElement(FlagShape)));
    // Seven red stripes on white make thirteen, with red at the top and at the bottom.
    const red = [...html.matchAll(/<rect y="([^"]+)"[^>]*height="([^"]+)" fill="#b5362f"/g)];
    expect(red).toHaveLength(7);
    expect(Number(red[0]?.[1])).toBe(0);
    expect(Number(red[6]?.[1]) + Number(red[6]?.[2])).toBeCloseTo(1);
    // The blue field starts at the upper left and is seven stripes high.
    const blue = html.match(/<rect width="([^"]+)" height="([^"]+)" fill="#2c4468"/);
    expect(Number(blue?.[2])).toBeCloseTo(7 / 13);
    expect(Number(blue?.[1])).toBeCloseTo(0.76);
    expect(html.match(/Z/g)).toHaveLength(50);
  });

  it("flies the flag at half-staff until noon on Memorial Day", () => {
    const middle = (half: boolean) => {
      const at = { x: 0, y: 100, high: 100, box: [100, 100] as [number, number], half };
      const html = renderToStaticMarkup(createElement(FlagPole, at));
      const [, top, size] = html.match(/translate\(\S+ (\S+)\) scale\((\S+)\)/) ?? [];
      return Number(top) + Number(size) / 2;
    };
    // Half of the way up the pole, and then near the top of it.
    expect(middle(true)).toBeCloseTo(50);
    expect(middle(false)).toBeLessThan(20);
    expect([0, 11 * 60 + 59].every(inMourning)).toBe(true);
    expect([12 * 60, 23 * 60].some(inMourning)).toBe(false);
  });

  it("keeps the quiet days quiet", async () => {
    const quiet: HolidayId[] = ["mlk-day", "memorial-day", "veterans-day"];
    for (const id of quiet) {
      const { art } = await HOLIDAY_ART[id]();
      const parts = [art.Sky, art.Front, art.Near, art.Air].map((Part) =>
        Part ? renderToStaticMarkup(createElement(Part, { theme: "rainier", wide: true })) : "",
      );
      // No fireworks, no lights that breathe, and nothing that rises through the water.
      expect(parts.join(""), id).not.toMatch(/pnw-burst|pnw-lights/);
      expect(art.bubble, id).toBeUndefined();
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
