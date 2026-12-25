// The grocery list: what people type, where it goes, and two phones that change it at once.
// Every store and every item here is invented.

import { beforeEach, describe, expect, it } from "vitest";
import {
  addAmounts,
  applyOp,
  bySection,
  everyDays,
  type GroceryAnswer,
  type GroceryItem,
  type GroceryOp,
  groceryWord,
  type NewOp,
  named,
  type PastItem,
  runningLow,
  suggestions,
  withOps,
} from "../shared/groceries.ts";
import { builtInSection } from "../shared/grocerySections.ts";
import { groceriesIn, readGroceries } from "../shared/readGroceries.ts";
import type { HistoryEntry, User } from "../shared/types.ts";
import { makeApp } from "./helpers.ts";

const says = (text: string) =>
  readGroceries(text).map((g) => [g.amount, g.name].filter(Boolean).join(" | "));

describe("reading what somebody typed", () => {
  it.each([
    ["milk, eggs and 2 lb chicken", ["Milk", "Eggs", "2 lb | Chicken"]],
    ["a dozen eggs", ["1 dozen | Eggs"]],
    ["1/2 gallon milk", ["1/2 gallon | Milk"]],
    ["1 1/2 lb beef", ["1 1/2 lb | Beef"]],
    ["2x yogurt & 3 avocados", ["2 | Yogurt", "3 | Avocados"]],
    ["12-pack seltzer", ["12 pack | Seltzer"]],
    ["milk x2, bread (3), rice 5 lb", ["2 | Milk", "3 | Bread", "5 lb | Rice"]],
    ["a bag of rice", ["1 bag | Rice"]],
    ["2% milk", ["2% milk"]],
    ["mac and cheese, half and half", ["Mac and cheese", "Half and half"]],
    ["2 half and half", ["2 | Half and half"]],
    ["we need bananas and some limes", ["Bananas", "Limes"]],
    ["put oat milk on the grocery list", ["Oat milk"]],
    ["add wipes to the shopping list", ["Wipes"]],
    ["- apples\n- pears\n\n", ["Apples", "Pears"]],
    ["2 lemons", ["2 | Lemons"]],
    [" , and ", []],
  ])("%s", (text, items) => {
    expect(says(text)).toEqual(items);
  });

  it("knows a store by its name", () => {
    const stores = [
      { id: 1, name: "Corner Barn" },
      { id: 2, name: "Corner Barn Outlet" },
    ];
    expect(readGroceries("diapers from Corner Barn Outlet, milk", stores)).toEqual([
      { name: "Diapers", amount: "", storeId: 2 },
      { name: "Milk", amount: "", storeId: null },
    ]);
  });

  it("keeps a name with an and in it that the family bought before", () => {
    expect(readGroceries("sweet and sour sauce", [], ["Sweet and sour sauce"])).toHaveLength(1);
  });

  it("offers the list in the Add box only for groceries", () => {
    const names = (text: string) => groceriesIn(text).map((g) => g.name);
    expect(names("Buy milk")).toEqual(["Milk"]);
    expect(names("milk, eggs")).toEqual(["Milk", "Eggs"]);
    expect(names("Get birdseed gizmo and bread")).toEqual(["Birdseed gizmo", "Bread"]);
    for (const chore of [
      "Fix the sink",
      "Clean the oven",
      "Wash the apples",
      "Buy a birthday present for the neighbor's kid",
      "Get the car inspected",
      "Descale the coffee machine",
      "Milk, and the plumber",
    ]) {
      expect(names(chore), chore).toEqual([]);
    }
  });
});

describe("the sections", () => {
  it.each([
    ["Peanut butter", "pantry"],
    ["Butter", "dairy"],
    ["Ice cream", "frozen"],
    ["Frozen blueberries", "frozen"],
    ["Blueberries", "produce"],
    ["Chicken broth", "pantry"],
    ["Chicken thighs", "meat"],
    ["Tomatoes", "produce"],
    ["Canned tomatoes", "pantry"],
    ["Baby wipes", "baby"],
    ["Dish soap", "household"],
    ["Hand soap", "health"],
    ["Cat food", "pets"],
    ["Jalapeño", "produce"],
    ["Coffee filters", "drinks"],
  ])("%s is in %s", (name, section) => {
    expect(builtInSection(name)).toBe(section);
  });

  it("says nothing about a word it doesn't know", () => {
    expect(builtInSection("Gizmo")).toBeNull();
  });

  it("goes in the order of a store, and by name in each", () => {
    const at = (name: string, section: GroceryItem["section"]) =>
      item({ key: name, name, section });
    const groups = bySection([at("Milk", "dairy"), at("Pears", "produce"), at("Kale", "produce")]);
    expect(groups.map((g) => g.items.map((i) => i.name))).toEqual([["Kale", "Pears"], ["Milk"]]);
  });
});

