import { readFileSync } from "node:fs";
import { serveStatic } from "@hono/node-server/serve-static";
import { type Context, Hono } from "hono";
import { DEFAULT_ICON } from "../shared/appIcons.ts";

// The app icon of the person who asks. A phone reads these addresses when Cody goes on its home
// screen, and the service worker takes one for its notifications. The addresses stay the same for
// everybody, so a phone that has Cody already can see that its icon changed.

const FILES = ["icon.svg", "icon-192.png", "icon-512.png", "icon-maskable-512.png"];
/** The browser asks each time, because another icon can have the same address tomorrow. */
const ASK = "private, no-cache";

export function appIcons(dir: string, iconOf: (c: Context) => string): Hono {
  const app = new Hono();
  for (const file of [...FILES, "apple-touch-icon.png"]) {
    app.get(`/${file}`, (c, next) => {
      c.header("cache-control", ASK);
      return serveStatic({ path: `${dir}/icons/${iconOf(c)}/${file}` })(c, next);
    });
  }
  app.get("/manifest.webmanifest", (c) => {
    const manifest = readFileSync(`${dir}/manifest.webmanifest`, "utf8");
    c.header("cache-control", ASK);
    c.header("content-type", "application/manifest+json");
    // Android looks for a new icon by its address, so here each icon has its own.
    return c.body(manifest.replaceAll(`/icons/${DEFAULT_ICON}/`, `/icons/${iconOf(c)}/`));
  });
  return app;
}
