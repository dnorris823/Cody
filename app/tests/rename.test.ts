// Renaming, from the title of a page or a sheet: what the history says, the undo, and a name
// that is taken. Invented names. No real family data in this repository.

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it } from "vitest";
import * as repo from "../server/repo.ts";
import { UNDO_HEADER } from "../shared/types.ts";
import { PageHead } from "../src/components/PageFrame.tsx";
import { nameSaved, newName, trackName } from "../src/lib/naming.ts";
import { makeApp } from "./helpers.ts";

let t: ReturnType<typeof makeApp>;
beforeEach(() => {
  t = makeApp();
});

const make = async (path: string, body: unknown) =>
  (await t.json<{ id: number }>(t.request(t.alex, `/api${path}`, "POST", body))).id;

const chore = { title: "Old", areaId: null, assigneeId: null, cadence: "daily" };
const plan = { title: "Old", kind: "trip", eventOn: "2027-05-01" };
const note = { title: "Old", body: "", aboutUserId: null, sensitive: false };
const meal = {
  name: "Old",
  ingredients: [],
  minutes: null,
  effort: "easy",
  link: null,
  careful: null,
};

async function template(title: string): Promise<number> {
  const id = await make("/plans", { ...plan, title });
  await make("/chores", { ...chore, title: "Pack", cadence: "once", planId: id, dueOffset: -1 });
  return make(`/plans/${id}/template`, { title });
}

const KINDS: Array<[string, string, "title" | "name", () => Promise<number>, string]> = [
  ["a chore", "/chores", "title", () => make("/chores", chore), 'Renamed "Old" to "New"'],
  ["a plan", "/plans", "title", () => make("/plans", plan), "Renamed the plan Old to New"],
  [
    "an area",
    "/areas",
    "name",
    () => make("/areas", { name: "Old", ownerId: null }),
    "Renamed Old to New",
  ],
  ["a note", "/notes", "title", () => make("/notes", note), 'Renamed the note "Old" to "New"'],
  ["a dinner", "/meals", "name", () => make("/meals", meal), "Renamed the dinner Old to New"],
  [
    "a template",
    "/plan-templates",
    "title",
    () => template("Old"),
    "Renamed the Old template to New",
  ],
  [
    "a tag",
    "/tags",
    "name",
    () => make("/tags", { name: "Old", color: "#3f8f5a", points: 0, goesFirst: false }),
    "Renamed the Old tag to New",
  ],
  [
    "a view",
    "/views",
    "name",
    () => make("/views", { name: "Old", filters: {}, forAll: false }),
    'Renamed the view "Old" to "New"',
  ],
  [
    "a store",
    "/groceries/stores",
    "name",
    () => make("/groceries/stores", { name: "Old" }),
    "Called the store Old New now",
  ],
  [
    "a perk",
    "/perks",
    "title",
    () => make("/perks", { title: "Old", price: 5 }),
    'Renamed the perk "Old" to "New"',
  ],
];

describe("renaming", () => {
  it.each(KINDS)(
    "names both in the history of %s, and undoes it",
    async (_, path, field, add, line) => {
      const id = await add();
      const rename = (to: string) =>
        t.request(t.alex, `/api${path}/${id}`, "PATCH", { [field]: to });
      const res = await rename("New");
      expect(res.status).toBe(200);
      expect(await res.json()).toMatchObject({ [field]: "New" });
      expect(repo.listHistory(t.db, 1)[0]?.summary).toBe(line);

      const undo = await t.request(
        t.alex,
        `/api/history/${res.headers.get(UNDO_HEADER)}/undo`,
        "POST",
      );
      expect(undo.status).toBe(200);
      expect(repo.listHistory(t.db, 1)[0]?.summary).toBe(`Undid: ${line}`);

      expect((await rename("Card 4111 1111 1111 1111")).status).toBe(422);
    },
  );

  it("keeps a sensitive note's titles out of the history", async () => {
    const id = await make("/notes", { ...note, sensitive: true });
    await t.request(t.alex, `/api/notes/${id}`, "PATCH", { title: "New" });
    expect(repo.listHistory(t.db, 1)[0]?.summary).toBe("Edited a sensitive note");
  });

  it("says so when another area has the name, and lets one change its own capitals", async () => {
    await make("/areas", { name: "Kitchen", ownerId: null });
    const id = await make("/areas", { name: "Porch", ownerId: null });
    const rename = (name: string) => t.request(t.alex, `/api/areas/${id}`, "PATCH", { name });
    const res = await rename("kitchen");
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "There is already an area called Kitchen." });
    expect((await rename("porch")).status).toBe(200);
  });

  it("changes a template's tasks without its name", async () => {
    const id = await template("Old");
    await t.request(t.alex, `/api/plan-templates/${id}`, "PATCH", { title: "New" });
    const res = await t.request(t.alex, `/api/plan-templates/${id}`, "PUT", {
      kind: "holiday",
      tasks: [
        {
          title: "Pack",
          dueOffset: -2,
          fromEnd: false,
          showDays: 1,
          estimateMinutes: null,
          steps: [],
          tagIds: [],
          waitsFor: [],
        },
      ],
    });
    expect(await res.json()).toMatchObject({ title: "New", kind: "holiday" });
  });
});

describe("the title", () => {
  const head = (rename: boolean) =>
    renderToStaticMarkup(
      createElement(
        MemoryRouter,
        null,
        createElement(PageHead, {
          title: "Water the plants",
          back: { to: "/list", label: "List" },
          ...(rename ? { rename: { path: "/chores/1", field: "title" as const } } : {}),
        }),
      ),
    );

  it("is a heading, with a pencil beside it that says what it renames", () => {
    expect(head(true)).toContain(">Water the plants</h1><button");
    expect(head(true)).toContain('aria-label="Rename Water the plants"');
  });

  it("has no pencil where the name can't change", () => {
    expect(head(false)).not.toContain("<button");
  });

  it("saves only a name that is new, on one line", () => {
    expect(newName("  ", "Old")).toBeNull();
    expect(newName(" Old ", "Old")).toBeNull();
    expect(newName("New\r\nname ", "Old")).toBe("New name");
  });

  it("makes a form wait for a name on its way", async () => {
    expect(await nameSaved()).toBe(true);
    trackName(Promise.resolve(false));
    expect(await nameSaved()).toBe(false);
    expect(await nameSaved()).toBe(true);
  });
});