function item(over: Partial<GroceryItem> = {}): GroceryItem {
  return {
    key: "item-milk",
    rev: 1,
    name: "Milk",
    amount: "",
    section: "dairy",
    storeId: null,
    state: "open",
    boughtAt: null,
    ...over,
  };
}
const op = (over: NewOp, key = "op-00001"): GroceryOp =>
  ({ key, at: "2026-12-25T18:00:00.000Z", ...over }) as GroceryOp;
const add = (name: string, amount = ""): NewOp => ({
  kind: "add",
  name,
  amount,
  storeId: null,
  section: null,
});

describe("one change", () => {
  it("adds up amounts of one kind and keeps two kinds apart", () => {
    expect(addAmounts("1 lb", "2 lbs")).toBe("3 lbs");
    expect(addAmounts("1/2 gallon", "1 gallon")).toBe("1.5 gallon");
    expect(addAmounts("2", "")).toBe("2");
    expect(addAmounts("2", "3")).toBe("5");
    expect(addAmounts("1 bag", "2 lb")).toBe("1 bag + 2 lb");
  });

  it("joins the same thing, also in the plural", () => {
    expect(groceryWord("Eggs")).toBe(groceryWord("the egg"));
    const next = applyOp([item({ name: "Tomato", amount: "2" })], op(add("tomatoes", "3")), []);
    expect(next).toEqual([item({ name: "Tomato", amount: "5", rev: 2 })]);
  });

  it("keeps an item that somebody changed after this phone last saw it", () => {
    expect(
      applyOp([item({ rev: 3 })], op({ kind: "remove", item: "item-milk", rev: 2 }), []),
    ).toEqual([]);
    expect(
      applyOp([item({ rev: 2 })], op({ kind: "remove", item: "item-milk", rev: 2 }), [])[0]?.state,
    ).toBe("removed");
  });

  it("puts an item somebody moved before in the section they chose", () => {
    const past: PastItem[] = [
      {
        word: "tofu",
        name: "Tofu",
        section: "dairy",
        storeId: null,
        times: 0,
        lastOn: null,
        everyDays: null,
      },
    ];
    expect(applyOp([], op(add("tofu")), past)[0]?.section).toBe("dairy");
  });

  it("follows an item that joined another one, all on the phone", () => {
    const all = withOps(
      [item()],
      [
        op(add("milk"), "op-added"),
        op({ kind: "check", item: "op-added", checked: true }, "op-two"),
      ],
      [],
    );
    expect(all).toHaveLength(1);
    expect(all[0]?.state).toBe("cart");
  });

  it("joins when a new name is one that is there", () => {
    const next = applyOp(
      [item({ amount: "1" }), item({ key: "item-milc", name: "Milc", amount: "2" })],
      op({ kind: "edit", item: "item-milc", name: "Milk" }),
      [],
    );
    expect(next.map((i) => [i.key, i.state, i.amount])).toEqual([
      ["item-milk", "open", "3"],
      ["item-milc", "removed", "2"],
    ]);
  });
});

