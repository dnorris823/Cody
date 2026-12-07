// Cody's service worker. It only handles notifications. It caches nothing,
// because the app should say "not reachable" rather than show stale chores.

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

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
