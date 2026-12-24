import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";
import { addDays, localDate } from "../server/dates.ts";
import { MIGRATIONS, migrate } from "../server/db.ts";
import { balanceOf, buyPerk, createPerk, ownedPerks } from "../server/perks.ts";
import * as repo from "../server/repo.ts";
import type { Chore, HistoryEntry, OwnedPerk, Perk, Points, Purchase } from "../shared/types.ts";
import { makeApp, showPoints } from "./helpers.ts";

const tz = "America/Los_Angeles";

let t: ReturnType<typeof makeApp>;
beforeEach(() => {
  t = makeApp();
  showPoints(t.db, t.alex, t.sam);
});

type Person = typeof t.alex;

const perks = () => t.json<Perk[]>(t.request(t.alex, "/api/perks"));
const history = () => t.json<HistoryEntry[]>(t.request(t.alex, "/api/history"));
const latest = async () => (await history())[0] as HistoryEntry;
const undoLatest = async () =>
  t.request(t.alex, `/api/history/${(await latest()).id}/undo`, "POST");
const balance = async (user: Person) =>
  (await t.json<Points>(t.request(user, "/api/points"))).balances.find((b) => b.userId === user.id)
    ?.points ?? 0;

const addPerk = (title: string, price: number) =>
  t.json<Perk>(t.request(t.alex, "/api/perks", "POST", { title, price }));
const buy = (user: Person, perk: Perk) => t.request(user, `/api/perks/${perk.id}/buy`, "POST");

/** Give someone points the way the app does: a row an invented completion earned. */
function earn(user: Person, amount: number) {
  t.db
    .prepare("INSERT INTO points (user_id, amount, reason, created_at) VALUES (?, ?, 'bounty', ?)")
    .run(user.id, amount, new Date().toISOString());
}

describe("the perk list", () => {
  it("adds, edits and retires perks, each with history", async () => {
    const movie = await addPerk("Pick the movie", 20);
    await addPerk("Choose takeout", 50);
    await addPerk("Skip dishes for a night", 30);
    expect((await perks()).map((p) => p.title)).toEqual([
      "Pick the movie",
      "Skip dishes for a night",
      "Choose takeout",
    ]);

    await t.request(t.sam, `/api/perks/${movie.id}`, "PATCH", { price: 25 });
    expect((await latest()).summary).toBe('"Pick the movie" costs 25 points now');
    await t.request(t.sam, `/api/perks/${movie.id}`, "PATCH", { title: "Pick the film" });
    expect((await latest()).summary).toBe('Renamed the perk "Pick the movie" to "Pick the film"');

    expect((await t.request(t.sam, `/api/perks/${movie.id}`, "DELETE")).status).toBe(204);
    expect((await latest()).summary).toBe('Retired the perk "Pick the film"');
    expect((await perks()).map((p) => p.title)).not.toContain("Pick the film");

    const summaries = (await history()).map((h) => h.summary);
    expect(summaries).toContain('Added the perk "Pick the movie" for 20 points');
  });

  it("puts each perk change back with undo", async () => {
    const movie = await addPerk("Pick the movie", 20);
    await t.request(t.alex, `/api/perks/${movie.id}`, "PATCH", { price: 40 });
    await undoLatest();
    expect((await perks())[0]?.price).toBe(20);

    await t.request(t.alex, `/api/perks/${movie.id}`, "DELETE");
    expect(await perks()).toEqual([]);
    await undoLatest();
    expect((await perks()).map((p) => p.title)).toEqual(["Pick the movie"]);
    expect((await latest()).summary).toBe('Undid: Retired the perk "Pick the movie"');
  });

  it("runs titles through the never-store guard", async () => {
    const res = await t.request(t.alex, "/api/perks", "POST", {
      title: "password: hunter2hunter2",
      price: 10,
    });
    expect(res.status).toBe(422);
    expect(await perks()).toEqual([]);
  });

  it("refuses a price that isn't a whole number above 0", async () => {
    for (const price of [0, -5, 2.5]) {
      const res = await t.request(t.alex, "/api/perks", "POST", { title: "Nap", price });
      expect(res.status).toBe(400);
    }
  });
});

