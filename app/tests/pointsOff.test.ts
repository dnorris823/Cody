// Points and perks stay hidden until a person turns them on (issue 182). What
// the server says, and that no list on screen skips the check. Invented data.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { systemPrompt } from "../server/agent/chat.ts";
import { codyTools } from "../server/agent/tools.ts";
import type { Calendar } from "../server/calendar.ts";
import { buyPerk, createPerk } from "../server/perks.ts";
import * as repo from "../server/repo.ts";
import { withoutPoints } from "../shared/history.ts";
import type { ResolvedSetting } from "../shared/settings.ts";
import type { Chore, ChoreDone, HistoryEntry, Me, Points, User } from "../shared/types.ts";
import type { ThemeParts } from "../src/themes/parts.ts";
import { makeApp, showPoints, testConfig } from "./helpers.ts";

const me = {
  id: 1,
  name: "Alex",
  tailscaleLogin: null,
  color: "teal",
  showsPoints: false,
};
const look = vi.hoisted(() => ({ parts: {} as unknown, touches: {}, mode: "light" }));
vi.mock("../src/themes/LookProvider.tsx", () => ({
  useLook: () => look,
  LookProvider: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("../src/lib/session.tsx", () => ({
  useSession: () => ({ me, users: [me], userById: () => me }),
  useShowsPoints: () => me.showsPoints,
  SessionProvider: ({ children }: { children: ReactNode }) => children,
}));
const { Screen } = await import("../src/App.tsx");
const { usePages } = await import("../src/lib/usePages.ts");
const { PointsChip } = await import("../src/components/PointsChip.tsx");
const { tagRules } = await import("../src/components/Tags.tsx");

let t: ReturnType<typeof makeApp>;
beforeEach(() => {
  t = makeApp();
});

const chore = (title: string, assigneeId: number | null = null) =>
  repo.createChore(t.db, { userId: t.alex.id, via: "app" }, testConfig.timezone, {
    title,
    areaId: null,
    assigneeId,
    cadence: "daily",
  });
const turnOn = (user: User, value: boolean | null = true) =>
  t.request(user, "/api/settings/showPoints", "PUT", { scope: "mine", value });
const done = (user: User, id: number) =>
  t.json<ChoreDone>(t.request(user, `/api/chores/${id}/done`, "POST"));
const history = (user: User, query = "") =>
  t.json<HistoryEntry[]>(t.request(user, `/api/history${query}`));
const summaries = async (user: User) => (await history(user)).map((h) => h.summary);

describe("the setting", () => {
  it("starts off, and belongs to one person", async () => {
    expect(await t.json<Me>(t.request(t.alex, "/api/me"))).toMatchObject({ showsPoints: false });
    expect((await turnOn(t.alex)).status).toBe(200);
    expect(await t.json<Me>(t.request(t.alex, "/api/me"))).toMatchObject({ showsPoints: true });
    expect(await t.json<Me>(t.request(t.sam, "/api/me"))).toMatchObject({ showsPoints: false });
  });

  it("has no family default, so nobody turns it on for someone else", async () => {
    const res = await t.request(t.alex, "/api/settings/showPoints", "PUT", {
      scope: "family",
      value: true,
    });
    expect(res.status).toBe(400);
    const settings = await t.json<ResolvedSetting[]>(t.request(t.sam, "/api/settings"));
    expect(settings.find((s) => s.key === "showPoints")?.effective).toBe(false);
  });

  it("keeps counting while it is off, and shows the whole balance once on", async () => {
    const first = await done(t.alex, chore("Dishes").id);
    expect(first.pointsEarned).toBe(0);
    const { balances } = await t.json<Points>(t.request(t.alex, "/api/points"));
    expect(balances).toEqual([{ userId: t.alex.id, points: 2 }]);
    await turnOn(t.alex);
    const second = await done(t.alex, chore("Bottles").id);
    expect(second.pointsEarned).toBe(2);
    const after = await t.json<Points>(t.request(t.alex, "/api/points"));
    expect(after.balances).toEqual([{ userId: t.alex.id, points: 4 }]);
  });
});

describe("history with points off", () => {
  it("says what was done and not what it paid", async () => {
    await done(t.alex, chore("Dishes").id);
    showPoints(t.db, t.alex);
    expect((await summaries(t.alex))[0]).toBe('Alex did "Dishes" for 2 points');
    expect((await summaries(t.sam))[0]).toBe('Alex did "Dishes"');
  });

  it("leaves out perks on sale and bought, and keeps one that was used", async () => {
    const actor = { userId: t.alex.id, via: "app" as const };
    const perk = createPerk(t.db, actor, { title: "Pick the movie", price: 1 });
    await done(t.alex, chore("Dishes").id);
    const bought = buyPerk(t.db, actor, perk.id, testConfig.timezone);
    await t.request(t.alex, `/api/perks/owned/${bought.id}/use`, "POST");
    const seen = await summaries(t.sam);
    expect(seen[0]).toBe('Alex used "Pick the movie"');
    expect(seen.filter((s) => s.includes("Pick the movie"))).toHaveLength(1);
    expect(await history(t.sam, "?q=bought")).toEqual([]);
  });

  it("rewrites a tag's points and nothing else", () => {
    const line = (entity: string, summary: string) =>
      withoutPoints({ entity, action: "update", summary });
    expect(line("tag", "The Errand tag now adds 2 points")).toBe("Changed the Errand tag");
    expect(line("tag", "Undid: The Errand tag no longer adds points")).toBe(
      "Undid: Changed the Errand tag",
    );
    expect(line("tag", "Renamed the Errand tag to Outside")).toBe(
      "Renamed the Errand tag to Outside",
    );
    // A task done late says what it moved after what it paid.
    expect(line("chore", 'Sam did "Pick the dates" for 1 point. 2 tasks moved later')).toBe(
      'Sam did "Pick the dates". 2 tasks moved later',
    );
    expect(line("note", "Saved a note for 3 points")).toBe("Saved a note for 3 points");
  });
});

describe("a perk that needs someone who has perks off", () => {
  const subscribe = (...people: User[]) => {
    for (const user of people) {
      t.db
        .prepare(
          "INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, created_at) VALUES (?, ?, 'k', 'a', 'x')",
        )
        .run(user.id, `https://push.example.com/${user.name}`);
    }
  };

  it("tells them when it is used, and says nothing when it is bought or offered", async () => {
    subscribe(t.alex, t.sam);
    showPoints(t.db, t.alex);
    const actor = { userId: t.alex.id, via: "app" as const };
    // Sam wanted these once. They have no effect while Sam has perks off.
    for (const key of ["notifyOnPerkBought", "notifyOnNewPerks"]) {
      repo.setSetting(t.db, actor, { userId: t.sam.id }, key, true);
    }
    repo.setSetting(t.db, actor, { userId: t.sam.id }, "notifyOnPerkUsed", false);
    const perk = createPerk(t.db, actor, { title: "Skip dishes for a night", price: 1 });
    await t.request(t.alex, "/api/perks/offers", "POST", {
      span: "week",
      items: [{ perkId: null, title: "Pick the movie", price: 5 }],
    });
    await done(t.alex, chore("Dishes").id);
    const bought = await t.json<{ id: number }>(
      t.request(t.alex, `/api/perks/${perk.id}/buy`, "POST"),
    );
    await t.settle();
    expect(t.notifier.sent).toEqual([]);

    await t.request(t.alex, `/api/perks/owned/${bought.id}/use`, "POST");
    await t.settle();
    expect(t.notifier.sent).toEqual([
      {
        endpoint: "https://push.example.com/Sam",
        message: expect.objectContaining({
          title: "Alex used: Skip dishes for a night",
          body: "Alex earned this by doing chores. Time to honor it.",
          url: "/history",
        }),
      },
    ]);
  });
});

describe("Cody's chat with points off", () => {
  const call = async (user: User, name: string) => {
    const tool = codyTools({
      db: t.db,
      timezone: testConfig.timezone,
      notifier: t.notifier,
      calendar: {} as Calendar,
      user,
    }).find((x) => x.name === name);
    // biome-ignore lint/suspicious/noExplicitAny: these take no input here
    const result = await tool?.handler({} as any, undefined);
    const [content] = result?.content ?? [];
    const text = content?.type === "text" ? content.text : "";
    return { description: tool?.description ?? "", text };
  };

  it("gives the model no points to mention", async () => {
    chore("Dishes");
    for (const name of ["list_chores", "list_tags", "recent_history"]) {
      const off = await call(t.alex, name);
      expect(off.description + off.text).not.toMatch(/point|pays/i);
    }
    showPoints(t.db, t.alex);
    expect((await call(t.alex, "list_chores")).text).toContain('"points":2');
    expect((await call(t.alex, "list_tags")).text).toContain('"points":1');
  });

  it("tells the model to leave them out", () => {
    const say = (on: boolean) =>
      systemPrompt([t.alex], t.alex, testConfig.timezone, null, null, on);
    expect(say(false)).toContain("Alex has points and perks turned off");
    expect(say(true)).not.toMatch(/points|perks/);
  });
});

describe("the screen with points off", () => {
  const draw = (path: string) =>
    renderToStaticMarkup(createElement(StaticRouter, { location: path }, createElement(Screen)));
  const shown = (on: boolean) => {
    me.showsPoints = on;
  };
  beforeEach(() => shown(false));

  /** The pages this person has. The House page lists them. */
  const listed = () =>
    renderToStaticMarkup(
      createElement(() =>
        usePages()
          .map((p) => p.path)
          .join(" "),
      ),
    );

  it("has no Perks link, and no Perks page", () => {
    look.parts = {} satisfies ThemeParts;
    expect(listed()).not.toContain("/perks");
    expect(draw("/perks")).not.toContain("<h1>");
    shown(true);
    expect(listed()).toContain("/perks");
    expect(draw("/perks")).toContain("<h1>Perks</h1>");
  });

  it("draws no chip, and a tag says nothing about points", () => {
    const item = { ...chore("Dishes") } as Chore;
    const chip = () => renderToStaticMarkup(createElement(PointsChip, { chore: item }));
    expect(chip()).toBe("");
    shown(true);
    expect(chip()).toContain("2 pts");
    expect(tagRules({ points: 2, goesFirst: true }, false)).toBe("Goes first");
    expect(tagRules({ points: 2, goesFirst: false }, false)).toBe("Just a label");
    expect(tagRules({ points: 2, goesFirst: true }, true)).toBe("Adds 2 points, goes first");
  });

  // A theme can bring its own bars and its own chore row, so look at the source.
  it("goes through the check wherever the frontend reads pages or points", () => {
    const src = join(import.meta.dirname, "..", "src");
    const files = readdirSync(src, { recursive: true, encoding: "utf8" })
      .map((f) => f.replaceAll("\\", "/"))
      .filter((f) => /\.tsx?$/.test(f));
    const using = (pattern: RegExp) =>
      files.filter((f) => pattern.test(readFileSync(join(src, f), "utf8"))).sort();
    // usePages leaves out the hidden pages. These read the whole registry to route,
    // to match an address and to name the page the chat is on.
    expect(using(/from ".*pages\/registry\.tsx"|from "\.\/registry\.tsx"/)).toEqual([
      "App.tsx",
      "components/Menu.tsx",
      "components/PageLink.tsx",
      "lib/useChat.ts",
      "lib/usePages.ts",
    ]);
    // Everything that reads what a chore pays, or a person's balance.
    for (const f of using(/\bpoints\.(now|lines|paid|tomorrow|cap)\b|api<Points>/)) {
      // The Perks page is behind the route, and points.ts only words what it is given.
      if (["pages/PerksPage.tsx", "lib/points.ts"].includes(f)) continue;
      expect(readFileSync(join(src, f), "utf8"), f).toMatch(/[uU]seShowsPoints|me\.showsPoints/);
    }
  });
});
