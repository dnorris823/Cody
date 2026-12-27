// How much rain has fallen, next to what is normal. Invented numbers only.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RETRY, weatherSources } from "../server/outlook.ts";
import { KEEP_PAST } from "../server/pastRain.ts";
import { addDays } from "../shared/calendarDates.ts";
import { besideNormal, type RainTotal, seasonStart } from "../shared/rainSoFar.ts";

const ZONE = "America/Los_Angeles";
/** A Wednesday at noon. */
const NOW = Date.parse("2027-01-13T12:00:00-08:00");
const TOWN = { latitude: 12.3456, longitude: -65.4321 };

beforeEach(() => void vi.spyOn(console, "error").mockImplementation(() => {}));
afterEach(() => vi.restoreAllMocks());

/** 0.1 inches a day since October, 0.05 on a normal day, and 0.01 an hour lately. */
function service() {
  const asked: URL[] = [];
  const off = new Set<string>();
  const fetchFn = (async (address: string) => {
    const url = new URL(address);
    asked.push(url);
    const q = url.searchParams;
    const from = q.get("start_date");
    const name = !from ? "recent" : from.startsWith("1991") ? "normal" : "season";
    if (off.has(name)) return new Response("busy", { status: 503 });
    if (from) {
      const to = q.get("end_date") ?? "";
      const time: string[] = [];
      for (let day = from; day <= to; day = addDays(day, 1)) time.push(day);
      const late = addDays("2027-01-13", -6);
      return Response.json({
        daily: {
          time,
          precipitation_sum: time.map((d) => (name === "normal" ? 0.05 : d > late ? null : 0.1)),
        },
      });
    }
    const midnight = Date.parse("2027-01-13T00:00:00-08:00") / 1000;
    const time = Array.from({ length: 15 * 24 }, (_, n) => midnight + (n - 14 * 24) * 3600);
    return Response.json({ hourly: { time, precipitation: time.map(() => 0.01) } });
  }) as unknown as typeof fetch;
  return { asked, off, sources: weatherSources(fetchFn) };
}
const total = (list: RainTotal[] | undefined, span: string) => list?.find((t) => t.span === span);

describe("the rain so far", () => {
  it("adds up today, the week, the month and the season", async () => {
    const { asked, sources } = service();
    const rain = await sources.rain(TOWN, ZONE, NOW);
    expect(total(rain?.totals, "today")).toMatchObject({
      fell: expect.closeTo(0.12),
      normal: null,
    });
    // Sunday to Tuesday, and half of today.
    expect(total(rain?.totals, "week")).toMatchObject({
      from: "2027-01-10",
      fell: expect.closeTo(0.84),
    });
    expect(total(rain?.totals, "month")?.fell).toBeCloseTo(7 * 0.1 + 5 * 0.24 + 0.12);
    const season = total(rain?.totals, "season");
    expect(season?.from).toBe("2026-10-01");
    expect(season?.normal).toBeCloseTo((31 + 30 + 31 + 12.5) * 0.05, 1);
    expect(rain?.days).toHaveLength(14);
    expect(asked).toHaveLength(3);
    for (const url of asked) {
      expect(url.href).not.toMatch(/12\.345|65\.432/);
      expect(url.searchParams.get("latitude")).toBe("12.34");
    }
  });

  it("asks seldom for what doesn't change", async () => {
    const { asked, sources } = service();
    await sources.rain(TOWN, ZONE, NOW);
    await sources.rain(TOWN, ZONE, NOW + KEEP_PAST.recent - 1);
    expect(asked).toHaveLength(3);
    // Twenty days, with somebody looking on each.
    for (let day = 1; day <= 20; day++) await sources.rain(TOWN, ZONE, NOW + day * 23 * 3_600_000);
    expect(asked.filter((u) => u.searchParams.get("start_date") === "1991-01-01")).toHaveLength(1);
  });

  it("shows the totals without a normal, and nothing without the last days", async () => {
    const { off, sources } = service();
    off.add("normal");
    const rain = await sources.rain(TOWN, ZONE, NOW);
    expect(rain?.totals.map((t) => t.normal)).toEqual([null, null, null, null]);
    expect(total(rain?.totals, "season")?.fell).toBeGreaterThan(5);
    off.add("recent");
    const later = await sources.rain({ latitude: 1, longitude: 1 }, ZONE, NOW + RETRY);
    expect(later).toBeNull();
  });

  it("says a total is unknown when a day in it is missing", async () => {
    const { off, sources } = service();
    off.add("season");
    const rain = await sources.rain(TOWN, ZONE, NOW);
    expect(total(rain?.totals, "season")?.fell).toBeNull();
    expect(total(rain?.totals, "week")?.fell).toBeCloseTo(0.84);
  });

  it("starts the season on October 1", () => {
    expect(seasonStart("2027-09-30")).toBe("2026-10-01");
    expect(seasonStart("2027-10-01")).toBe("2027-10-01");
  });
  it("compares in words", () => {
    const at = (fell: number, normal: number) =>
      besideNormal({ span: "season", from: "", fell, normal });
    expect([at(10, 10.5), at(6, 10), at(13, 10), at(25, 10), at(0.05, 0.05)]).toEqual([
      "about normal",
      "40% less than normal",
      "30% more than normal",
      "2.5 times the normal",
      null,
    ]);
  });
});
