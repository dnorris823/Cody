// Rain, snow and wind in words: the line under the date, the Weather page and the brief. Every
// hour here is invented.

import { describe, expect, it } from "vitest";
import { quarters } from "../server/outlook.ts";
import { type Forecast, type HourAhead, pointOf, windFrom } from "../shared/forecast.ts";
import {
  briefWeather,
  fallWords,
  gustWords,
  hardness,
  soonSteps,
  soonWords,
  todayWords,
  wetWords,
  windDayWords,
} from "../shared/skyWords.ts";
import type { WeatherKind, WeatherNow } from "../shared/weather.ts";
import { opensWith, viewOf } from "../src/weather/fallCharts.ts";

const ZONE = "America/Los_Angeles";
const HOUR = 3_600_000;
const KINDS: Record<string, WeatherKind> = { r: "rain", d: "drizzle", s: "snow", t: "thunder" };

/** One letter for each hour from `clock` on, as in the other tests. Dry after the last one. */
function hours(
  clock: string,
  letters: string,
  more: (n: number) => Partial<HourAhead> = () => ({}),
) {
  const start = Date.parse(`2027-01-13T${clock}:00-08:00`);
  return Array.from({ length: 40 }, (_, n): HourAhead => {
    const kind = KINDS[letters[n] ?? "."] ?? "cloudy";
    const snow = kind === "snow" ? 0.5 : 0;
    return {
      at: new Date(start + n * HOUR).toISOString(),
      temperature: 40,
      feelsLike: 40,
      kind,
      strength: 0.5,
      cloud: 1,
      wind: 5,
      gusts: 8,
      from: 180,
      chance: kind === "cloudy" ? 5 : 80,
      rain: snow ? snow / 7 : kind === "cloudy" ? 0 : kind === "drizzle" ? 0.01 : 0.1,
      snow,
      light: true,
      ...more(n),
    };
  });
}
const now = (kind: WeatherKind, more: Partial<WeatherNow> = {}): WeatherNow => ({
  at: "2027-01-13T16:00:00.000Z",
  temperature: 40,
  feelsLike: 40,
  kind,
  strength: 0.5,
  cloud: 1,
  wind: 5,
  gusts: 8,
  from: 180,
  ...more,
});

