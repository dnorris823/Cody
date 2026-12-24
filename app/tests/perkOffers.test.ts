// Perks on offer for a day, a week or a month (issue 138).
// Invented people and perks. No real family data in this repository.

import { beforeEach, describe, expect, it } from "vitest";
import { addDays, localDate, localMidnight } from "../server/dates.ts";
import {
  buyPerk,
  createPerk,
  endsLabel,
  listPerks,
  newPerksMessage,
  offerPerks,
  offerWindow,
  perkLibrary,
  pointsPace,
} from "../server/perks.ts";
import * as repo from "../server/repo.ts";
import type { HistoryEntry, LibraryPerk, Perk } from "../shared/types.ts";
import { makeApp, showPoints } from "./helpers.ts";

const tz = "America/Los_Angeles";

let t: ReturnType<typeof makeApp>;
let alex: repo.Actor;
beforeEach(() => {
  t = makeApp();
  showPoints(t.db, t.alex, t.sam);
  alex = { userId: t.alex.id, via: "app" };
});

/** An instant `minutes` after midnight starts on `ymd` in the family's timezone. */
const at = (ymd: string, minutes: number) =>
  new Date(localMidnight(ymd, tz).getTime() + minutes * 60_000);

const titles = (perks: Perk[]) => perks.map((p) => p.title);
const offerRows = () =>
  (t.db.prepare("SELECT COUNT(*) AS n FROM perk_offers").get() as { n: number }).n;
const perkRows = () => (t.db.prepare("SELECT COUNT(*) AS n FROM perks").get() as { n: number }).n;

function earn(userId: number, amount: number, when = new Date()) {
  t.db
    .prepare("INSERT INTO points (user_id, amount, reason, created_at) VALUES (?, ?, 'bounty', ?)")
    .run(userId, amount, when.toISOString());
}

describe("offer windows", () => {
  it("ends a day offer today", () => {
    expect(offerWindow("day", "2026-12-07")).toEqual({
      startsOn: "2026-12-07",
      endsOn: "2026-12-07",
    });
  });

  it("ends a week offer on Sunday, whichever day it starts", () => {
    expect(offerWindow("week", "2026-12-07").endsOn).toBe("2026-12-13"); // Monday
    expect(offerWindow("week", "2026-12-10").endsOn).toBe("2026-12-13"); // Thursday
    expect(offerWindow("week", "2026-12-13").endsOn).toBe("2026-12-13"); // Sunday
    // A week that crosses a month and a year end.
    expect(offerWindow("week", "2026-12-30").endsOn).toBe("2027-01-03");
  });

  it("ends a month offer on the last day of the calendar month", () => {
    expect(offerWindow("month", "2026-12-07").endsOn).toBe("2026-12-31");
    expect(offerWindow("month", "2027-02-01").endsOn).toBe("2027-02-28");
    expect(offerWindow("month", "2028-02-15").endsOn).toBe("2028-02-29");
    expect(offerWindow("month", "2027-04-30").endsOn).toBe("2027-04-30");
  });

  it("says when an offer ends", () => {
    expect(endsLabel("2026-12-07", "2026-12-07")).toBe("Today only");
    expect(endsLabel("2026-12-13", "2026-12-07")).toBe("Until Sunday");
    expect(endsLabel("2026-12-31", "2026-12-07")).toBe("Until Dec 31");
  });
});