describe("buying a perk", () => {
  it("spends points and records who bought what", async () => {
    earn(t.alex, 25);
    const movie = await addPerk("Pick the movie", 20);
    const res = await buy(t.alex, movie);
    expect(res.status).toBe(201);
    const purchase = (await res.json()) as Purchase;
    expect(purchase).toMatchObject({ perkTitle: "Pick the movie", price: 20, balance: 5 });
    expect(await balance(t.alex)).toBe(5);
    expect((await latest()).summary).toBe('Alex bought "Pick the movie" for 20 points');
    const mine = await t.json<Points>(t.request(t.alex, "/api/points"));
    expect(mine.recent[0]).toMatchObject({
      amount: -20,
      reason: "perk",
      perkTitle: "Pick the movie",
      choreTitle: null,
    });
  });

  it("won't spend more than the balance", async () => {
    earn(t.alex, 19);
    const movie = await addPerk("Pick the movie", 20);
    const res = await buy(t.alex, movie);
    expect(res.status).toBe(409);
    expect(((await res.json()) as { error: string }).error).toBe(
      '"Pick the movie" costs 20 points. You have 19 points.',
    );
    expect(await balance(t.alex)).toBe(19);
  });

  it("lets only one of two quick taps through when the balance covers one", async () => {
    earn(t.alex, 30);
    const movie = await addPerk("Pick the movie", 20);
    const results = await Promise.all([buy(t.alex, movie), buy(t.alex, movie)]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await balance(t.alex)).toBe(10);
  });

  it("rolls back the whole purchase when the history entry fails", () => {
    earn(t.alex, 30);
    const actor: repo.Actor = { userId: t.alex.id, via: "app" };
    const movie = createPerk(t.db, actor, { title: "Pick the movie", price: 20 });
    // Make the history insert fail, as a full disk or a bug would.
    t.db.exec(
      "CREATE TRIGGER no_history BEFORE INSERT ON history BEGIN SELECT RAISE(ABORT, 'no'); END",
    );
    expect(() => buyPerk(t.db, actor, movie.id, tz)).toThrow();
    t.db.exec("DROP TRIGGER no_history");
    expect(balanceOf(t.db, t.alex.id)).toBe(30);
  });

  it("won't let Cody or the system buy for nobody", () => {
    const movie = createPerk(t.db, { userId: t.alex.id, via: "app" }, { title: "Nap", price: 1 });
    expect(() => buyPerk(t.db, { userId: null, via: "system" }, movie.id, tz)).toThrow(
      "Only a person can buy a perk.",
    );
  });

  it("won't sell a retired perk", async () => {
    earn(t.alex, 50);
    const movie = await addPerk("Pick the movie", 20);
    await t.request(t.alex, `/api/perks/${movie.id}`, "DELETE");
    expect((await buy(t.alex, movie)).status).toBe(404);
    expect(await balance(t.alex)).toBe(50);
  });

  it("charges the price at the time of purchase", async () => {
    earn(t.alex, 50);
    const movie = await addPerk("Pick the movie", 20);
    await buy(t.alex, movie);
    await t.request(t.sam, `/api/perks/${movie.id}`, "PATCH", { price: 45 });
    expect(await balance(t.alex)).toBe(30);
  });

  it("refunds the points when the purchase is undone", async () => {
    earn(t.alex, 25);
    const movie = await addPerk("Pick the movie", 20);
    await buy(t.alex, movie);
    expect((await undoLatest()).status).toBe(200);
    expect(await balance(t.alex)).toBe(25);
    const [undoEntry, original] = await history();
    expect(undoEntry?.summary).toBe('Undid: Alex bought "Pick the movie" for 20 points');
    expect(original?.undone).toBe(true);
  });

  it("undoes each purchase on its own, even after the perk changed", async () => {
    earn(t.alex, 50);
    const movie = await addPerk("Pick the movie", 20);
    await buy(t.alex, movie);
    const first = await latest();
    await buy(t.alex, movie);
    await t.request(t.alex, `/api/perks/${movie.id}`, "PATCH", { price: 5 });
    const entry = (await history()).find((h) => h.id === first.id);
    expect(entry?.undoable).toBe(true);
    expect((await t.request(t.sam, `/api/history/${first.id}/undo`, "POST")).status).toBe(200);
    expect(await balance(t.alex)).toBe(30);
  });

  it("tells the rest of the family, unless they turned it off", async () => {
    const pat = repo.createUser(t.db, { userId: null, via: "system" }, { name: "Pat" });
    showPoints(t.db, pat);
    for (const user of [t.alex, t.sam, pat]) {
      t.db
        .prepare(
          "INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, created_at) VALUES (?, ?, 'k', 'a', ?)",
        )
        .run(user.id, `https://push.example.com/${user.name}`, new Date().toISOString());
    }
    repo.setSetting(
      t.db,
      { userId: t.alex.id, via: "app" },
      { userId: null },
      "notifyOnPerkBought",
      true,
    );
    repo.setSetting(
      t.db,
      { userId: pat.id, via: "app" },
      { userId: pat.id },
      "notifyOnPerkBought",
      false,
    );
    earn(t.alex, 20);
    await buy(t.alex, await addPerk("Pick the movie", 20));
    await t.settle();
    expect(t.notifier.sent).toEqual([
      {
        endpoint: "https://push.example.com/Sam",
        message: expect.objectContaining({ title: "Alex bought: Pick the movie", url: "/perks" }),
      },
    ]);
  });
});

