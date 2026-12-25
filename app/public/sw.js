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

/** The page from the server, or the kept one when that fails or takes too long. */
async function openApp(event) {
  const cache = await caches.open(APP);
  const kept = await cache.match(PAGE);
  const fresh = fetch(event.request).then(async (res) => {
    if (!res.ok) return kept || res;
    const html = await res.clone().text();
    if (kept && (await kept.clone().text()) !== html) {
      await cache.put(NEW_VERSION, new Response(""));
    }
    await cache.put(PAGE, res.clone());
    return res;
  });
  if (!kept) return fresh;
  event.waitUntil(fresh.catch(() => {}));
  const late = new Promise((resolve) => setTimeout(() => resolve(kept.clone()), PATIENCE_MS));
  return Promise.race([fresh.catch(() => kept.clone()), late]);
}

async function keptFile(request) {
  const cache = await caches.open(APP);
  const kept = await cache.match(request.url);
  if (kept) return kept;
  const res = await fetch(request);
  if (isFile(res)) await cache.put(request.url, res.clone());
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
  const cache = await caches.open(APP);
  if (!(await cache.match(PAGE))) {
    const res = await fetch(PAGE);
    if (res.ok) await cache.put(PAGE, res);
  }
  // The files the kept page starts with. After an update an open page is still the old one.
  const page = await cache.match(PAGE);
  const html = page ? await page.text() : "";
  const first = [...html.matchAll(/\/assets\/[^"'\s>]+/g)].map((m) => m[0]);
  for (const path of new Set([...first, ...paths])) {
    if (await cache.match(path)) continue;
    const res = await fetch(path);
    if (isFile(res)) await cache.put(path, res);
  }
  const isNew = first.every((path) => paths.includes(path));
  if (!isNew || !(await cache.match(NEW_VERSION))) return;
  const wanted = new Set([PAGE, ...paths]);
  for (const request of await cache.keys()) {
    if (!wanted.has(new URL(request.url).pathname)) await cache.delete(request);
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
