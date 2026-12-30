// Feedback from the app to GitHub. Invented people, a fake GitHub and a fake model.

import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { QueryFn } from "../server/agent/chat.ts";
import { codyTools } from "../server/agent/tools.ts";
import { createApp } from "../server/app.ts";
import { saveAttachment } from "../server/attachments.ts";
import { calendarFor } from "../server/calendar.ts";
import {
  feedbackDir,
  followUp,
  githubIssues,
  type Issues,
  sendWaiting,
} from "../server/feedback.ts";
import { googleFor } from "../server/google.ts";
import * as repo from "../server/repo.ts";
import {
  type FeedbackDraft,
  type FeedbackSent,
  inert,
  namesIn,
  ownersIn,
} from "../shared/feedback.ts";
import type { HistoryEntry, User } from "../shared/types.ts";
import { makeApp, testConfig } from "./helpers.ts";

const place = { page: "Meals", theme: "Just a list", screen: "phone" };
const item = {
  kind: "change",
  area: "frontend",
  title: "Make the text bigger",
  body: "It is hard to read.",
  sameAs: null,
};
let t: ReturnType<typeof makeApp>;
/** A data folder of its own for each test, because screenshots are files. */
let dataDir: string;
let dir: string;
beforeEach(() => {
  t = makeApp();
  dataDir = mkdtempSync(join(tmpdir(), "cody-feedback-"));
  dir = feedbackDir(dataDir);
});
afterEach(() => rmSync(dataDir, { recursive: true, force: true }));

function fakeModel(answer: unknown, seen: string[] = []): QueryFn {
  return ((call: { prompt: string }) => {
    seen.push(call.prompt);
    return (async function* () {
      yield {
        type: "assistant",
        message: { content: [{ type: "text", text: JSON.stringify(answer) }] },
      };
      yield {
        type: "result",
        subtype: "success",
        num_turns: 1,
        total_cost_usd: 0.01,
        usage: {
          input_tokens: 900,
          output_tokens: 200,
          cache_read_input_tokens: 0,
          cache_creation_input_tokens: 0,
        },
      };
    })();
  }) as unknown as QueryFn;
}

function fakeGithub() {
  const made: Array<{ title: string; body: string; labels: string[] }> = [];
  const comments: Array<{ number: number; body: string }> = [];
  const closed = new Map<number, { at: string; done: boolean }>();
  const state = { down: false };
  const issues: Issues = {
    async create(issue) {
      if (state.down) throw new Error("GitHub answered 503");
      made.push(issue);
      return {
        number: 100 + made.length,
        url: `https://github.com/x/y/issues/${100 + made.length}`,
      };
    },
    async comment(number, body) {
      comments.push({ number, body });
      return { number, url: `https://github.com/x/y/issues/${number}` };
    },
    closed: async (number) => closed.get(number) ?? null,
  };
  return { issues, made, comments, closed, state };
}