describe("spending and bounties", () => {
  it("never changes whether a chore already paid this window", async () => {
    const chore = await t.json<Chore>(
      t.request(t.alex, "/api/chores", "POST", {
        title: "Dishes",
        areaId: null,
        assigneeId: t.sam.id,
        cadence: "daily",
      }),
    );
    // Sam's chore, overdue 5 days, so Alex's rescue pays 2 for effort and 5 for the wait.
    const createdAt = `${addDays(localDate(new Date(), tz), -5)}T20:00:00Z`;
    t.db.prepare("UPDATE chores SET created_at = ? WHERE id = ?").run(createdAt, chore.id);
    await t.request(t.alex, `/api/chores/${chore.id}/done`, "POST");
    expect(await balance(t.alex)).toBe(7);

    const bountyNow = async () =>
      (await t.json<Chore[]>(t.request(t.alex, "/api/chores"))).find((c) => c.id === chore.id)
        ?.points.now;
    expect(await bountyNow()).toBe(0);

    // A purchase is a newer points row, but not tied to a completion.
    await buy(t.alex, await addPerk("Pick the movie", 5));
    expect(await bountyNow()).toBe(0);
    await t.request(t.alex, `/api/chores/${chore.id}/done`, "POST");
    expect(await balance(t.alex)).toBe(2);

    // Undoing the purchase leaves the chore's window paid too.
    const purchase = (await history()).find((h) => h.entity === "purchase") as HistoryEntry;
    await t.request(t.alex, `/api/history/${purchase.id}/undo`, "POST");
    expect(await bountyNow()).toBe(0);
    expect(await balance(t.alex)).toBe(7);
  });

  it("goes below zero if the points spent were earned by a completion later undone", async () => {
    const chore = await t.json<Chore>(
      t.request(t.alex, "/api/chores", "POST", {
        title: "Gutters",
        areaId: null,
        assigneeId: t.sam.id,
        cadence: "once",
      }),
    );
    const createdAt = `${addDays(localDate(new Date(), tz), -9)}T20:00:00Z`;
    t.db.prepare("UPDATE chores SET created_at = ? WHERE id = ?").run(createdAt, chore.id);
    await t.request(t.alex, `/api/chores/${chore.id}/done`, "POST");
    const completion = await latest();
    // Sam's chore, 9 days overdue: 2 for effort and 5 for Alex's rescue.
    const movie = await addPerk("Pick the movie", 7);
    await buy(t.alex, movie);
    expect(await balance(t.alex)).toBe(0);

    // The completion was a mistake. Undo takes its points back anyway.
    await t.request(t.alex, `/api/history/${completion.id}/undo`, "POST");
    expect(await balance(t.alex)).toBe(-7);
    expect((await buy(t.alex, movie)).status).toBe(409);
  });
});