describe("running low", () => {
  const past = (over: Partial<PastItem>): PastItem => ({
    word: "milk",
    name: "Milk",
    section: null,
    storeId: null,
    times: 4,
    lastOn: "2026-12-18",
    everyDays: 7,
    ...over,
  });

  it("needs three days before it says anything", () => {
    expect(everyDays(["2026-12-01", "2026-12-08"])).toBeNull();
    expect(everyDays(["2026-12-01", "2026-12-01", "2026-12-08"])).toBeNull();
    expect(everyDays(["2026-12-01", "2026-12-08", "2026-12-15"])).toBe(7);
    // One long gap, such as a trip, doesn't change it.
    expect(everyDays(["2026-11-01", "2026-11-08", "2026-12-08", "2026-12-15"])).toBe(7);
  });

  it("asks near the end of the usual time, and stops after three times as long", () => {
    const low = (today: string, items: GroceryItem[] = []) =>
      runningLow([past({})], items, today).map((p) => p.name);
    expect(low("2026-12-22")).toEqual([]);
    expect(low("2026-12-24")).toEqual(["Milk"]);
    expect(low("2027-01-09")).toEqual([]);
    expect(low("2026-12-24", [item()])).toEqual([]);
    expect(low("2026-12-24", [item({ state: "cart" })])).toEqual([]);
  });

  it("suggests past items while somebody types, but not one that is on the list", () => {
    const all = [past({}), past({ word: "oat milk", name: "Oat milk", times: 1 })];
    expect(suggestions(all, [], "mi").map((p) => p.name)).toEqual(["Milk", "Oat milk"]);
    expect(suggestions(all, [item()], "mi").map((p) => p.name)).toEqual(["Oat milk"]);
    expect(suggestions(all, [], "m")).toEqual([]);
  });

  it("names a few and counts the rest", () => {
    expect(named(["Milk"])).toBe("Milk");
    expect(named(["Milk", "Eggs", "Rice"])).toBe("Milk, Eggs and Rice");
    expect(named(["Milk", "Eggs", "Rice", "Tea"])).toBe("Milk, Eggs and 2 more");
  });
});

/** A phone as src/lib/groceries.ts does it: changes wait in a queue until it syncs. */
function phone(t: ReturnType<typeof makeApp>, user: User, name: string) {
  let n = 0;
  let queue: GroceryOp[] = [];
  let items: GroceryItem[] = [];
  let version: number | undefined;
  const view = () => withOps(items, queue, []);
  return {
    view,
    find: (what: string) => view().find((i) => i.name === what && i.state !== "removed"),
    change(change: NewOp, at = new Date().toISOString()) {
      const key = `${name}-op-${++n}`;
      queue.push({ key, at, ...change } as GroceryOp);
      return key;
    },
    async sync({ loseAnswer = false } = {}) {
      const sent = queue;
      const answer = await t.json<GroceryAnswer>(
        t.request(user, "/api/groceries/sync", "POST", { ops: sent, version }),
      );
      if (loseAnswer) return answer;
      queue = queue.slice(sent.length);
      version = answer.version;
      if (answer.list) items = answer.list.items;
      return answer;
    },
  };
}