describe("the store", () => {
  it("lists standing perks and offers on sale today, and marks when each offer ends", () => {
    createPerk(t.db, alex, { title: "Pick the movie", price: 20 });
    const monday = at("2026-12-07", 9 * 60);
    offerPerks(
      t.db,
      alex,
      tz,
      { span: "week", items: [{ perkId: null, title: "Choose dinner", price: 40 }] },
      monday,
    );
    offerPerks(
      t.db,
      alex,
      tz,
      { span: "day", items: [{ perkId: null, title: "Stay up late", price: 10 }] },
      monday,
    );
    const store = listPerks(t.db, tz, monday);
    expect(store.map((p) => [p.title, p.standing, p.ends])).toEqual([
      ["Stay up late", false, "Today only"],
      ["Pick the movie", true, null],
      ["Choose dinner", false, "Until Sunday"],
    ]);
  });

  it("drops a week offer at midnight after Sunday, across the end of daylight saving", () => {
    // Daylight saving ends in Los Angeles at 2 a.m. on Sunday, November 1, 2026.
    offerPerks(
      t.db,
      alex,
      tz,
      { span: "week", items: [{ perkId: null, title: "Choose dinner", price: 40 }] },
      at("2026-10-28", 12 * 60),
    );
    expect(titles(listPerks(t.db, tz, at("2026-11-02", -1)))).toEqual(["Choose dinner"]);
    expect(listPerks(t.db, tz, at("2026-11-02", -1))[0]?.ends).toBe("Today only");
    expect(listPerks(t.db, tz, at("2026-11-02", 1))).toEqual([]);
    // Nothing deleted the row. It stays as history.
    expect(offerRows()).toBe(1);
  });

  it("drops a day offer at midnight on the day daylight saving starts", () => {
    // Daylight saving starts in Los Angeles at 2 a.m. on Sunday, March 14, 2027.
    offerPerks(
      t.db,
      alex,
      tz,
      { span: "day", items: [{ perkId: null, title: "Stay up late", price: 10 }] },
      at("2027-03-14", 60),
    );
    expect(titles(listPerks(t.db, tz, at("2027-03-15", -1)))).toEqual(["Stay up late"]);
    expect(listPerks(t.db, tz, at("2027-03-15", 1))).toEqual([]);
  });

  it("drops a month offer at the month end, in the family's timezone", () => {
    offerPerks(
      t.db,
      alex,
      tz,
      { span: "month", items: [{ perkId: null, title: "Go to the zoo", price: 200 }] },
      at("2027-01-30", 60),
    );
    expect(listPerks(t.db, tz, at("2027-01-30", 60))[0]?.ends).toBe("Until Sunday");
    // 11:59 p.m. on January 31 in Los Angeles is already February 1 in UTC.
    expect(titles(listPerks(t.db, tz, at("2027-02-01", -1)))).toEqual(["Go to the zoo"]);
    expect(listPerks(t.db, tz, at("2027-02-01", 1))).toEqual([]);
  });

  it("won't sell an offer after it ends", () => {
    earn(t.alex.id, 100);
    const offer = offerPerks(
      t.db,
      alex,
      tz,
      { span: "day", items: [{ perkId: null, title: "Stay up late", price: 10 }] },
      at("2026-12-07", 9 * 60),
    );
    const perkId = offer.perks[0]?.id as number;
    expect(() => buyPerk(t.db, alex, perkId, tz, at("2026-12-08", 9 * 60))).toThrow(
      '"Stay up late" isn\'t on sale any more.',
    );
    expect(buyPerk(t.db, alex, perkId, tz, at("2026-12-07", 20 * 60)).price).toBe(10);
  });
});