describe("the line under the date", () => {
  it.each<[string, WeatherKind, string, string, string | null]>([
    ["rain now", "rain", "14:00", "rrrr", "Until 6 PM, 0.4 in more"],
    ["snow now", "snow", "17:00", "ssss", "Until 9 PM, 2 in more"],
    ["rain later", "cloudy", "09:00", `.....${"r".repeat(10)}`, "Rain from 2 PM, 1 in"],
    ["rain later that ends", "cloudy", "09:00", ".....rrr", "Rain from 2 to 5 PM, 0.3 in"],
    ["rain over noon", "cloudy", "09:00", "..rrr", "Rain from 11 AM to 2 PM, 0.3 in"],
    ["rain any minute", "cloudy", "09:00", "rrr", "Rain until 12 PM, 0.3 in"],
    ["on and off", "rain", "09:00", "rr...rr", "On and off until 4 PM, 0.4 in more"],
    [
      "on and off later",
      "clear",
      "09:00",
      "..rr...rr",
      "Rain on and off from 11 AM to 6 PM, 0.4 in",
    ],
    ["past midnight", "rain", "17:00", "r".repeat(10), "Past midnight, 0.7 in more"],
    ["until midnight", "rain", "17:00", "r".repeat(7), "Until midnight, 0.7 in more"],
    ["the night", "rain", "21:00", "r".repeat(12), "All night, 0.9 in more"],
    ["over before morning", "rain", "21:00", "rrrrr", "Until 2 AM, 0.5 in more"],
    ["snow that turns", "snow", "10:00", "ssssrr", "2 in more, then rain from 2 PM, 0.2 in"],
    [
      "snow later that turns",
      "cloudy",
      "08:00",
      "..ssrr",
      "Snow from 10 AM, 1 in, then rain from 12 PM, 0.2 in",
    ],
    ["rain that turns", "rain", "16:00", "rrssss", "0.2 in more, then snow from 6 PM, 2 in"],
    [
      "snow mixed with rain",
      "cloudy",
      "08:00",
      "..srsr",
      "Snow and rain from 10 AM to 2 PM, 1 in of snow and 0.2 in of rain",
    ],
    ["rain that comes back", "rain", "09:00", "....rrr", "Rain again from 1 to 4 PM, 0.3 in"],
    ["a trace that stops", "drizzle", "09:00", "ddd", "Until 12 PM, hardly any more"],
    ["a trace to come", "cloudy", "09:00", "...d", null],
    ["a dry day", "clear", "09:00", "", null],
    ["rain only tomorrow", "clear", "09:00", `${".".repeat(16)}rrrr`, null],
  ])("knows %s", (_name, kind, clock, letters, words) => {
    expect(fallWords(now(kind), hours(clock, letters), ZONE)).toBe(words);
  });

  it("gives the chance when a dry day isn't sure, and calls it snow when it is cold", () => {
    const unsure = hours("09:00", "", (n) => ({ chance: n === 4 ? 45 : 10 }));
    expect(fallWords(now("cloudy"), unsure, ZONE)).toBe("45% chance of rain");
    const cold = unsure.map((h) => ({ ...h, temperature: 30 }));
    expect(fallWords(now("cloudy"), cold, ZONE)).toBe("45% chance of snow");
    expect(wetWords(cold, ZONE)).toContain("45% chance of snow");
    // It rains already, so a chance of rain would sound wrong.
    expect(fallWords(now("rain"), unsure, ZONE)).toBeNull();
  });
  it("has nothing without hours", () => expect(todayWords(now("rain"), [], ZONE)).toBeNull());

  const wind =
    (from: number, to: number, more: Partial<HourAhead> = {}) =>
    (n: number) =>
      n >= from && n < to ? { wind: 18, gusts: 35, ...more } : {};
  it("says nothing about the wind on a calm day", () => {
    expect(gustWords(now("clear"), hours("09:00", ""), ZONE)).toBeNull();
  });
  it.each([
    ["later", now("clear"), wind(5, 40), "South wind, gusts to 35 from 2 PM"],
    ["later, for a while", now("clear"), wind(5, 8), "South wind, gusts to 35 from 2 to 5 PM"],
    [
      "now",
      now("clear", { wind: 21, gusts: 38 }),
      wind(0, 5),
      "South wind, gusts to 38 until 2 PM",
    ],
    [
      "from both sides of north",
      now("clear"),
      (n: number) => wind(5, 40, { from: n % 2 ? 350 : 10 })(n),
      "North wind, gusts to 35 from 2 PM",
    ],
  ])("knows wind %s", (_name, at, more, words) => {
    expect(gustWords(at, hours("09:00", "", more), ZONE)).toBe(words);
  });
  it("starts where the page starts when the wind turns", () => {
    const turning = hours("09:00", "", (n) => ({ wind: 22, gusts: 36, from: n < 8 ? 180 : 270 }));
    expect(gustWords(null, turning, ZONE)).toBe("South wind, gusts to 36 past midnight");
    expect(windDayWords(turning, ZONE)).toMatch(/^Wind from the south .* turning west about 5 PM/);
  });
  it("puts rain before wind", () => {
    const both = hours("09:00", "rrrrrr", wind(5, 40));
    expect(todayWords(now("rain"), both, ZONE)).toBe(
      "Until 3 PM, 0.6 in more. South wind, gusts to 35 from 2 PM",
    );
  });

  it("agrees with the page and the brief about when it falls", () => {
    const list = hours("09:00", ".....rrr", wind(5, 8));
    const day = { date: "2027-01-13", high: 44, low: 40 };
    const f = { at: list[0]?.at, hours: list, days: [day] } as unknown as Forecast;
    expect(wetWords(list, ZONE)).toBe("Rain from 2 PM to 5 PM. Dry before and after.");
    expect(briefWeather(f, Date.parse(f.at), ZONE)).toBe(
      "The forecast at 9 AM: rain from 2 PM to 5 PM. Dry before and after. South wind, gusts to 35 from 2 to 5 PM. 40°.",
    );
    expect(viewOf("rain", "today", f, null, ZONE).says).toBe(
      "Rain: 0.3 in for the rest of the day.",
    );
  });
  it("counts an hour once on the day the clocks change", () => {
    const start = Date.parse("2027-03-14T00:00:00-08:00");
    const list = hours("09:00", "").map((h, n) => ({
      ...h,
      at: new Date(start + n * HOUR).toISOString(),
      kind: n < 6 ? ("rain" as const) : h.kind,
      rain: n < 6 ? 0.1 : 0,
    }));
    // Six hours after midnight it is seven.
    expect(fallWords(now("rain"), list, ZONE)).toBe("Until 7 AM, 0.6 in more");
  });
});