describe("two phones on one list", () => {
  let t: ReturnType<typeof makeApp>;
  let a: ReturnType<typeof phone>;
  let b: ReturnType<typeof phone>;
  const open = (p: ReturnType<typeof phone>) =>
    p
      .view()
      .filter((i) => i.state === "open")
      .map((i) => [i.amount, i.name].filter(Boolean).join(" "))
      .sort();
  const both = async () => {
    await a.sync();
    await b.sync();
    await a.sync();
  };

  beforeEach(async () => {
    t = makeApp();
    a = phone(t, t.alex, "alex");
    b = phone(t, t.sam, "sam");
    for (const name of ["Milk", "Eggs", "Rice"]) a.change(add(name));
    await both();
  });

  it("shows on one what the other added", () => {
    expect(open(b)).toEqual(["Eggs", "Milk", "Rice"]);
  });

  it("sends the list only when something is new", async () => {
    expect((await b.sync()).list).toBeNull();
    a.change(add("Tea"));
    await a.sync();
    expect((await b.sync()).list?.items).toHaveLength(4);
  });

  it("does a change once, when the answer to it got lost", async () => {
    a.change(add("Milk", "2"));
    await a.sync({ loseAnswer: true });
    await a.sync();
    expect(open(a)).toEqual(["2 Milk", "Eggs", "Rice"]);
  });

  it("keeps everything when both were offline", async () => {
    a.change(add("Milk", "1 gallon"));
    a.change({ kind: "check", item: a.find("Eggs")?.key ?? "", checked: true });
    a.change(add("Tea"));
    b.change(add("tea"));
    b.change({ kind: "edit", item: b.find("Rice")?.key ?? "", amount: "5 lb" });
    b.change({ kind: "edit", item: b.find("Eggs")?.key ?? "", amount: "2 dozen" });
    b.change(add("Bread"));
    await both();
    expect(open(a)).toEqual(["1 gallon Milk", "5 lb Rice", "Bread", "Tea"]);
    expect(open(b)).toEqual(open(a));
    expect(b.find("Eggs")).toMatchObject({ state: "cart", amount: "2 dozen" });
  });

  it("keeps an item that one removed and the other wants more of", async () => {
    a.change({ kind: "remove", item: a.find("Milk")?.key ?? "", rev: a.find("Milk")?.rev ?? 0 });
    b.change(add("Milk", "2"));
    await b.sync();
    await a.sync();
    expect(open(a)).toEqual(["2 Milk", "Eggs", "Rice"]);

    // The other way round: the removal is first, and the add makes a new one.
    a.change({ kind: "remove", item: a.find("Rice")?.key ?? "", rev: a.find("Rice")?.rev ?? 0 });
    b.change(add("Rice", "1 bag"));
    await a.sync();
    await b.sync();
    expect(open(b)).toEqual(["1 bag Rice", "2 Milk", "Eggs"]);
  });

  it("keeps the item of the other phone when this one takes back its own add", async () => {
    b.change(add("Tea", "1 box"));
    await b.sync();
    const key = a.change(add("Tea"));
    a.change({ kind: "remove", item: key, rev: 1 });
    await both();
    expect(open(a)).toContain("1 box Tea");
  });

  it("knows an item by the key of a phone whose add joined another", async () => {
    b.change(add("Tea"));
    await b.sync();
    const key = a.change(add("Tea"));
    a.change({ kind: "check", item: key, checked: true });
    await both();
    expect(open(b)).not.toContain("Tea");
    expect(b.find("Tea")?.state).toBe("cart");
  });

  it("counts something as bought that the other phone had removed", async () => {
    const { key = "", rev = 0 } = a.find("Rice") ?? {};
    a.change({ kind: "remove", item: key, rev });
    b.change({ kind: "check", item: key, checked: true });
    await both();
    expect(a.find("Rice")?.state).toBe("cart");
  });

  it("puts nothing away that somebody took out of the cart", async () => {
    const key = a.find("Milk")?.key ?? "";
    a.change({ kind: "check", item: key, checked: true });
    await both();
    b.change({ kind: "check", item: key, checked: false });
    await b.sync();
    a.change({ kind: "clear", items: [key] });
    await both();
    expect(open(a)).toContain("Milk");
  });

  it("never believes a clock that is ahead", async () => {
    const key = a.find("Milk")?.key ?? "";
    a.change({ kind: "check", item: key, checked: true }, "2099-01-01T00:00:00.000Z");
    await a.sync();
    expect(Date.parse(a.find("Milk")?.boughtAt ?? "")).toBeLessThanOrEqual(Date.now());
  });

  it("turns down a secret and one broken change, and saves the rest", async () => {
    const answer = await t.json<GroceryAnswer>(
      t.request(t.alex, "/api/groceries/sync", "POST", {
        ops: [
          { key: "bad-secret", at: "", ...add("password: hunter2hunter2") },
          { key: "bad-shape", at: "", kind: "explode" },
          { key: "good-tea1", at: "", ...add("Tea") },
        ],
      }),
    );
    expect(answer.refused.map((r) => r.key)).toEqual(["bad-secret", "bad-shape"]);
    expect(answer.list?.items.map((i) => i.name)).toContain("Tea");
    expect(JSON.stringify(t.db.prepare("SELECT * FROM history").all())).not.toContain("hunter2");
  });
});