const calendar = calendarFor(googleFor(null, "unused"), testConfig.timezone);
function call(issues: Issues | null, model?: QueryFn) {
  const config = { ...testConfig, dataDir, anthropicApiKey: model ? "invented" : null };
  const app = createApp(t.db, config, t.notifier, calendar, model, null, undefined, null, issues);
  return (user: User, path: string, body: unknown) =>
    app.request(`/api${path}`, {
      method: "POST",
      headers: {
        "tailscale-user-login": user.tailscaleLogin ?? "",
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
    });
}
const sentOf = async (res: Response) => ((await res.json()) as { sent: FeedbackSent[] }).sent;

describe("sorting", () => {
  it("makes one issue for each thing, and keeps nothing yet", async () => {
    const model = fakeModel({
      issues: [
        { kind: "remove", area: "frontend", title: "Remove the weather", body: "Not wanted." },
        { kind: "nonsense", area: "moon", title: "Bigger text", body: "Small now." },
      ],
    });
    const res = await call(null, model)(t.sam, "/feedback/draft", { words: "less stuff", place });
    const draft = await t.json<FeedbackDraft>(res);
    expect(draft.plain).toBe(false);
    expect(draft.items.map((i) => [i.kind, i.area])).toEqual([
      ["remove", "frontend"],
      ["change", null],
    ]);
    expect(t.db.prepare("SELECT count(*) AS n FROM feedback").get()).toEqual({ n: 0 });
    const runs = JSON.stringify(t.db.prepare("SELECT * FROM agent_runs").all());
    expect(runs).toContain("feedback");
    expect(runs).not.toContain("less stuff");
  });

  it("takes out names the model left in", async () => {
    repo.createChore(t.db, { userId: t.alex.id, via: "app" }, testConfig.timezone, {
      title: "Wash Robin's bottles",
      areaId: null,
      assigneeId: null,
      cadence: "daily",
    });
    const model = fakeModel({
      issues: [{ kind: "bug", area: null, title: "Sam can't tick it", body: "Robin is asleep." }],
    });
    const res = await call(null, model)(t.sam, "/feedback/draft", { words: "it broke", place });
    const { items } = await t.json<FeedbackDraft>(res);
    expect(items[0]).toMatchObject({ title: "Someone can't tick it", body: "Someone is asleep." });
  });

  it("hands back their own words when Cody can't sort them", async () => {
    const words = "The font is tiny. Please fix.";
    for (const model of [undefined, fakeModel("sorry")]) {
      const res = await call(null, model)(t.sam, "/feedback/draft", { words, place });
      const draft = await t.json<FeedbackDraft>(res);
      expect(draft).toMatchObject({
        plain: true,
        items: [{ title: "The font is tiny.", body: words }],
      });
    }
  });
});

describe("sending", () => {
  it("files what they approved, with labels and without saying who", async () => {
    const hub = fakeGithub();
    const sent = await sentOf(await call(hub.issues)(t.sam, "/feedback", { items: [item], place }));
    expect(sent).toEqual([{ title: item.title, url: "https://github.com/x/y/issues/101" }]);
    expect(hub.made[0]?.labels).toEqual(["feedback", "enhancement", "frontend"]);
    expect(hub.made[0]?.body).toContain("the page Meals, in the theme Just a list, on a phone");
    expect(JSON.stringify(hub.made)).not.toMatch(/Sam|sam@/);
    const [entry] = await t.json<HistoryEntry[]>(t.request(t.alex, "/api/history"));
    expect(entry?.summary).toBe('Sent feedback: "Make the text bigger"');
  });

  it("refuses a name, a town or a secret, and saves none of it", async () => {
    const hub = fakeGithub();
    const post = call(hub.issues);
    const bad = [
      { ...item, body: "Alex hates it." },
      { ...item, title: "Mail sam@example.com" },
      { ...item, body: "Write to robin@example.org." },
      { ...item, body: "Call 555-010-1234." },
      { ...item, body: "My card is 4111 1111 1111 1111" },
    ];
    for (const one of bad) {
      expect((await post(t.sam, "/feedback", { items: [item, one], place })).status).toBe(422);
    }
    expect(hub.made).toEqual([]);
    expect(t.db.prepare("SELECT count(*) AS n FROM feedback").get()).toEqual({ n: 0 });
  });

  it("puts the same wish under the first one", async () => {
    const hub = fakeGithub();
    const post = call(hub.issues);
    await post(t.sam, "/feedback", { items: [item], place });
    await post(t.alex, "/feedback", { items: [{ ...item, sameAs: 101 }], place });
    // A number that isn't one of ours makes a new issue.
    await post(t.alex, "/feedback", { items: [{ ...item, sameAs: 7 }], place });
    expect(hub.comments.map((c) => c.number)).toEqual([101]);
    expect(hub.made).toHaveLength(2);
  });

  it("keeps it while GitHub is away, and sends it once later", async () => {
    const hub = fakeGithub();
    hub.state.down = true;
    const sent = await sentOf(await call(hub.issues)(t.sam, "/feedback", { items: [item], place }));
    expect(sent[0]?.url).toBeNull();
    hub.state.down = false;
    await Promise.all([sendWaiting(t.db, hub.issues), sendWaiting(t.db, hub.issues)]);
    expect(hub.made).toHaveLength(1);
  });

  it("waits without a key", async () => {
    const sent = await sentOf(await call(null)(t.sam, "/feedback", { items: [item], place }));
    expect(sent[0]?.url).toBeNull();
  });
});

describe("screenshots", () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
  const upload = (user: User, name = "Sam at school.png", bytes = png) =>
    saveAttachment(t.db, user.id, name, bytes).id;
  const send = (hub: ReturnType<typeof fakeGithub>, user: User, ids: number[], items = [item]) =>
    call(hub.issues)(user, "/feedback", { items, place, attachmentIds: ids });

  it("stay in Cody, and the issue only names them", async () => {
    const hub = fakeGithub();
    await send(hub, t.sam, [upload(t.sam), upload(t.sam)], [item, { ...item, title: "Two" }]);
    expect(readdirSync(dir)).toEqual(["feedback-1-1.png", "feedback-1-2.png"]);
    expect(readFileSync(join(dir, "feedback-1-1.png"))).toEqual(png);
    for (const { body } of hub.made) {
      expect(body).toContain("Screenshots: feedback-1-1.png, feedback-1-2.png.");
      expect(body).not.toMatch(/Sam|school/);
    }
    expect(hub.made).toHaveLength(2);
    // The upload itself is gone, so there is one copy.
    expect(t.db.prepare("SELECT count(*) AS n FROM chat_attachments").get()).toEqual({ n: 0 });
  });

  it("can't be somebody else's, or anything but a picture", async () => {
    const hub = fakeGithub();
    const text = upload(t.sam, "list.txt", Buffer.from("milk"));
    expect((await send(hub, t.alex, [upload(t.sam)])).status).toBe(404);
    expect((await send(hub, t.sam, [text])).status).toBe(422);
    expect(hub.made).toEqual([]);
    expect(existsSync(dir)).toBe(false);
  });

  it("leave nothing behind when the text is refused", async () => {
    const hub = fakeGithub();
    const res = await send(hub, t.sam, [upload(t.sam)], [{ ...item, body: "Alex hates it." }]);
    expect(res.status).toBe(422);
    expect(existsSync(dir)).toBe(false);
  });

  it("go once every issue that names them is settled", async () => {
    const hub = fakeGithub();
    await send(hub, t.sam, [upload(t.sam)], [item, { ...item, title: "Two" }]);
    const look = () =>
      followUp(
        t.db,
        hub.issues,
        t.notifier,
        testConfig.timezone,
        new Date("2026-12-31T20:00:00Z"),
        new Date("2026-12-31T19:40:00Z"),
        dir,
      );
    hub.closed.set(101, { at: "2026-12-31T19:30:00Z", done: true });
    await look();
    expect(readdirSync(dir)).toHaveLength(1);
    hub.closed.set(102, { at: "2026-12-31T19:30:00Z", done: false });
    await look();
    expect(readdirSync(dir)).toEqual([]);
  });

  it("go to the model when Cody sorts the words", async () => {
    const seen: unknown[] = [];
    const answer = { issues: [{ kind: "bug", area: null, title: "It overlaps", body: "See it." }] };
    const model = fakeModel(answer, seen as string[]);
    const body = { words: "looks odd", place, attachmentIds: [upload(t.sam)] };
    await call(null, model)(t.sam, "/feedback/draft", body);
    const sent = [];
    for await (const m of seen[0] as AsyncIterable<{ message: { content: unknown[] } }>)
      sent.push(m);
    expect(JSON.stringify(sent[0]?.message.content)).toContain('"type":"image"');
  });
});

