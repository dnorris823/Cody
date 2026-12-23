// What everyone finished this week, for a theme that draws it.

import { beforeEach, describe, expect, it } from "vitest";
import * as repo from "../server/repo.ts";
import type { Chore, User, WeekDone } from "../shared/types.ts";
import { makeApp } from "./helpers.ts";

const tz = "America/Los_Angeles";
let t: ReturnType<typeof makeApp>;

beforeEach(() => {
  t = makeApp();
});

const add = (title: string, who: User) =>
  t.json<Chore>(
    t.request(who, "/api/chores", "POST", {
      title,
      areaId: null,
      assigneeId: who.id,
      cadence: "daily",
    }),
  );
const done = (who: User, chore: Chore) => t.request(who, `/api/chores/${chore.id}/done`, "POST");
const week = (who: User) => t.json<WeekDone[]>(t.request(who, "/api/completions/week"));

describe("the week's finished chores", () => {
  it("has everyone's, oldest first, with who did each", async () => {
    const dishes = await add("Do the dishes", t.alex);
    const plants = await add("Water the plants", t.sam);
    await done(t.alex, dishes);
    await done(t.sam, plants);
    const list = await week(t.alex);
    expect(list.map((d) => [d.title, d.userId])).toEqual([
      ["Do the dishes", t.alex.id],
      ["Water the plants", t.sam.id],
    ]);
  });

  it("offers an undo only on what I did today, and the undo takes it out", async () => {
    const dishes = await add("Do the dishes", t.alex);
    const plants = await add("Water the plants", t.sam);
    await done(t.alex, dishes);
    await done(t.sam, plants);
    const [mine, theirs] = await week(t.alex);
    expect(theirs?.undoId).toBeNull();
    expect(mine?.undoId).not.toBeNull();
    const res = await t.request(t.alex, `/api/history/${mine?.undoId}/undo`, "POST");
    expect(res.status).toBe(200);
    expect((await week(t.alex)).map((d) => d.title)).toEqual(["Water the plants"]);
  });

  it("leaves out last week", async () => {
    const dishes = await add("Do the dishes", t.alex);
    await done(t.alex, dishes);
    const inEightDays = new Date(Date.now() + 8 * 86_400_000);
    expect(repo.weekDone(t.db, t.alex.id, tz, inEightDays)).toEqual([]);
  });
});
