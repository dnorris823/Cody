// The service worker's notification handling, run in a sandbox with a fake
// `self`. It checks buttons, and that older notifications still open the app.

import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { beforeEach, describe, expect, it } from "vitest";

type Handler = (event: Record<string, unknown>) => void;

interface Shown {
  title: string;
  options: { actions: unknown[]; data: Record<string, unknown>; tag?: string };
}

function loadWorker(response: { ok: boolean } | Error = { ok: true }) {
  const handlers = new Map<string, Handler>();
  const shown: Shown[] = [];
  const fetched: Array<{ url: string; init: { method: string; body: string } }> = [];
  const opened: string[] = [];
  const self = {
    location: { origin: "https://cody.example.ts.net" },
    addEventListener: (name: string, fn: Handler) => handlers.set(name, fn),
    skipWaiting: () => {},
    registration: {
      showNotification: async (title: string, options: Shown["options"]) => {
        shown.push({ title, options });
      },
    },
    clients: {
      claim: async () => {},
      matchAll: async () => [],
      openWindow: async (url: string) => {
        opened.push(url);
      },
    },
  };
  const fetch = async (url: string, init: { method: string; body: string }) => {
    fetched.push({ url, init });
    if (response instanceof Error) throw response;
    return response;
  };
  const source = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");
  runInNewContext(source, { self, fetch, URL, JSON, Array });

  /** Fire an event and wait for the work it hands to `waitUntil`. */
  async function fire(name: string, event: Record<string, unknown>) {
    let work: Promise<unknown> = Promise.resolve();
    handlers.get(name)?.({ ...event, waitUntil: (p: Promise<unknown>) => (work = p) });
    await work;
  }

  async function push(message: unknown) {
    await fire("push", { data: { json: () => message, text: () => "" } });
    const last = shown.at(-1);
    if (!last) throw new Error("Nothing was shown");
    return last;
  }

  function click(data: unknown, action = "") {
    return fire("notificationclick", { action, notification: { data, close: () => {} } });
  }

  return { push, click, shown, fetched, opened };
}

const chorePush = {
  title: "Sam gave you a chore",
  body: "Take out the recycling",
  url: "/chores#chore-7",
  tag: "/chores",
  choreId: 7,
  actions: [
    { action: "done", title: "Done", post: "/api/chores/7/done" },
    { action: "later", title: "Later", post: "/api/chores/7/later" },
  ],
};

let sw: ReturnType<typeof loadWorker>;
beforeEach(() => {
  sw = loadWorker();
});

describe("the service worker", () => {
  it("shows a chore push with its buttons", async () => {
    const n = await sw.push(chorePush);
    expect(n.title).toBe("Sam gave you a chore");
    expect(n.options.actions).toEqual([
      { action: "done", title: "Done" },
      { action: "later", title: "Later" },
    ]);
  });

  it("POSTs the notification to a button's path and opens nothing", async () => {
    const n = await sw.push(chorePush);
    await sw.click(n.options.data, "later");
    expect(sw.fetched).toHaveLength(1);
    expect(sw.fetched[0]?.url).toBe("/api/chores/7/later");
    expect(sw.fetched[0]?.init.method).toBe("POST");
    expect(JSON.parse(sw.fetched[0]?.init.body ?? "")).toEqual({
      title: "Sam gave you a chore",
      body: "Take out the recycling",
      tag: "/chores",
    });
    expect(sw.opened).toEqual([]);
  });

  it("opens the chore on a plain tap, as on an iPhone without buttons", async () => {
    const n = await sw.push(chorePush);
    await sw.click(n.options.data);
    expect(sw.fetched).toEqual([]);
    expect(sw.opened).toEqual(["https://cody.example.ts.net/chores#chore-7"]);
  });

  it("still opens notifications shown before buttons existed", async () => {
    await sw.click({ url: "/settings" });
    expect(sw.opened).toEqual(["https://cody.example.ts.net/settings"]);
    await sw.click(undefined);
    expect(sw.opened.at(-1)).toBe("https://cody.example.ts.net/");
  });

  it("shows pushes without buttons as before", async () => {
    const n = await sw.push({ title: "Cody", body: "Notifications work.", url: "/settings" });
    expect(n.options.actions).toEqual([]);
    await sw.click(n.options.data);
    expect(sw.opened).toEqual(["https://cody.example.ts.net/settings"]);
  });

  it("says so when a button's request fails", async () => {
    sw = loadWorker({ ok: false });
    const n = await sw.push(chorePush);
    await sw.click(n.options.data, "done");
    expect(sw.shown.at(-1)?.title).toBe("Cody couldn't do that");
    expect(sw.shown.at(-1)?.options.data).toEqual({ url: "/chores#chore-7" });

    sw = loadWorker(new Error("offline"));
    await sw.click((await sw.push(chorePush)).options.data, "done");
    expect(sw.shown.at(-1)?.title).toBe("Cody couldn't do that");
  });
});
