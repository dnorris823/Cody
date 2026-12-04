import { Hono } from "hono";
import { z } from "zod";
import { NeverStoreError } from "../shared/neverStore.ts";
import type { User } from "../shared/types.ts";
import type { Config } from "./config.ts";
import type { Db } from "./db.ts";
import * as repo from "./repo.ts";
import { jobStatuses } from "./scheduler.ts";

type Env = { Variables: { user: User; actor: repo.Actor } };

const id = z.coerce.number().int().positive();
const nullableId = z.number().int().positive().nullable();
const cadence = z.enum(["daily", "weekly", "once"]);
const text = z.string().trim().min(1).max(200);

const areaCreate = z.object({ name: text, ownerId: nullableId });
const areaUpdate = z.object({ name: text.optional(), ownerId: nullableId.optional() });
const choreCreate = z.object({
  title: text,
  areaId: nullableId,
  assigneeId: nullableId,
  cadence,
});
const choreUpdate = choreCreate.partial();
const settingUpdate = z.object({
  scope: z.enum(["family", "mine"]),
  value: z.union([z.string().max(50), z.boolean(), z.null()]),
});

/**
 * Who is asking.
 *
 * `tailscale serve` adds the `Tailscale-User-Login` header to every request it
 * forwards. The server listens on 127.0.0.1 only, so nothing else can reach it
 * to forge the header. Logins are matched to people in the users table.
 */
function identify(
  db: Db,
  config: Config,
  header: (name: string) => string | undefined,
): User | null {
  if (config.dev) {
    const devId = Number(header("x-cody-dev-user"));
    if (devId) return repo.getUser(db, devId);
  }
  const login = header("tailscale-user-login");
  if (login) return repo.getUserByLogin(db, login);
  if (config.dev) return repo.listUsers(db)[0] ?? null;
  return null;
}

export function createApp(db: Db, config: Config): Hono<Env> {
  const app = new Hono<Env>().basePath("/api");
  const tz = config.timezone;

  app.onError((error, c) => {
    if (error instanceof NeverStoreError) return c.json({ error: error.message }, 422);
    if (error instanceof repo.NotFoundError) return c.json({ error: error.message }, 404);
    if (error instanceof z.ZodError || error instanceof TypeError) {
      return c.json(
        { error: "That request didn't make sense to Cody.", detail: error.message },
        400,
      );
    }
    console.error(error);
    return c.json({ error: "Something went wrong on Cody's side." }, 500);
  });

  // No identity needed: the frontend polls this to show the offline banner.
  app.get("/health", (c) => c.json({ ok: true, dev: config.dev }));

  app.use("*", async (c, next) => {
    const user = identify(db, config, (name) => c.req.header(name));
    if (!user) {
      return c.json(
        { error: "Cody doesn't know who you are. Ask to be added with your Tailscale login." },
        401,
      );
    }
    c.set("user", user);
    c.set("actor", { userId: user.id, via: "app" });
    await next();
  });

  app.get("/me", (c) => c.json(c.var.user));
  app.get("/users", (c) => c.json(repo.listUsers(db)));
  app.get("/summary", (c) => c.json(repo.summary(db, c.var.user, tz)));
  app.get("/history", (c) => c.json(repo.listHistory(db, 200)));

  app.get("/areas", (c) => c.json(repo.listAreas(db)));
  app.post("/areas", async (c) => {
    const body = areaCreate.parse(await c.req.json());
    return c.json(repo.createArea(db, c.var.actor, body), 201);
  });
  app.patch("/areas/:id", async (c) => {
    const body = areaUpdate.parse(await c.req.json());
    return c.json(repo.updateArea(db, c.var.actor, id.parse(c.req.param("id")), body));
  });

  app.get("/chores", (c) => c.json(repo.listChores(db, tz)));
  app.post("/chores", async (c) => {
    const body = choreCreate.parse(await c.req.json());
    return c.json(repo.createChore(db, c.var.actor, tz, body), 201);
  });
  app.patch("/chores/:id", async (c) => {
    const body = choreUpdate.parse(await c.req.json());
    return c.json(repo.updateChore(db, c.var.actor, tz, id.parse(c.req.param("id")), body));
  });
  app.post("/chores/:id/done", (c) =>
    c.json(repo.completeChore(db, c.var.actor, tz, id.parse(c.req.param("id")))),
  );
  app.delete("/chores/:id", (c) => {
    repo.archiveChore(db, c.var.actor, tz, id.parse(c.req.param("id")));
    return c.body(null, 204);
  });

  app.get("/settings", (c) => c.json(repo.resolveSettings(db, c.var.user.id)));
  app.put("/settings/:key", async (c) => {
    const body = settingUpdate.parse(await c.req.json());
    const target = { userId: body.scope === "family" ? null : c.var.user.id };
    repo.setSetting(db, c.var.actor, target, c.req.param("key"), body.value);
    return c.json(repo.resolveSettings(db, c.var.user.id));
  });

  app.get("/jobs", (c) => c.json(jobStatuses(db)));

  return app;
}