describe("the direction of the wind", () => {
  const of = (...from: number[]) => windFrom(from.map((f) => ({ wind: 10, from: f })));
  it("averages as angles, so both sides of north are north", () => {
    expect(of(350, 10)).toBe(0);
    expect(pointOf(of(340, 350) as number)).toBe("north");
    expect(pointOf(359)).toBe("north");
    expect(pointOf(226)).toBe("southwest");
  });
  it("has none when it is calm or comes from everywhere", () => {
    expect(windFrom([{ wind: 2, from: 90 }])).toBeNull();
    expect(of(0, 90, 180, 270)).toBeNull();
  });
  it("counts strong wind for more", () => {
    expect(
      pointOf(
        windFrom([
          { wind: 5, from: 90 },
          { wind: 30, from: 180 },
        ]) as number,
      ),
    ).toBe("south");
  });
});

describe("the wind over a day", () => {
  it.each<[string, (n: number) => Partial<HourAhead>, string]>([
    ["calm", () => ({ wind: 2, gusts: 5 }), "Calm for the rest of the day."],
    ["steady", () => ({ wind: 9, gusts: 14 }), "Wind from the south at 9 mph."],
    [
      "gusty in the middle",
      (n) => ({ wind: n < 11 ? 15 : 8, gusts: n === 7 ? 32 : n < 11 ? 25 : 12 }),
      "Wind from the south at 13 mph, with gusts to 32 about 4 PM. Calmer after 8 PM.",
    ],
    [
      "one that turns",
      (n) => ({ wind: 12, gusts: 16, from: n < 8 ? 180 : 270 }),
      "Wind from the south at 12 mph, turning west about 5 PM.",
    ],
    [
      "one that picks up",
      (n) => ({ wind: n < 6 ? 5 : 20, gusts: n < 6 ? 9 : 36 }),
      "Wind from the south at 14 mph, with gusts to 36 about 3 PM. It picks up about 3 PM.",
    ],
  ])("is %s", (_name, more, words) => {
    expect(windDayWords(hours("09:00", "", more), ZONE)).toBe(words);
  });
});

