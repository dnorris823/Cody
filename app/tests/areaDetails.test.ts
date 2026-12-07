// Area descriptions, and the history of one chore or one area for its details
// page. Invented people, areas and chores. No real family data in this repository.

import { beforeEach, describe, expect, it } from "vitest";
import * as repo from "../server/repo.ts";
import type { Area, AreaWithHealth, Chore, HistoryEntry } from "../shared/types.ts";
import { makeApp } from "./helpers.ts";

// Shaped like a card number, which the never-store guard refuses.
const SECRET = "Card 4111 1111 1111 1111";

let t: ReturnType<typeof makeApp>;
beforeEach(() => {
  t = makeApp();
});

const addArea = (body: Record<string, unknown>) =>
  t.request(t.alex, "/api/areas", "POST", { ownerId: t.alex.id, ...body });
const areas = () => t.json<AreaWithHealth[]>(t.request(t.alex, "/api/areas"));

describe("an area's description", () => {
  it("is saved when the area is added, and empty when left out", async () => {
    const res = await addArea({ name: "Garage", description: "  Bikes, tools and the freezer " });
    expect(res.status).toBe(201);
    await addArea({ name: "Porch" });
    const byName = Object.fromEntries((await areas()).map((a) => [a.name, a.description]));
    expect(byName).toEqual({ Garage: "Bikes, tools and the freezer", Porch: "" });
  });

  it("changes on its own, and history says so", async () => {
    const area = await t.json<Area>(addArea({ name: "Garage" }));
    const res = await t.request(t.alex, `/api/areas/${area.id}`, "PATCH", {
      description: "Bikes and tools",
    });
    expect(res.status).toBe(200);
    expect((await t.json<Area>(res)).description).toBe("Bikes and tools");
    expect(repo.listHistory(t.db, 1)[0]).toMatchObject({
      entity: "area",
      action: "update",
      summary: "Changed what Garage covers",
    });
    // A rename keeps the description.
    await t.request(t.alex, `/api/areas/${area.id}`, "PATCH", { name: "Shed" });
    expect((await areas())[0]).toMatchObject({ name: "Shed", description: "Bikes and tools" });
  });

  it("comes back on undo", async () => {
    const area = await t.json<Area>(addArea({ name: "Garage", description: "Bikes" }));
    await t.request(t.alex, `/api/areas/${area.id}`, "PATCH", { description: "Tools" });
    const [entry] = repo.listHistory(t.db, 1);
    expect((await t.request(t.alex, `/api/history/${entry?.id}/undo`, "POST")).status).toBe(200);
    expect((await areas())[0]?.description).toBe("Bikes");
  });

  it("refuses a secret, on add and on change", async () => {
    expect((await addArea({ name: "Office", description: SECRET })).status).toBe(422);
    const area = await t.json<Area>(addArea({ name: "Office" }));
    const res = await t.request(t.alex, `/api/areas/${area.id}`, "PATCH", { description: SECRET });
    expect(res.status).toBe(422);
    expect((await areas())[0]?.description).toBe("");
  });

  it("refuses one that is too long", async () => {
    expect((await addArea({ name: "Office", description: "x".repeat(501) })).status).toBe(400);
  });
});

describe("the history of one thing", () => {
  it("lists only the changes to that chore or that area", async () => {
    const kitchen = await t.json<Area>(addArea({ name: "Kitchen" }));
    const garage = await t.json<Area>(addArea({ name: "Garage" }));
    const add = (title: string, areaId: number) =>
      t.json<Chore>(
        t.request(t.alex, "/api/chores", "POST", {
          title,
          areaId,
          assigneeId: null,
          cadence: "daily",
        }),
      );
    const dishes = await add("Do the dishes", kitchen.id);
    await add("Sweep the garage", garage.id);
    await t.request(t.alex, `/api/chores/${dishes.id}`, "PATCH", { energy: "low" });
    await t.request(t.alex, `/api/chores/${dishes.id}/done`, "POST");
    await t.request(t.alex, `/api/areas/${kitchen.id}`, "PATCH", { description: "Sink and stove" });

    const history = (query: string) =>
      t.json<HistoryEntry[]>(t.request(t.alex, `/api/history?${query}`));
    const ofDishes = await history(`entity=chore&entityId=${dishes.id}`);
    expect(ofDishes.length).toBe(3);
    expect(ofDishes.every((e) => e.entity === "chore" && e.entityId === dishes.id)).toBe(true);

    const ofKitchen = await history(`entity=area&entityId=${kitchen.id}&limit=1`);
    expect(ofKitchen.map((e) => e.summary)).toEqual(["Changed what Kitchen covers"]);
  });

  it("refuses an entity the details pages don't have", async () => {
    const res = await t.request(t.alex, "/api/history?entity=user&entityId=1");
    expect(res.status).toBe(400);
  });
});
