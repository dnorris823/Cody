// "Tell me about snow". Invented forecasts only.

import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";
import { type Db, MIGRATIONS, migrate } from "../server/db.ts";
import { saveSubscription } from "../server/push.ts";
import * as repo from "../server/repo.ts";
import { tick } from "../server/scheduler.ts";
import { sendSnowAlerts, snowAlertsJob } from "../server/snowAlerts.ts";
import { setTown } from "../server/weather.ts";
import type { Forecast, HourAhead } from "../shared/forecast.ts";
import type { User } from "../shared/types.ts";
import { makeApp } from "./helpers.ts";

const ZONE = "America/Los_Angeles";
const HOUR = 3_600_000;
let t: ReturnType<typeof makeApp>;
/** What the forecast has: inches and degrees for each hour somebody names, by local time. */
let sky: { snow: [from: string, to: string, inches: number][]; cold: number; age: number };

const phone = (user: User) =>
  saveSubscription(t.db, user.id, {
    endpoint: `https://push.example/${user.name}`,
    keys: { p256dh: "x", auth: "y" },
  });
const local = (time: string, offset = "-08:00") => new Date(`${time}:00${offset}`);
const weather = {
  forecast: async (_town: unknown, _zone: string, at = 0): Promise<Forecast> => {
    const first = Math.floor(at / HOUR) * HOUR;
    const hours = Array.from({ length: 72 }, (_, n) => {
      const when = first + n * HOUR;
      const falls = sky.snow.find(
        ([from, to]) => when >= local(from).getTime() && when < local(to).getTime(),
      );
      return {
        at: new Date(when).toISOString(),
        temperature: sky.cold,
        kind: falls ? "snow" : "cloudy",
        snow: falls?.[2] ?? 0,
        rain: 0,
      } as HourAhead;
    });
    return { at: new Date(at - sky.age).toISOString(), hours, days: [] };
  },
};
const look = (time: string) => sendSnowAlerts(t.db, t.notifier, weather, ZONE, local(time));
const sent = () => t.notifier.sent.map((s) => `${s.message.title}. ${s.message.body}`);

beforeEach(() => {
  t = makeApp();
  phone(t.alex);
  phone(t.sam);
  setTown(
    t.db,
    { userId: t.sam.id, via: "app" },
    { name: "Fernhollow", region: "Oregon", latitude: 12.34, longitude: -65.44 },
  );
  sky = { snow: [["2027-01-13T22:00", "2027-01-14T02:00", 0.5]], cold: 27, age: 0 };
});