describe("the next few hours", () => {
  const start = Date.parse("2027-01-13T13:00:00-08:00") / 1000;
  /** Each letter is a quarter: r for rain and a dot for dry. Times are the end of each, as asked. */
  const soon = (letters: string, much = 0.03) => {
    const time = Array.from({ length: 28 }, (_, n) => start + (n + 1) * 900);
    const rain = time.map((_, n) => (letters[n] === "r" ? much + (n % 2) * 0.01 : 0));
    return quarters(
      time,
      rain,
      time.map(() => 0),
    );
  };
  const say = (kind: WeatherKind | null, letters: string, hourly = "rrrrrrr") =>
    soonWords(kind && now(kind), soonSteps(soon(letters), hours("13:00", hourly)), ZONE);

  it.each<[WeatherKind | null, string, string]>([
    ["cloudy", ".....rrrrrr", "Rain starts about 2:15 PM and stops about 3:45 PM."],
    ["rain", "rrrrr", "Rain now. It stops about 2:15 PM."],
    ["rain", "r".repeat(28), "Rain now. It goes on past 5 PM."],
    ["cloudy", "rrrrr", "Rain starts any minute. It stops about 2:15 PM."],
    ["cloudy", `.........${"r".repeat(19)}`, "Rain starts about 3:15 PM and goes on past 5 PM."],
    ["cloudy", "..rr....rr", "Rain on and off from about 1:30 PM until about 3:30 PM."],
    ["rain", "....rr", "Rain starts again about 2 PM and stops about 2:30 PM."],
    ["rain", "", "It should stop soon. Nothing more falls before 5 PM."],
    ["cloudy", "", "Nothing falls before 5 PM."],
  ])("with %s now and %j", (kind, letters, words) => expect(say(kind, letters)).toBe(words));

  it("says when snow turns to rain", () => {
    expect(say("snow", "r".repeat(12), "ssrr")).toBe(
      "Snow now. It turns to rain about 3 PM and stops about 4 PM.",
    );
  });
  it("leaves the last word to the hours", () => {
    expect(say("cloudy", "rrrrrr", "")).toBe("Nothing falls before 5 PM.");
  });
  it("has no quarters where the service cuts an hour into four", () => {
    const time = Array.from({ length: 28 }, (_, n) => start + (n + 1) * 900);
    const flat = time.map((_, n): number => (n >= 4 && n < 12 ? 0.05 : 0));
    expect(quarters(time, flat, flat)).toBeUndefined();
    // One uneven hour shows that they are real.
    expect(quarters(time, flat.with(5, 0.09), flat)).toHaveLength(28);
    expect(
      quarters(
        time,
        time.map(() => 0),
        [],
      ),
    ).toHaveLength(28);
  });
  it("says how hard it falls", () => {
    expect(hardness({ rain: 0.01, snow: 0 }, 0.25)).toBe("Light rain");
    expect(hardness({ rain: 0.05, snow: 0 }, 0.25)).toBe("Moderate rain");
    expect(hardness({ rain: 0.1, snow: 0 }, 0.25)).toBe("Heavy rain");
    expect(hardness({ rain: 0.05, snow: 0.35 }, 0.25)).toBe("Heavy snow");
  });
});

describe("the card of rain, snow and wind", () => {
  const days = Array.from({ length: 7 }, (_, n) => ({
    date: `2027-01-${13 + n}`,
    kind: "cloudy",
    high: 44,
    low: 40,
    chance: 5,
    rain: 0,
    snow: 0,
    wind: 8,
    gusts: 12,
    from: 200,
  }));
  const f = (list: HourAhead[], more: object = {}) =>
    ({ at: list[0]?.at, hours: list, days, ...more }) as unknown as Forecast;
  it("opens with what comes first", () => {
    expect(opensWith(f(hours("09:00", "")), ZONE)).toEqual({ what: "rain", span: "days" });
    expect(opensWith(f(hours("09:00", "..rr")), ZONE)).toEqual({ what: "rain", span: "today" });
    expect(opensWith(f(hours("09:00", "..ss")), ZONE)).toEqual({ what: "snow", span: "today" });
    const windy = hours("09:00", "", () => ({ gusts: 40 }));
    expect(opensWith(f(windy), ZONE)).toEqual({ what: "wind", span: "today" });
  });
  it("draws nothing for a dry week", () => {
    const view = viewOf("rain", "days", f(hours("09:00", "")), null, ZONE);
    expect(view).toMatchObject({
      says: "No rain in the forecast in the next seven days.",
      columns: [],
    });
  });
  it("counts snow and rain apart, and melted snow in neither", () => {
    const list = f(hours("09:00", "ssrr"));
    expect(viewOf("snow", "today", list, null, ZONE).says).toBe(
      "Snow: 1 in for the rest of the day.",
    );
    expect(viewOf("rain", "today", list, null, ZONE).says).toBe(
      "Rain: 0.2 in for the rest of the day.",
    );
  });
  it("has the wind in words on every bar", () => {
    const [first] = viewOf("wind", "days", f(hours("09:00", "")), null, ZONE).columns;
    expect(first).toMatchObject({ says: "from the south at 8 mph, gusts 12", value: 8, over: 12 });
  });
});