describe("the history of the list", () => {
  let t: ReturnType<typeof makeApp>;
  let a: ReturnType<typeof phone>;
  const history = async () =>
    t.json<HistoryEntry[]>(t.request(t.alex, "/api/history?what=groceries"));
  const undo = (id: number) => t.request(t.alex, `/api/history/${id}/undo`, "POST");
  const names = (state: string) =>
    a
      .view()
      .filter((i) => i.state === state)
      .map((i) => i.name)
      .sort();

  beforeEach(async () => {
    t = makeApp();
    a = phone(t, t.alex, "one");
    for (const name of ["Milk", "Eggs", "Rice", "Tea"]) a.change(add(name));
    await a.sync();
  });
  const check = async (name: string, checked = true) => {
    a.change({ kind: "check", item: a.find(name)?.key ?? "", checked });
    await a.sync();
  };

  it("has one line for a trip, with one undo", async () => {
    for (const name of ["Milk", "Eggs", "Rice", "Tea"]) await check(name);
    await check("Tea", false);
    const [trip, added, ...more] = await history();
    expect(more).toEqual([]);
    expect(trip?.summary).toBe("Checked off Milk, Eggs and Rice");
    expect(added?.summary).toBe("Put Milk, Eggs and 2 more on the grocery list");
    expect((await undo(trip?.id ?? 0)).status).toBe(200);
    await a.sync();
    expect(names("open")).toEqual(["Eggs", "Milk", "Rice", "Tea"]);
    // And undo can be undone.
    const [undone] = await history();
    expect(undone?.summary).toBe("Undid: Checked off Milk, Eggs and Rice");
    expect((await undo(undone?.id ?? 0)).status).toBe(200);
    await a.sync();
    expect(names("cart")).toEqual(["Eggs", "Milk", "Rice"]);
  });

  it("starts a new line after the trip, and one for each person", async () => {
    await check("Milk");
    t.db
      .prepare("UPDATE history SET at = ? WHERE action = 'check'")
      .run(new Date(Date.now() - 4 * 3_600_000).toISOString());
    await check("Eggs");
    const b = phone(t, t.sam, "sam");
    await b.sync();
    b.change({ kind: "check", item: b.find("Rice")?.key ?? "", checked: true });
    await b.sync();
    expect((await history()).map((h) => h.summary).slice(0, 3)).toEqual([
      "Checked off Rice",
      "Checked off Eggs",
      "Checked off Milk",
    ]);
  });

  it("clears the cart, and brings it back", async () => {
    await check("Milk");
    await check("Eggs");
    const cart = a.view().filter((i) => i.state === "cart");
    a.change({ kind: "clear", items: cart.map((i) => i.key) });
    await a.sync();
    expect(names("cart")).toEqual([]);
    a.change({ kind: "unclear", items: cart.map((i) => i.key) });
    await a.sync();
    expect(names("cart")).toEqual(["Eggs", "Milk"]);
  });

  it("takes back a removal", async () => {
    const tea = a.find("Tea") as GroceryItem;
    a.change({ kind: "remove", item: tea.key, rev: tea.rev });
    await a.sync();
    expect(names("open")).not.toContain("Tea");
    a.change({ kind: "restore", item: tea.key, was: tea });
    await a.sync();
    expect(names("open")).toContain("Tea");
    expect((await history())[0]?.summary).toBe("Put Tea back on the grocery list");
  });

  it("remembers a section somebody chose, until they undo it", async () => {
    a.change({ kind: "edit", item: a.find("Tea")?.key ?? "", section: "pantry" });
    await a.sync();
    const [moved] = await history();
    await check("Tea");
    a.change(add("Teas"));
    await a.sync();
    expect(a.find("Teas")?.section).toBe("pantry");
    const answer = await t.json<GroceryAnswer>(
      t.request(t.alex, "/api/groceries/sync", "POST", { ops: [], past: true }),
    );
    expect(answer.past?.find((p) => p.word === "tea")).toMatchObject({
      section: "pantry",
      times: 1,
    });
    expect(moved?.summary).toBe("Changed Tea on the grocery list");
  });

  it("says nothing on the page about who did what", async () => {
    const text = await (
      await t.request(t.alex, "/api/groceries/sync", "POST", { ops: [], past: true })
    ).text();
    expect(text).not.toMatch(/user|actor|added_?by|Alex/i);
  });
});

describe("stores", () => {
  it("keeps the items of a store somebody removes, and undo puts them back in it", async () => {
    const t = makeApp();
    const store = await t.json<{ id: number }>(
      t.request(t.alex, "/api/groceries/stores", "POST", { name: "Big Barn" }),
    );
    const again = await t.request(t.sam, "/api/groceries/stores", "POST", { name: "big barn" });
    expect(again.status).toBe(409);
    const a = phone(t, t.alex, "alex");
    a.change({ ...add("Rice"), storeId: store.id } as NewOp);
    await a.sync();
    expect(a.find("Rice")?.storeId).toBe(store.id);
    await t.request(t.alex, `/api/groceries/stores/${store.id}`, "DELETE");
    await a.sync();
    expect(a.find("Rice")?.storeId).toBeNull();
    const [line] = await t.json<HistoryEntry[]>(t.request(t.alex, "/api/history"));
    await t.request(t.alex, `/api/history/${line?.id}/undo`, "POST");
    await a.sync();
    expect(a.find("Rice")?.storeId).toBe(store.id);
  });
});