describe("the notification about snow", () => {
  it("comes the evening before, once, and only to who has it on", async () => {
    // At noon it isn't time yet.
    await look("2027-01-13T12:00");
    expect(sent()).toEqual([]);
    await look("2027-01-13T18:00");
    await look("2027-01-13T19:00");
    expect(sent()).toEqual(["Snow tonight, about 2 in. Down to 27°. It starts about 10 PM."]);
    // The first person is on by default, and nobody else.
    expect(t.notifier.sent[0]?.endpoint).toContain("Alex");
    expect(t.notifier.sent[0]?.message.url).toBe("/weather");
    expect(sent().join()).not.toMatch(/Fernhollow|Oregon/);
  });

  it("needs both the snow and the frost, in the same day or night", async () => {
    sky.cold = 32;
    await look("2027-01-13T18:00");
    sky.cold = 27;
    sky.snow = [["2027-01-13T22:00", "2027-01-14T00:00", 0.2]];
    await look("2027-01-13T19:00");
    expect(sent()).toEqual([]);
  });

  it("tells about tomorrow, and tomorrow night", async () => {
    sky.snow = [["2027-01-14T09:00", "2027-01-14T13:00", 0.7]];
    await look("2027-01-13T18:00");
    sky.snow = [["2027-01-15T19:00", "2027-01-15T22:00", 0.4]];
    await look("2027-01-14T18:00");
    expect(sent()).toEqual([
      "Snow tomorrow, about 3 in. Down to 27°. It starts about 9 AM.",
      "Snow tomorrow night, about 1 in. Down to 27°. It starts about 7 PM.",
    ]);
  });

  it("comes the same day when the forecast changes, but not at night", async () => {
    sky.snow = [];
    await look("2027-01-13T18:00");
    sky.snow = [["2027-01-14T04:00", "2027-01-14T12:00", 0.3]];
    await look("2027-01-13T22:00");
    await look("2027-01-14T06:00");
    expect(sent()).toEqual([]);
    await look("2027-01-14T07:00");
    expect(sent()).toEqual([
      "Snow today, about 2 in more. Down to 27°. It goes on until about 12 PM.",
    ]);
  });

  it("doesn't come again when the snow moves, goes away or comes back", async () => {
    await look("2027-01-13T18:00");
    sky.snow = [];
    await look("2027-01-13T19:00");
    sky.snow = [["2027-01-14T01:00", "2027-01-14T15:00", 0.5]];
    await look("2027-01-13T20:00");
    // It goes on for longer than it looked at first.
    sky.snow = [["2027-01-14T01:00", "2027-01-15T04:00", 0.5]];
    await look("2027-01-14T09:00");
    await look("2027-01-14T18:00");
    expect(sent()).toHaveLength(1);
    // Two days later it is other snow.
    sky.snow = [["2027-01-17T01:00", "2027-01-17T05:00", 0.5]];
    await look("2027-01-16T18:00");
    expect(sent()).toHaveLength(2);
  });

  it("doesn't come with an old forecast, or without a town", async () => {
    sky.age = 3 * HOUR;
    await look("2027-01-13T18:00");
    sky.age = 0;
    setTown(t.db, { userId: t.sam.id, via: "app" }, null);
    await look("2027-01-13T19:00");
    expect(sent()).toEqual([]);
  });

  it("waits for a phone that takes notifications", async () => {
    repo.setSetting(
      t.db,
      { userId: t.sam.id, via: "app" },
      { userId: t.sam.id },
      "notifyOnSnow",
      true,
    );
    t.db.prepare("DELETE FROM push_subscriptions WHERE user_id = ?").run(t.sam.id);
    await look("2027-01-13T18:00");
    phone(t.sam);
    await look("2027-01-13T19:00");
    expect(t.notifier.sent.map((s) => s.endpoint.split("/").at(-1))).toEqual(["Alex", "Sam"]);
  });

  it("runs once after a restart, also on the day the clocks change", async () => {
    const run = (at: Date) =>
      // A new job each time, as after a restart. Only the database remembers.
      tick([snowAlertsJob(t.db, t.notifier, weather)], { db: t.db, now: at, timezone: ZONE });
    // The clocks go forward at 2 AM on March 14.
    sky.snow = [["2027-03-14T01:00", "2027-03-14T06:00", 0.4]];
    await run(local("2027-03-13T16:50"));
    expect(await run(local("2027-03-13T17:50"))).toEqual(["snow"]);
    // Ten minutes later it is six, which doesn't wait for the hour to be over.
    await run(local("2027-03-13T18:00"));
    await run(local("2027-03-13T18:15"));
    await run(local("2027-03-13T19:30"));
    await run(local("2027-03-14T09:00", "-07:00"));
    expect(sent()).toEqual(["Snow tonight, about 2 in. Down to 27°. It starts about 1 AM."]);
  });

  it("adds its table to an old database, and changes nothing else in it", () => {
    const db = new DatabaseSync(":memory:") as Db;
    const own = MIGRATIONS.findIndex((m) => String(m).includes("CREATE TABLE snow_alerts"));
    migrate(db, own);
    const before = db.prepare("SELECT name, sql FROM sqlite_schema").all();
    migrate(db, own + 1);
    const after = db.prepare("SELECT name, sql FROM sqlite_schema").all();
    expect(
      after.filter((row) => !before.some((b) => b.name === row.name)).map((r) => r.name),
    ).toEqual(["snow_alerts", "snow_alerts_user"]);
    for (const row of before) expect(after).toContainEqual(row);
  });
});
