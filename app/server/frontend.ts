import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";

// The built frontend. In development Vite serves it instead.
//
// Vite names every file in assets/ after its contents, so one name never holds
// two versions. A phone may keep those. It reads a theme's fonts and pictures
// once, and still has them when Cody can't be reached. Everything else is asked
// for again each time, so a new version of Cody shows at the next visit.

const KEEP = "public, max-age=31536000, immutable";

export function frontend(dir: string): Hono {
  const app = new Hono();
  app.use("/assets/*", async (c, next) => {
    await next();
    // A name from an older version gets the page below. A phone must not keep
    // that under the name of a picture.
    const page = c.res.headers.get("content-type")?.startsWith("text/html") ?? true;
    if (!page) c.header("cache-control", KEEP);
  });
  app.use("/*", serveStatic({ root: dir }));
  app.get("*", serveStatic({ path: `${dir}/index.html` }));
  return app;
}
