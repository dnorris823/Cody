import { beforeEach, describe, expect, it } from "vitest";
import type { Area, Chore, HistoryEntry, Note } from "../shared/types.ts";
import { makeApp, showPoints } from "./helpers.ts";

let t: ReturnType<typeof makeApp>;
beforeEach(() => {
  t = makeApp();
  showPoints(t.db, t.alex, t.sam);
});

const history = () => t.json<HistoryEntry[]>(t.request(t.alex, "/api/history"));
const latest = async () => (await history())[0] as HistoryEntry;
const undoLatest = async () =>
  t.request(t.alex, `/api/history/${(await latest()).id}/undo`, "POST");

async function addChore(title = "Dishes") {
  return t.json<Chore>(
    t.request(t.alex, "/api/chores", "POST", {
      title,
      areaId: null,
      assigneeId: t.alex.id,
      cadence: "daily",
    }),
  );
}
const chores = () => t.json<Chore[]>(t.request(t.alex, "/api/chores"));

describe("undo", () => {
  it("takes back marking a chore done", async () => {
    const c = await addChore();
    await t.request(t.alex, `/api/chores/${c.id}/done`, "POST");
    expect((await chores())[0]?.due).toBe(false);
    expect((await undoLatest()).status).toBe(200);
    expect((await chores())[0]?.due).toBe(true);
    const [undoEntry, original] = await history();
    expect(undoEntry?.summary).toBe('Undid: Alex did "Dishes" for 3 points');
    expect(original?.undone).toBe(true);
  });

  it("puts back a renamed chore, and the undo can be undone", async () => {
    const c = await addChore("Dishes");
    await t.request(t.alex, `/api/chores/${c.id}`, "PATCH", { title: "Wash up" });
    await undoLatest();
    expect((await chores())[0]?.title).toBe("Dishes");
    await undoLatest();
    expect((await chores())[0]?.title).toBe("Wash up");
  });

  it("brings back a removed chore and removes an added one", async () => {
    const c = await addChore();
    await t.request(t.alex, `/api/chores/${c.id}`, "DELETE");
    expect(await chores()).toEqual([]);
    await undoLatest();
    expect((await chores()).map((x) => x.title)).toEqual(["Dishes"]);
  });

  it("hands an area back to its old owner", async () => {
    const area = await t.json<Area>(
      t.request(t.alex, "/api/areas", "POST", { name: "Kitchen", ownerId: t.alex.id }),
    );
    await t.request(t.alex, `/api/areas/${area.id}`, "PATCH", { ownerId: t.sam.id });
    await undoLatest();
    const areas = await t.json<Area[]>(t.request(t.alex, "/api/areas"));
    expect(areas[0]?.ownerId).toBe(t.alex.id);
  });

  it("restores a note's earlier text", async () => {
    const note = await t.json<Note>(
      t.request(t.alex, "/api/notes", "POST", {
        title: "Routine",
        body: "Gym Tuesdays",
        aboutUserId: null,
        sensitive: false,
      }),
    );
    await t.request(t.alex, `/api/notes/${note.id}`, "PATCH", { body: "Gym Mondays" });
    await undoLatest();
    const notes = await t.json<Note[]>(t.request(t.alex, "/api/notes"));
    expect(notes[0]?.body).toBe("Gym Tuesdays");
  });

  it("refuses to undo an older change when a newer one exists", async () => {
    const c = await addChore("Dishes");
    await t.request(t.alex, `/api/chores/${c.id}`, "PATCH", { title: "Wash up" });
    const entries = await history();
    const older = entries.find((e) => e.summary === 'Added "Dishes" for Alex');
    expect(older?.undoable).toBe(false);
    const res = await t.request(t.alex, `/api/history/${older?.id}/undo`, "POST");
    expect(res.status).toBe(409);
  });

  it("refuses to undo twice", async () => {
    const c = await addChore();
    await t.request(t.alex, `/api/chores/${c.id}/done`, "POST");
    const done = await latest();
    await t.request(t.alex, `/api/history/${done.id}/undo`, "POST");
    const res = await t.request(t.alex, `/api/history/${done.id}/undo`, "POST");
    expect(res.status).toBe(409);
  });
});
