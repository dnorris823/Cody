import { existsSync } from "node:fs";
import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { createApp } from "./app.ts";
import { anthropicWriter } from "./briefs.ts";
import { calendarFor } from "./calendar.ts";
import { loadConfig } from "./config.ts";
import { openDb } from "./db.ts";
import { frontend } from "./frontend.ts";
import { googleFor, tokenPath } from "./google.ts";
import { allJobs } from "./jobs.ts";
import { weatherSources } from "./outlook.ts";
import { webPushNotifier } from "./push.ts";
import { startScheduler } from "./scheduler.ts";

const config = loadConfig();
const db = openDb(config.dbPath);
const notifier = webPushNotifier(config.dataDir, config.pushContact);
const calendar = calendarFor(
  googleFor(config.googleClient, tokenPath(config.dataDir)),
  config.timezone,
);
const briefWriter = config.anthropicApiKey
  ? anthropicWriter(config.anthropicApiKey, config.briefModel)
  : null;

// One for the pages and the briefs, so they share each answer.
const weather = weatherSources();

startScheduler(
  db,
  config.timezone,
  (d) =>
    allJobs(d, {
      notifier,
      timezone: config.timezone,
      dataDir: config.dataDir,
      calendar,
      briefWriter,
      config,
      weather,
    }),
  config.tickMinutes * 60_000,
);

const root = new Hono();
root.route("/", createApp(db, config, notifier, calendar, undefined, briefWriter, weather));

// The built frontend, when there is one. In development Vite serves it instead.
if (existsSync("./dist/index.html")) root.route("/", frontend("./dist"));

// 127.0.0.1 only. `tailscale serve` is the one thing that should reach this.
serve({ fetch: root.fetch, hostname: "127.0.0.1", port: config.port }, (info) => {
  console.log(`Cody listening on http://127.0.0.1:${info.port}${config.dev ? " (dev mode)" : ""}`);
});