describe("saving an offer", () => {
  it("adds new perks as offers, with a history entry each", async () => {
    const res = await t.request(t.alex, "/api/perks/offers", "POST", {
      span: "week",
      fromCody: true,
      items: [
        { perkId: null, title: "Choose dinner", price: 40 },
        { perkId: null, title: "Skip the dishes", price: 30 },
      ],
    });
    expect(res.status).toBe(201);
    const store = await t.json<Perk[]>(t.request(t.alex, "/api/perks"));
    expect(store.map((p) => [p.title, p.standing])).toEqual([
      ["Skip the dishes", false],
      ["Choose dinner", false],
    ]);
    const [latest, before] = repo.listHistory(t.db, 2);
    expect(latest).toMatchObject({
      via: "cody",
      actorId: t.alex.id,
      entity: "offer",
      summary: 'Added the perk "Skip the dishes" for 30 points, on sale this week',
    });
    expect(before).toMatchObject({ via: "cody", entity: "offer" });
  });

  it("reuses a library perk whose title matches, so the library holds no duplicates", async () => {
    const day = (title: string, price: number) =>
      t.request(t.alex, "/api/perks/offers", "POST", {
        span: "day",
        items: [{ perkId: null, title, price }],
      });
    await day("Pick the movie", 20);
    await day("pick the MOVIE!", 25);
    const library = await t.json<LibraryPerk[]>(t.request(t.alex, "/api/perks/library"));
    expect(library.map((p) => [p.title, p.price])).toEqual([["Pick the movie", 25]]);
    expect(perkRows()).toBe(1);
    expect(offerRows()).toBe(2);
    // The reprice is an ordinary edit, recorded on its own.
    const summaries = repo.listHistory(t.db, 3).map((h) => h.summary);
    expect(summaries).toEqual([
      'Put "Pick the movie" on sale today for 25 points',
      '"Pick the movie" costs 25 points now',
      'Added the perk "Pick the movie" for 20 points, on sale today',
    ]);
  });

  it("renames a perk named by id", async () => {
    const [dinner] = offerPerks(t.db, alex, tz, {
      span: "day",
      items: [{ perkId: null, title: "Choose dinner", price: 40 }],
    }).perks;
    offerPerks(t.db, alex, tz, {
      span: "week",
      items: [{ perkId: dinner?.id ?? 0, title: "Choose Friday dinner", price: 40 }],
    });
    expect(perkLibrary(t.db, tz).map((p) => p.title)).toEqual(["Choose Friday dinner"]);
  });

  it("reuses a perk by id, and leaves a standing perk without an offer", async () => {
    const movie = createPerk(t.db, alex, { title: "Pick the movie", price: 20 });
    await t.request(t.alex, "/api/perks/offers", "POST", {
      span: "month",
      items: [{ perkId: movie.id, title: "Pick the movie", price: 20 }],
    });
    expect(offerRows()).toBe(0);
  });

  it("saves none of the set when the guard refuses one title, and names it by number", async () => {
    const res = await t.request(t.alex, "/api/perks/offers", "POST", {
      span: "week",
      items: [
        { perkId: null, title: "Choose dinner", price: 40 },
        { perkId: null, title: "Card 4111 1111 1111 1111", price: 30 },
      ],
    });
    expect(res.status).toBe(422);
    const { error } = (await res.json()) as { error: string };
    expect(error).toMatch(/Perk 2/);
    expect(error).not.toContain("4111");
    expect(perkRows()).toBe(0);
    expect(offerRows()).toBe(0);
  });

  it("refuses an empty set and a bad window", async () => {
    const empty = await t.request(t.alex, "/api/perks/offers", "POST", { span: "week", items: [] });
    expect(empty.status).toBe(400);
    const bad = await t.request(t.alex, "/api/perks/offers", "POST", {
      span: "year",
      items: [{ perkId: null, title: "Nap", price: 1 }],
    });
    expect(bad.status).toBe(400);
  });

  it("tells the rest of the family once, unless they turned it off", async () => {
    const pat = repo.createUser(t.db, { userId: null, via: "system" }, { name: "Pat" });
    showPoints(t.db, pat);
    for (const user of [t.alex, t.sam, pat]) {
      t.db
        .prepare(
          "INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, created_at) VALUES (?, ?, 'k', 'a', ?)",
        )
        .run(user.id, `https://push.example.com/${user.name}`, new Date().toISOString());
    }
    repo.setSetting(t.db, alex, { userId: null }, "notifyOnNewPerks", true);
    repo.setSetting(t.db, alex, { userId: pat.id }, "notifyOnNewPerks", false);
    await t.request(t.alex, "/api/perks/offers", "POST", {
      span: "week",
      items: [
        { perkId: null, title: "Pick the movie", price: 30 },
        { perkId: null, title: "Choose dinner", price: 40 },
        { perkId: null, title: "Skip the dishes", price: 30 },
        { perkId: null, title: "Go to the park", price: 50 },
      ],
    });
    await t.settle();
    expect(t.notifier.sent).toEqual([
      {
        endpoint: "https://push.example.com/Sam",
        message: expect.objectContaining({
          title: "New perks this week",
          body: "Pick the movie, and 3 more.",
          url: "/perks",
        }),
      },
    ]);
  });

  it("words the push for one perk", () => {
    expect(newPerksMessage("day", ["Stay up late"])).toEqual({
      title: "New perks today",
      body: "Stay up late.",
    });
  });
});

describe("undoing an offer", () => {
  const history = () => t.json<HistoryEntry[]>(t.request(t.alex, "/api/history"));
  const undo = (entry: HistoryEntry) => t.request(t.alex, `/api/history/${entry.id}/undo`, "POST");
  const offer = (items: Array<{ perkId: number | null; title: string; price: number }>) =>
    t.request(t.alex, "/api/perks/offers", "POST", { span: "week", items });

  it("takes the offer off sale and removes a perk it made that nobody bought", async () => {
    await offer([{ perkId: null, title: "Choose dinner", price: 40 }]);
    const [entry] = await history();
    expect(entry?.undoable).toBe(true);
    expect((await undo(entry as HistoryEntry)).status).toBe(200);
    expect(offerRows()).toBe(0);
    expect(perkRows()).toBe(0);
    expect((await history())[0]?.summary).toBe(
      'Undid: Added the perk "Choose dinner" for 40 points, on sale this week',
    );
  });

  it("keeps a reused perk in the library", async () => {
    await offer([{ perkId: null, title: "Choose dinner", price: 40 }]);
    const first = (await history())[0] as HistoryEntry;
    t.db.prepare("UPDATE perk_offers SET ends_on = '2000-01-01', starts_on = '2000-01-01'").run();
    await offer([{ perkId: null, title: "Choose dinner", price: 40 }]);
    await undo((await history())[0] as HistoryEntry);
    expect(perkRows()).toBe(1);
    expect(offerRows()).toBe(1);
    // The first offer still undoes, and now the perk has no other offer.
    await undo(first);
    expect(perkRows()).toBe(0);
  });

  it("keeps a perk someone bought, and still refunds the purchase on its own", async () => {
    earn(t.alex.id, 50);
    await offer([{ perkId: null, title: "Choose dinner", price: 40 }]);
    const offered = (await history())[0] as HistoryEntry;
    const [perk] = await t.json<Perk[]>(t.request(t.alex, "/api/perks"));
    await t.request(t.alex, `/api/perks/${perk?.id}/buy`, "POST");
    await undo(offered);
    expect(perkRows()).toBe(1);
    expect(offerRows()).toBe(0);
    const purchase = (await history()).find((h) => h.entity === "purchase") as HistoryEntry;
    await undo(purchase);
    expect(repo.points(t.db, t.alex.id).balances.find((b) => b.userId === t.alex.id)?.points).toBe(
      50,
    );
  });
});

