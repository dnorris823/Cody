// Runs today's app on one database, at a pretend time, with an invented Google
// calendar. It has no API key and no scheduler, so nothing leaves the machine.
//
//   PRETEND_NOW=2027-04-13T17:40:00-07:00 node serve.mjs <path to app/> <database file> <port>
//
// Build the app first, with `npm run build` in app/.

import { createRequire } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import "./clock.mjs";
import { CALENDARS, EVENTS, TIMEZONE, TODAY } from "../src/household.js";

const app = resolve(process.argv[2]);
const file = resolve(process.argv[3]);
const port = Number(process.argv[4]);
const empty = process.argv[5] === "--no-events";
const load = (path) => import(pathToFileURL(join(app, path)).href);
const { serve } = await import(pathToFileURL(createRequire(join(app, "package.json")).resolve("@hono/node-server")).href);
const { createApp } = await load("server/app.ts");
const { calendarFor } = await load("server/calendar.ts");
const { loadConfig } = await load("server/config.ts");
const { openDb } = await load("server/db.ts");

const day = (offset) => {
  const d = new Date(`${TODAY}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};
const calId = (c) => (c === "noschool" ? "noschool@example.com" : `${c}@example.com`);
const google = {
  async get(url, schema) {
    const u = new URL(url);
    if (u.pathname.endsWith("/calendarList")) {
      return schema.parse({
        items: CALENDARS.map((c) => ({ id: calId(c.id), summary: c.name, backgroundColor: c.color, accessRole: "reader" })),
      });
    }
    const cal = decodeURIComponent(u.pathname.split("/calendars/")[1].split("/")[0]);
    const from = Date.parse(u.searchParams.get("timeMin"));
    const to = Date.parse(u.searchParams.get("timeMax"));
    const items = (empty ? [] : EVENTS)
      .filter((e) => calId(e.cal) === cal)
      .map((e) => {
        const allDay = e.label || e.days;
        return {
          id: e.id,
          iCalUID: `${e.id}@example.com`,
          summary: e.title,
          start: allDay ? { date: day(e.day) } : { dateTime: `${day(e.day)}T${e.at}:00-07:00` },
          end: allDay ? { date: day(e.day + (e.days ?? 1)) } : { dateTime: `${day(e.day)}T${e.to}:00-07:00` },
        };
      })
      .filter((e) => {
        const s = Date.parse(e.start.dateTime ?? `${e.start.date}T00:00:00-07:00`);
        const f = Date.parse(e.end.dateTime ?? `${e.end.date}T00:00:00-07:00`);
        return s < to && f > from;
      });
    return schema.parse({ items });
  },
};

const config = { ...loadConfig(), port, dbPath: file, dev: true, timezone: TIMEZONE, anthropicApiKey: null };
const db = openDb(file);
const writer = async () => {
  throw new Error("This copy of Cody never calls the API.");
};
const quiet = { publicKey: "none", send: async () => "sent" };
const api = createApp(db, config, quiet, calendarFor(google, TIMEZONE), undefined, writer);

const TYPES = { ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".html": "text/html", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".png": "image/png", ".webp": "image/webp" };
serve(
  {
    port,
    hostname: "127.0.0.1",
    fetch(request) {
      const { pathname } = new URL(request.url);
      if (pathname.startsWith("/api")) return api.fetch(request);
      const wanted = join(app, "dist", pathname);
      const path = extname(pathname) && existsSync(wanted) ? wanted : join(app, "dist", "index.html");
      return new Response(readFileSync(path), { headers: { "content-type": TYPES[extname(path)] ?? "application/octet-stream" } });
    },
  },
  () => console.log(`Today's app on http://127.0.0.1:${port}`),
);