describe("owning and using a perk", () => {
  const owned = (user: Person) => t.json<OwnedPerk[]>(t.request(user, "/api/perks/owned"));
  const use = (user: Person, purchaseId: number) =>
    t.request(user, `/api/perks/owned/${purchaseId}/use`, "POST");
  const bought = async (user: Person, perk: Perk) => t.json<Purchase>(buy(user, perk));

  it("keeps a bought perk owned until its owner uses it", async () => {
    earn(t.alex, 50);
    const movie = await addPerk("Pick the movie", 20);
    const takeout = await addPerk("Choose takeout", 25);
    const first = await bought(t.alex, movie);
    await bought(t.alex, takeout);
    expect((await owned(t.alex)).map((p) => [p.title, p.price])).toEqual([
      ["Pick the movie", 20],
      ["Choose takeout", 25],
    ]);
    expect(await owned(t.sam)).toEqual([]);

    expect((await use(t.alex, first.id)).status).toBe(200);
    expect((await owned(t.alex)).map((p) => p.title)).toEqual(["Choose takeout"]);
    expect((await latest()).summary).toBe('Alex used "Pick the movie"');
    expect(await balance(t.alex)).toBe(5);
  });

  it("lets only the owner use a perk, and only once", async () => {
    earn(t.alex, 20);
    const purchase = await bought(t.alex, await addPerk("Pick the movie", 20));
    expect((await use(t.sam, purchase.id)).status).toBe(409);
    expect((await use(t.alex, purchase.id)).status).toBe(200);
    expect((await use(t.alex, purchase.id)).status).toBe(409);
    expect((await use(t.alex, 9999)).status).toBe(404);
  });

  it("keeps an owned perk after the perk is retired or repriced", async () => {
    earn(t.alex, 20);
    const movie = await addPerk("Pick the movie", 20);
    await bought(t.alex, movie);
    await t.request(t.sam, `/api/perks/${movie.id}`, "PATCH", { price: 40 });
    await t.request(t.sam, `/api/perks/${movie.id}`, "DELETE");
    expect((await owned(t.alex)).map((p) => [p.title, p.price])).toEqual([["Pick the movie", 20]]);
  });

  it("makes the perk owned again when the use is undone", async () => {
    earn(t.alex, 20);
    await bought(t.alex, await addPerk("Pick the movie", 20));
    const [perk] = await owned(t.alex);
    await use(t.alex, perk?.id as number);
    expect((await undoLatest()).status).toBe(200);
    expect((await latest()).summary).toBe('Undid: Alex used "Pick the movie"');
    expect((await owned(t.alex)).map((p) => p.title)).toEqual(["Pick the movie"]);
  });

  it("won't refund a used perk until the use is undone", async () => {
    earn(t.alex, 20);
    const purchase = await bought(t.alex, await addPerk("Pick the movie", 20));
    const buyEntry = await latest();
    await use(t.alex, purchase.id);
    const useEntry = await latest();

    const entry = (await history()).find((h) => h.id === buyEntry.id);
    expect(entry?.undoable).toBe(false);
    const refused = await t.request(t.alex, `/api/history/${buyEntry.id}/undo`, "POST");
    expect(refused.status).toBe(409);
    expect(await balance(t.alex)).toBe(0);

    await t.request(t.alex, `/api/history/${useEntry.id}/undo`, "POST");
    expect((await history()).find((h) => h.id === buyEntry.id)?.undoable).toBe(true);
    expect((await t.request(t.alex, `/api/history/${buyEntry.id}/undo`, "POST")).status).toBe(200);
    expect(await balance(t.alex)).toBe(20);
    expect(await owned(t.alex)).toEqual([]);
  });

  it("tells the rest of the family when a perk is used, unless they turned it off", async () => {
    const pat = repo.createUser(t.db, { userId: null, via: "system" }, { name: "Pat" });
    showPoints(t.db, pat);
    for (const user of [t.alex, t.sam, pat]) {
      t.db
        .prepare(
          "INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, created_at) VALUES (?, ?, 'k', 'a', ?)",
        )
        .run(user.id, `https://push.example.com/${user.name}`, new Date().toISOString());
    }
    repo.setSetting(
      t.db,
      { userId: pat.id, via: "app" },
      { userId: pat.id },
      "notifyOnPerkUsed",
      false,
    );
    earn(t.alex, 20);
    const purchase = await bought(t.alex, await addPerk("Pick the movie", 20));
    await t.settle();
    t.notifier.sent.length = 0;
    await use(t.alex, purchase.id);
    await t.settle();
    // Pat sees perks and turned this one off. See pointsOff.test.ts for people who don't.
    expect(t.notifier.sent).toEqual([
      {
        endpoint: "https://push.example.com/Sam",
        message: expect.objectContaining({ title: "Alex used: Pick the movie", url: "/perks" }),
      },
    ]);
  });
});

describe("the owned perks migration", () => {
  it("counts purchases made before it as used, and leaves earnings alone", () => {
    const index = MIGRATIONS.findIndex((m) => typeof m === "string" && m.includes("used_at"));
    expect(index).toBeGreaterThan(0);
    const db = new DatabaseSync(":memory:");
    db.exec("PRAGMA foreign_keys = ON");
    migrate(db, index);
    db.exec(`
      INSERT INTO users (id, name, created_at) VALUES (1, 'Alex', 'x');
      INSERT INTO perks (id, title, price, created_at) VALUES (1, 'Pick the movie', 20, 'x');
      INSERT INTO points (id, user_id, amount, reason, perk_id, created_at)
        VALUES (1, 1, 30, 'bounty', NULL, '2026-02-01'), (2, 1, -20, 'perk', 1, '2026-02-02');
    `);
    migrate(db, index + 1);
    const rows = db.prepare("SELECT id, used_at FROM points ORDER BY id").all();
    expect(rows).toEqual([
      { id: 1, used_at: null },
      { id: 2, used_at: "2026-02-02" },
    ]);
    expect(ownedPerks(db, 1)).toEqual([]);
  });
});