describe("past perks", () => {
  it("lists every perk not retired, with how often it was bought", async () => {
    earn(t.alex.id, 100);
    const movie = createPerk(t.db, alex, { title: "Pick the movie", price: 20 });
    offerPerks(t.db, alex, tz, {
      span: "day",
      items: [{ perkId: null, title: "Choose dinner", price: 40 }],
    });
    const nap = createPerk(t.db, alex, { title: "Nap", price: 5 });
    await t.request(t.alex, `/api/perks/${nap.id}`, "DELETE");
    buyPerk(t.db, alex, movie.id, tz);
    buyPerk(t.db, alex, movie.id, tz);

    const library = perkLibrary(t.db, tz);
    expect(library.map((p) => [p.title, p.timesBought, p.standing, p.onSale])).toEqual([
      ["Pick the movie", 2, true, true],
      ["Choose dinner", 0, false, true],
    ]);
    expect(library[1]?.lastOfferedOn).toBe(localDate(new Date(), tz));
  });

  it("offers a past perk again by hand, at its own title and price", async () => {
    offerPerks(
      t.db,
      alex,
      tz,
      { span: "day", items: [{ perkId: null, title: "Choose dinner", price: 40 }] },
      new Date(Date.now() - 3 * 86_400_000),
    );
    const [dinner] = perkLibrary(t.db, tz);
    expect(dinner?.onSale).toBe(false);
    const res = await t.request(t.sam, `/api/perks/${dinner?.id}/offer`, "POST", {
      span: "month",
    });
    expect(res.status).toBe(201);
    const store = await t.json<Perk[]>(t.request(t.alex, "/api/perks"));
    expect(store.map((p) => [p.title, p.price])).toEqual([["Choose dinner", 40]]);
    expect(repo.listHistory(t.db, 1)[0]).toMatchObject({
      via: "app",
      actorId: t.sam.id,
      summary: 'Put "Choose dinner" on sale this month for 40 points',
    });
  });

  it("won't offer a retired perk", async () => {
    const nap = createPerk(t.db, alex, { title: "Nap", price: 5 });
    await t.request(t.alex, `/api/perks/${nap.id}`, "DELETE");
    const res = await t.request(t.alex, `/api/perks/${nap.id}/offer`, "POST", { span: "day" });
    expect(res.status).toBe(404);
  });
});

describe("points pace", () => {
  it("averages each person's points per day over the last 4 weeks", () => {
    const now = at("2026-12-07", 12 * 60);
    earn(t.alex.id, 56, at(addDays("2026-12-07", -10), 0));
    earn(t.alex.id, 500, at(addDays("2026-12-07", -40), 0)); // too old to count
    earn(t.sam.id, 28, at(addDays("2026-12-07", -1), 0));
    const pace = pointsPace(t.db, tz, now);
    expect(pace.people.map((p) => [p.name, p.perDay, p.balance])).toEqual([
      ["Alex", 2, 556],
      ["Sam", 1, 28],
    ]);
    expect(pace.averagePerDay).toBe(1.5);
    expect(pace.priceGuide).toEqual({
      day: { low: 2, high: 2 },
      week: { low: 5, high: 8 },
      month: { low: 11, high: 21 },
    });
  });

  it("never prices below 1 point for a family that hasn't earned yet", () => {
    expect(pointsPace(t.db, tz).priceGuide.day).toEqual({ low: 1, high: 1 });
  });
});

describe("the perk settings", () => {
  it("takes a whole number for the spending limit", async () => {
    const put = (value: unknown) =>
      t.request(t.alex, "/api/settings/perkSpendLimit", "PUT", { scope: "family", value });
    expect((await put(15)).status).toBe(200);
    expect((await put(2.5)).status).toBe(400);
    expect((await put(-1)).status).toBe(400);
    expect((await put("15")).status).toBe(400);
  });
});
