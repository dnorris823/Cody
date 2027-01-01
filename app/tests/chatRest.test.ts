// The rest of what the chat does like the pages: dinners, stores, tags, perks, settings, briefs,
// what Cody made, and the Sunday reset. Invented people and food.

import { beforeEach, describe, expect, it } from "vitest";
import { withAsking } from "../server/agent/asking.ts";
import { OFF_LIMITS } from "../server/agent/personTools.ts";
import { codyTools } from "../server/agent/tools.ts";
import { readForm } from "../server/briefForms.ts";
import { calendarFor } from "../server/calendar.ts";
import { localDate } from "../server/dates.ts";
import { googleFor } from "../server/google.ts";
import { listStores } from "../server/groceries.ts";
import { foodsToAvoid, listMeals } from "../server/meals.ts";
import { listNotes } from "../server/notes.ts";
import { balanceOf, ownedPerks } from "../server/perks.ts";
import * as repo from "../server/repo.ts";
import { lastReset } from "../server/reset.ts";
import { usualEvenings } from "../server/tonight.ts";
import { resetWeekOf } from "../shared/reset.ts";
import type { User } from "../shared/types.ts";
import { makeApp, testConfig } from "./helpers.ts";

const tz = testConfig.timezone;
const calendar = calendarFor(googleFor(null, "unused"), tz);
let t: ReturnType<typeof makeApp>;
beforeEach(() => {
  t = makeApp();
});

const toolsOf = (user: User) =>
  codyTools({ db: t.db, timezone: tz, notifier: t.notifier, calendar, user });
const chat =
  (user: User) =>
  async (name: string, args: Record<string, unknown> = {}) => {
    const found = toolsOf(user).find((x) => x.name === name);
    if (!found) throw new Error(`no tool ${name}`);
    // biome-ignore lint/suspicious/noExplicitAny: each tool checks its own input
    const result = (await found.handler(args as any, undefined)) as any;
    const text = result.content[0].text as string;
    return result.isError ? { error: text } : JSON.parse(text);
  };
const setting = (user: User, key: string) =>
  repo.resolveSettings(t.db, user.id).find((s) => s.key === key);

describe("what costs money", () => {
  it("isn't the chat's to change", async () => {
    const use = chat(t.alex);
    for (const key of OFF_LIMITS) {
      const before = setting(t.alex, key)?.effective;
      const said = await use("change_setting", { key, value: key === "monthlyLimit" ? 900 : "x" });
      expect(said.error).toContain("costs money");
      expect(setting(t.alex, key)?.effective).toBe(before);
    }
    const listed = (await use("list_settings")).map((s: { key: string }) => s.key);
    expect(listed.filter((k: string) => (OFF_LIMITS as string[]).includes(k))).toEqual([]);
  });

  it("has no model in the brief's tool", () => {
    const brief = toolsOf(t.alex).find((x) => x.name === "change_brief_setup");
    expect(Object.keys(brief?.inputSchema ?? {})).not.toContain("model");
    expect(Object.keys(brief?.inputSchema ?? {})).not.toContain("effort");
  });
});

describe("settings", () => {
  it("changes one for the person, or for everybody when they say so", async () => {
    await chat(t.alex)("change_setting", { key: "noteFading", value: "stay" });
    expect(setting(t.alex, "noteFading")?.mine).toBe("stay");
    expect(setting(t.sam, "noteFading")?.effective).toBe("fade");
    await chat(t.alex)("change_setting", { key: "noteFading", value: "ask", whole_family: true });
    expect(setting(t.sam, "noteFading")?.effective).toBe("ask");
    const wrong = await chat(t.alex)("change_setting", { key: "noteFading", value: "never" });
    expect(wrong.error).toContain("takes one of");
    expect((await chat(t.alex)("change_setting", { key: "nope", value: 1 })).error).toBeTruthy();
  });

  it("asks before it changes when it asks", async () => {
    const asks: string[] = [];
    const { tools } = withAsking(
      toolsOf(t.alex),
      { db: t.db, timezone: tz, user: t.alex },
      { asks: "undo", onDid: () => {}, onAsk: (a) => asks.push(a.says) },
    );
    const change = tools.find((x) => x.name === "change_setting");
    // biome-ignore lint/suspicious/noExplicitAny: the tool checks its own input
    await change?.handler({ key: "chatAsks", value: "never" } as any, undefined);
    expect(asks).toHaveLength(1);
    expect(setting(t.alex, "chatAsks")?.effective).not.toBe("never");
  });

  it("changes the evenings that are said, and only those", async () => {
    const before = usualEvenings(t.db, t.alex.id);
    await chat(t.alex)("change_usual_evenings", { days: [{ weekday: "tuesday", minutes: 5 }] });
    const after = usualEvenings(t.db, t.alex.id);
    expect(after[2]).toBe(5);
    expect(after.filter((_, i) => i !== 2)).toEqual(before.filter((_, i) => i !== 2));
  });
});

