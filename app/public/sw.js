// Cody's service worker. It handles notifications, and it opens the app without a signal,
// because the grocery list has to work in a store.
//
// It keeps the app's own files and nothing else. An answer from /api is never kept, so the app
// says "not reachable" rather than show old chores. The grocery list keeps itself, in
// src/lib/groceries.ts.

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

const APP = "cody-app";
const PAGE = "/";
/** The page changed, so files of the version before it can go. */
const NEW_VERSION = "/new-version";
/** How long a weak signal gets before the kept page shows. */
const PATIENCE_MS = 3000;

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;
  if (request.mode === "navigate") event.respondWith(openApp(event));
  // Vite names these after their contents, so a kept one is never old.
  else if (url.pathname.startsWith("/assets/") && !request.headers.has("range")) {
    event.respondWith(keptFile(request));
  }
});

/**
 * What this phone keeps. A browser can refuse all of it, such as when its storage is full.
 * Then nothing is kept, and what the server answers still gets through.
 */
const kept = {
  async get(key) {
    try {
      return await (await caches.open(APP)).match(key);
    } catch {
      return undefined;
    }
  },
  async put(key, res) {
    try {
      await (await caches.open(APP)).put(key, res);
    } catch {
      // Not kept this time. The next visit tries again.
    }
  },
};

/** Whether an answer is the app itself. A visit can be to a picture or another page too. */
const isApp = (res, text) =>
  (res.headers.get("content-type") || "").startsWith("text/html") && text.includes('id="root"');

/** The page from the server, or the kept one when that fails or takes too long. */
async function openApp(event) {
  const old = await kept.get(PAGE);
  const fresh = fetch(event.request).then((res) => {
    if (!res.ok) return old || res;
    event.waitUntil(keepPage(res.clone()));
    return res;
  });
  if (!old) return fresh;
  event.waitUntil(fresh.catch(() => {}));
  const late = new Promise((resolve) => setTimeout(() => resolve(old.clone()), PATIENCE_MS));
  return Promise.race([fresh.catch(() => old.clone()), late]);
}

/** Keeps the app's page, and notes when it is another version than the one before. */
async function keepPage(res) {
  try {
    const html = await res.clone().text();
    if (!isApp(res, html)) return;
    const old = await kept.get(PAGE);
    if (old && (await old.text()) !== html) await kept.put(NEW_VERSION, new Response(""));
    await kept.put(PAGE, res);
  } catch {
    // The signal went away halfway through the page.
  }
}

async function keptFile(request) {
  const old = await kept.get(request.url);
  if (old) return old;
  const res = await fetch(request);
  if (isFile(res)) await kept.put(request.url, res.clone());
  return res;
}

/** The server answers an unknown name with the page. That must not be kept as a picture. */
const isFile = (res) =>
  res.status === 200 && !(res.headers.get("content-type") || "text/html").startsWith("text/html");

/** An open page says which files it is made of. */
self.addEventListener("message", (event) => {
  const keep = event.data?.keep;
  if (Array.isArray(keep)) event.waitUntil(keepFiles(keep));
});

async function keepFiles(paths) {
  if (!(await kept.get(PAGE))) {
    const res = await fetch(PAGE).catch(() => null);
    if (res?.ok) await keepPage(res);
  }
  // The files the kept page starts with. After an update an open page is still the old one.
  const page = await kept.get(PAGE);
  const html = page ? await page.text() : "";
  const first = [...html.matchAll(/\/assets\/[^"'\s>]+/g)].map((m) => m[0]);
  for (const path of new Set([...first, ...paths])) {
    if (await kept.get(path)) continue;
    const res = await fetch(path).catch(() => null);
    if (res && isFile(res)) await kept.put(path, res);
  }
  const isNew = first.every((path) => paths.includes(path));
  if (!isNew || !(await kept.get(NEW_VERSION))) return;
  try {
    const cache = await caches.open(APP);
    const wanted = new Set([PAGE, ...paths]);
    for (const request of await cache.keys()) {
      if (!wanted.has(new URL(request.url).pathname)) await cache.delete(request);
    }
  } catch {
    // Old files take room and do no harm.
  }
}

const ICON = "/icon-192.png";

self.addEventListener("push", (event) => {
  let message = { title: "Cody", body: "" };
  try {
    message = { ...message, ...event.data.json() };
  } catch {
    if (event.data) message.body = event.data.text();
  }
  const actions = Array.isArray(message.actions) ? message.actions : [];
  event.waitUntil(
    self.registration.showNotification(message.title, {
      body: message.body,
      icon: ICON,
      badge: ICON,
      tag: message.tag,
      // Browsers without action support, such as iPhone home screen apps,
      // ignore these. A plain tap still opens `url`.
      actions: actions.map(({ action, title }) => ({ action, title })),
      data: {
        url: message.url || "/",
        shown: { title: message.title, body: message.body, tag: message.tag },
        actions,
      },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  // Notifications shown before buttons existed carry only `url`.
  const data = event.notification.data || {};
  const action = event.action
    ? (data.actions || []).find((a) => a.action === event.action)
    : undefined;
  event.waitUntil(action ? runAction(action, data) : openPage(data.url || "/"));
});

/**
 * A button. The server describes what each one does: POST to `post`, then
 * open `open`. The request goes through `tailscale serve` like any other from
 * this phone, so it carries the person's login.
 */
async function runAction(action, data) {
  if (action.post) {
    let ok = false;
    try {
      const res = await fetch(action.post, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(data.shown || {}),
      });
      ok = res.ok;
    } catch {
      // Not reachable. Say so below.
    }
    if (!ok) {
      await self.registration.showNotification("Cody couldn't do that", {
        body: "Tap to open Cody and try there.",
        icon: ICON,
        badge: ICON,
        tag: data.shown?.tag,
        data: { url: data.url || "/" },
      });
      return;
    }
  }
  if (action.open) await openPage(action.open);
}

async function openPage(path) {
  const url = new URL(path, self.location.origin).href;
  const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  for (const client of windows) {
    if ("focus" in client) {
      await client.focus();
      if ("navigate" in client) await client.navigate(url);
      return;
    }
  }
  await self.clients.openWindow(url);
}
