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

describe("opening the app without a signal", () => {
  const ORIGIN = "https://cody.example.ts.net";
  const page = (version: number) =>
    new Response(`<div id="root"></div><script src="/assets/app-${version}.js"></script>`, {
      headers: { "content-type": "text/html" },
    });

  /** A worker with a cache, and a server that can go away. */
  function phone() {
    const kept = new Map<string, Response>();
    const path = (key: string | { url: string }) =>
      new URL(typeof key === "string" ? key : key.url, ORIGIN).pathname;
    const cache = {
      match: async (key: string | { url: string }) =>
        refuses.match ? no() : kept.get(path(key))?.clone(),
      put: async (key: string | { url: string }, res: Response) =>
        refuses.put ? no() : void kept.set(path(key), res),
      delete: async (key: { url: string }) => kept.delete(path(key)),
      keys: async () => [...kept.keys()].map((p) => ({ url: ORIGIN + p })),
    };
    const server = { up: true, slow: false, version: 1 };
    // What the browser refuses, such as a save when its storage is full.
    const refuses = { open: false, match: false, put: false };
    const no = () => Promise.reject(new Error("QuotaExceededError"));
    const asked: string[] = [];
    const handlers = new Map<string, Handler>();
    const self = {
      location: { origin: ORIGIN },
      addEventListener: (name: string, fn: Handler) => handlers.set(name, fn),
    };
    const fetch = async (what: string | { url: string }) => {
      asked.push(path(what));
      if (server.slow) await new Promise(() => {});
      if (!server.up) throw new TypeError("offline");
      if (path(what).endsWith(".png")) {
        return new Response("a picture", { headers: { "content-type": "image/png" } });
      }
      if (path(what) === "/other.html") {
        return new Response("<p>Not the app</p>", { headers: { "content-type": "text/html" } });
      }
      if (!path(what).startsWith("/assets/")) return page(server.version);
      return new Response("code", { headers: { "content-type": "text/javascript" } });
    };
    runInNewContext(readFileSync(new URL("../public/sw.js", import.meta.url), "utf8"), {
      self,
      fetch,
      caches: { open: async () => (refuses.open ? no() : cache) },
      URL,
      Response,
      Set,
      Promise,
      // Three seconds of patience take none in a test.
      setTimeout: (fn: () => void) => setTimeout(fn, 5),
    });
    async function get(url: string, mode = "cors", method = "GET") {
      let answer: Promise<Response> | null = null;
      const request = { url: ORIGIN + url, mode, method, headers: new Headers() };
      const respondWith = (r: Promise<Response>) => {
        answer = r;
      };
      const after: Array<Promise<unknown>> = [];
      const waitUntil = (work: Promise<unknown>) => void after.push(work);
      handlers.get("fetch")?.({ request, respondWith, waitUntil });
      const res = await (answer as Promise<Response> | null);
      // What the worker does after it answered. A server that never answers would hold it up.
      if (!server.slow) await Promise.all(after);
      return res;
    }
    async function keep(paths: string[]) {
      let work: Promise<unknown> = Promise.resolve();
      const waitUntil = (p: Promise<unknown>) => {
        work = p;
      };
      handlers.get("message")?.({ data: { keep: paths }, waitUntil });
      await work;
    }
    return { kept, server, refuses, asked, get, keep };
  }

  it("keeps the page and its files, and opens them when nothing answers", async () => {
    const p = phone();
    await p.keep(["/assets/app-1.js", "/assets/theme-1.js"]);
    p.server.up = false;
    expect(await (await p.get("/groceries", "navigate"))?.text()).toContain("app-1.js");
    expect(await (await p.get("/assets/theme-1.js"))?.text()).toBe("code");
  });

  it("opens the kept page when the signal is too weak to answer", async () => {
    const p = phone();
    await p.keep([]);
    p.server.slow = true;
    expect(await (await p.get("/", "navigate"))?.text()).toContain("app-1.js");
  });

  it("never touches an answer about the house, or a change", async () => {
    const p = phone();
    expect(await p.get("/api/tonight")).toBeNull();
    expect(await p.get("/api/groceries/sync", "cors", "POST")).toBeNull();
    expect([...p.kept.keys()]).toEqual([]);
  });

  it("shows a new version at once, and drops the old files only once it is open", async () => {
    const p = phone();
    await p.get("/", "navigate").then((r) => r);
    await p.keep(["/assets/app-1.js"]);
    p.server.version = 2;
    expect(await (await p.get("/", "navigate"))?.text()).toContain("app-2.js");
    // A page of the old version is still open. The new one's files have to stay.
    await p.keep(["/assets/app-1.js"]);
    expect([...p.kept.keys()]).toEqual(expect.arrayContaining(["/", "/assets/app-2.js"]));
    await p.keep(["/assets/app-2.js"]);
    expect([...p.kept.keys()].sort()).toEqual(["/", "/assets/app-2.js"]);
  });

  it.each(["/icon-192.png", "/other.html"])("never keeps %s as the app", async (url) => {
    const p = phone();
    await p.keep(["/assets/app-1.js"]);
    await p.get(url, "navigate");
    p.server.up = false;
    expect(await (await p.get("/groceries", "navigate"))?.text()).toContain("app-1.js");

    const first = phone();
    await first.get(url, "navigate");
    expect([...first.kept.keys()]).toEqual([]);
  });

  it.each(["open", "match", "put"] as const)(
    "gives the server's answer when the browser refuses %s",
    async (what) => {
      const p = phone();
      p.refuses[what] = true;
      expect(await (await p.get("/groceries", "navigate"))?.text()).toContain("app-1.js");
      expect(await (await p.get("/assets/app-1.js"))?.text()).toBe("code");
      await p.keep(["/assets/app-1.js", "/assets/theme-1.js"]);
    },
  );
});