describe("in the chat", () => {
  const tools = (shown: unknown[]) => {
    const list = codyTools({
      db: t.db,
      timezone: testConfig.timezone,
      notifier: t.notifier,
      calendar,
      user: t.sam,
      onFeedback: (...said) => shown.push(said),
    });
    return async (name: string, args: Record<string, unknown> = {}) => {
      // biome-ignore lint/suspicious/noExplicitAny: each tool checks its own input
      const result: any = await list.find((x) => x.name === name)?.handler(args as any, undefined);
      return result.content[0].text as string;
    };
  };

  it("writes it up without names, and sends nothing", async () => {
    const shown: unknown[] = [];
    const said = await tools(shown)("draft_feedback", {
      issues: [{ kind: "remove", title: "Sam wants no weather", body: "Alex agrees.", same_as: 7 }],
      with_screenshots: true,
    });
    expect(JSON.parse(said)).toMatchObject({ sent: false });
    expect(shown).toEqual([
      [
        [
          {
            kind: "remove",
            area: null,
            title: "Someone wants no weather",
            body: "Someone agrees.",
            sameAs: null,
          },
        ],
        true,
      ],
    ]);
    expect(t.db.prepare("SELECT count(*) AS n FROM feedback").get()).toEqual({ n: 0 });
  });

  it("knows what was asked for and isn't done", async () => {
    await call(fakeGithub().issues)(t.sam, "/feedback", { items: [item], place });
    expect(JSON.parse(await tools([])("list_feedback"))).toEqual([
      { number: 101, title: item.title },
    ]);
  });
});

