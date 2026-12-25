// The changes a phone keeps until the server has them, when its storage is full or gone.

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { GroceryAnswer, GroceryOp, NewOp } from "../shared/groceries.ts";

const add = (name: string): NewOp => ({
  kind: "add",
  name,
  amount: "",
  storeId: null,
  section: null,
});

/** A page with its own storage, and a server that can be away. */
async function page() {
  const stored = new Map<string, string>();
  const device = { full: false };
  const server = { up: false, got: [] as string[] };
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (device.full) throw new Error("QuotaExceededError");
      stored.set(key, value);
    },
  });
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    if (!server.up) throw new TypeError("offline");
    const { ops } = JSON.parse(String(init.body)) as { ops: GroceryOp[] };
    for (const op of ops) if (op.kind === "add") server.got.push(op.name);
    const body: GroceryAnswer = {
      version: server.got.length,
      list: { items: [], stores: [] },
      past: [],
      refused: [],
    };
    return new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });
  });
  vi.resetModules();
  const { changeGroceries, syncGroceries } = await import("../src/lib/groceries.ts");
  const sync = async () => {
    await syncGroceries();
    await syncGroceries();
  };
  return { stored, device, server, changeGroceries, sync };
}

describe("changes that wait on the phone", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it("all go out when the storage filled up between two of them", async () => {
    const p = await page();
    p.changeGroceries([add("Milk")]);
    p.device.full = true;
    p.changeGroceries([add("Eggs")]);
    p.changeGroceries([add("Tea")]);
    await p.sync();
    p.server.up = true;
    await p.sync();
    expect(p.server.got).toEqual(expect.arrayContaining(["Milk", "Eggs", "Tea"]));
  });

  it("are kept again once there is room", async () => {
    const p = await page();
    p.device.full = true;
    p.changeGroceries([add("Milk")]);
    p.device.full = false;
    p.changeGroceries([add("Eggs")]);
    expect(p.stored.get("cody.groceries.waiting")).toContain("Milk");
  });

  it("don't come back when another tab sent them", async () => {
    const p = await page();
    p.changeGroceries([add("Milk")]);
    p.stored.set("cody.groceries.waiting", "[]");
    p.changeGroceries([add("Eggs")]);
    await p.sync();
    p.server.up = true;
    await p.sync();
    expect(p.server.got).toEqual(["Eggs"]);
  });
});