describe("briefs", () => {
  it("changes only what is said, for the person alone", async () => {
    const use = chat(t.alex);
    await use("change_brief_setup", {
      kind: "morning",
      days: ["monday", "friday"],
      parts: [{ part: "fun", on: true }],
      web_topics: ["ferry news"],
    });
    const form = readForm(t.db, t.alex.id, "morning");
    expect(form).toMatchObject({ days: [1, 5], topics: ["ferry news"], model: null });
    expect(form.parts).toMatchObject({ fun: true, topics: true });
    expect(readForm(t.db, t.sam.id, "morning").topics).toEqual([]);
    const setup = await use("read_brief_setup", { kind: "morning" });
    expect(setup.parts.find((p: { part: string }) => p.part === "fun").on).toBe(true);
    const wrong = { kind: "morning", parts: [{ part: "nope", on: true }] };
    expect((await use("change_brief_setup", wrong)).error).toBeTruthy();
  });
});

describe("dinners, stores and tags", () => {
  it("adds a dinner, changes one thing in it and removes it", async () => {
    const use = chat(t.alex);
    const meal = await use("save_dinner", {
      name: "Bean soup",
      ingredients: [{ name: "White beans", amount: "2 cans" }],
      minutes: 30,
    });
    await use("save_dinner", { dinner_id: meal.id, minutes: 40, careful: "Safe for everyone" });
    const [now] = listMeals(t.db, localDate(new Date(), tz));
    expect(now).toMatchObject({ name: "Bean soup", minutes: 40 });
    expect(now?.ingredients).toHaveLength(1);
    // Cody never says that a food is safe.
    expect(now?.careful ?? "").not.toMatch(/safe/i);
    const bad = await use("save_dinner", { dinner_id: meal.id, link: "javascript:alert(1)" });
    expect(bad.error).toBeTruthy();
    await use("delete_dinner", { dinner_id: meal.id });
    expect(listMeals(t.db, localDate(new Date(), tz))).toEqual([]);
  });

  it("writes the foods to avoid, and keeps them out of the history", async () => {
    await chat(t.alex)("set_foods_to_avoid", { foods: "peanuts" });
    expect(foodsToAvoid(t.db)).toBe("peanuts");
    const lines = repo.listHistory(t.db, 50, t.alex.id).map((h) => h.summary);
    expect(lines.join(" ")).not.toContain("peanuts");
  });

  it("keeps the stores and the tags", async () => {
    const use = chat(t.alex);
    const store = await use("change_store", { name: "Corner shop" });
    await use("change_store", { store_id: store.id, name: "Corner market" });
    expect(listStores(t.db).map((s) => s.name)).toContain("Corner market");
    await use("delete_store", { store_id: store.id });
    expect(listStores(t.db).map((s) => s.name)).not.toContain("Corner market");
    const tag = await use("change_tag", { name: "Noisy" });
    await use("change_tag", { tag_id: tag.id, goes_first: true });
    expect(repo.listTags(t.db).find((x) => x.name === "Noisy")?.goesFirst).toBe(true);
    await use("delete_tag", { tag_id: tag.id });
    expect(repo.listTags(t.db).some((x) => x.name === "Noisy")).toBe(false);
  });
});

describe("perks", () => {
  it("are there only for somebody who turned them on", async () => {
    expect(toolsOf(t.alex).some((x) => x.name.includes("perk"))).toBe(false);
    repo.setSetting(
      t.db,
      { userId: t.alex.id, via: "app" },
      { userId: t.alex.id },
      "showPoints",
      true,
    );
    const use = chat(t.alex);
    const perk = await use("change_perk", { title: "Pick the movie", price: 5 });
    expect((await use("use_perk", { what: "buy", perk_id: perk.id })).error).toBeTruthy();
    expect(balanceOf(t.db, t.alex.id)).toBe(0);
    expect(ownedPerks(t.db, t.alex.id)).toEqual([]);
    expect((await use("use_perk", { what: "use", owned_id: 1 })).error).toBe(
      "They don't own that one.",
    );
    expect((await use("list_perks")).onSale).toHaveLength(1);
    await use("delete_perk", { perk_id: perk.id });
    expect((await use("list_perks")).onSale).toEqual([]);
  });
});

describe("the Sunday reset in the chat", () => {
  it("gives the agenda, and saves the week once they are through", async () => {
    const use = chat(t.alex);
    const week = resetWeekOf(localDate(new Date(), tz));
    const agenda = await use("reset_agenda");
    expect(agenda).toMatchObject({ weekOf: week, done: null, ideas: [] });
    expect(agenda.calendar).toBeUndefined();
    await use("finish_reset", { summary: "- A calm week" });
    expect(lastReset(t.db, week)?.userId).toBe(t.alex.id);
    expect(listNotes(t.db)[0]?.body).toContain("A calm week");
  });
});

describe("what Cody made", () => {
  it("is listed, kept and removed", async () => {
    const use = chat(t.alex);
    const [mop, dust] = [
      await use("add_chore", { title: "Mop", cadence: "weekly" }),
      await use("add_chore", { title: "Dust", cadence: "weekly" }),
    ];
    expect((await use("list_to_check")).chore).toHaveLength(2);
    await use("keep_made", { items: [{ kind: "chore", id: mop.id }] });
    await use("delete_made", { kind: "chore", id: dust.id });
    expect((await use("list_to_check")).chore).toEqual([]);
    expect(repo.listChores(t.db, tz, null).map((c) => c.title)).toEqual(["Mop"]);
  });
});