describe("when it is live", () => {
  const noon = new Date("2026-12-31T20:00:00Z");
  const look = (hub: ReturnType<typeof fakeGithub>, started: string, now = noon) =>
    followUp(t.db, hub.issues, t.notifier, testConfig.timezone, now, new Date(started), dir);
  const phone = (user: User) =>
    t.request(user, "/api/push/subscriptions", "POST", {
      endpoint: `https://push.example/${user.id}`,
      keys: { p256dh: "k", auth: "a" },
    });

  it("tells the writer once, after the restart that brings it", async () => {
    const hub = fakeGithub();
    await phone(t.sam);
    await phone(t.alex);
    await call(hub.issues)(t.sam, "/feedback", { items: [item], place });
    await look(hub, "2026-12-31T19:00:00Z");
    expect(t.notifier.sent).toEqual([]);
    hub.closed.set(101, { at: "2026-12-31T19:30:00Z", done: true });
    await look(hub, "2026-12-31T19:00:00Z");
    expect(t.notifier.sent).toEqual([]);
    await look(hub, "2026-12-31T19:40:00Z", new Date("2027-01-01T08:00:00Z"));
    expect(t.notifier.sent).toEqual([]);
    await look(hub, "2026-12-31T19:40:00Z");
    await look(hub, "2026-12-31T19:40:00Z");
    expect(t.notifier.sent.map((s) => [s.endpoint, s.message.title, s.message.body])).toEqual([
      ["https://push.example/2", "Your feedback is live", item.title],
    ]);
  });

  it("says nothing about one that won't be done", async () => {
    const hub = fakeGithub();
    await phone(t.sam);
    await call(hub.issues)(t.sam, "/feedback", { items: [item], place });
    hub.closed.set(101, { at: "2026-12-31T18:00:00Z", done: false });
    await look(hub, "2026-12-31T19:00:00Z");
    expect(t.notifier.sent).toEqual([]);
    expect(t.db.prepare("SELECT state FROM feedback").get()).toEqual({ state: "dropped" });
  });
});

describe("GitHub", () => {
  it("gets the key in a header, and an error says only its number", async () => {
    const asked: Array<[string, RequestInit]> = [];
    const answer = (status: number, body: unknown) =>
      (async (url: string, init: RequestInit) => {
        asked.push([url, init]);
        return new Response(JSON.stringify(body), { status });
      }) as unknown as typeof fetch;
    const hub = (status: number, body: unknown) =>
      githubIssues({ token: "invented-key", repo: "x/y" }, answer(status, body));
    const made = await hub(201, { number: 5 }).create({ title: "a", body: "b", labels: [] });
    expect(made).toEqual({ number: 5, url: "https://github.com/x/y/issues/5" });
    expect(asked[0]?.[0]).toBe("https://api.github.com/repos/x/y/issues");
    expect(asked[0]?.[1].headers).toMatchObject({ authorization: "Bearer invented-key" });
    await expect(hub(422, { message: "secret words" }).comment(5, "b")).rejects.toThrow(
      /^GitHub answered 422$/,
    );
  });
});

describe("the text", () => {
  it("does nothing on GitHub but be read", () => {
    expect(inert("Hi @someone, ![x](https://a.b/c.png) <!-- hidden --> bye")).toBe(
      "Hi someone, [x](https://a.b/c.png)  bye",
    );
  });

  it("knows a name from a holiday and from part of a word", () => {
    expect(ownersIn(["Clean Robin's chair", "Valentine's dinner", "Kid's room"])).toEqual([
      "Robin",
    ]);
    expect(namesIn("The same sample. Sam?", ["Sam"])).toEqual(["Sam"]);
    expect(namesIn("The same sample.", ["Sam"])).toEqual([]);
  });
});
