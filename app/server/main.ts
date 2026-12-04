import { existsSync } from "node:fs";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { createApp } from "./app.ts";
import { loadConfig } from "./config.ts";
import { openDb } from "./db.ts";
import { allJobs } from "./jobs.ts";
import { startScheduler } from "./scheduler.ts";

const config = loadConfig();
const db = openDb(config.dbPath);

startScheduler(db, config.timezone, allJobs, config.tickMinutes * 60_000);

const root = new Hono();
root.route("/", createApp(db, config));

// The built frontend, when there is one. In development Vite serves it instead.
if (existsSync("./dist/index.html")) {
  root.use("/*", serveStatic({ root: "./dist" }));
  root.get("*", serveStatic({ path: "./dist/index.html" }));
}

// 127.0.0.1 only. `tailscale serve` is the one thing that should reach this.
serve({ fetch: root.fetch, hostname: "127.0.0.1", port: config.port }, (info) => {
  console.log(`Cody listening on http://127.0.0.1:${info.port}${config.dev ? " (dev mode)" : ""}`);
});
