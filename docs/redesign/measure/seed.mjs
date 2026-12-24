// Puts the invented household into a new database for today's app.
//
//   node seed.mjs <path to app/> <new database file>
//
// It moves the clock back five weeks and walks forward, so every chore has a
// believable past. The app's own functions do all the writing.

import { pathToFileURL } from "node:url";
import { join, resolve } from "node:path";
import { AREAS, ASK, BRIEF, CHORES, EVENTS, NOW, PEOPLE, PLANS, TASKS, TIMEZONE, TODAY } from "../src/household.js";
import { setClock } from "./clock.mjs";

const app = resolve(process.argv[2]);
const file = resolve(process.argv[3]);
const load = (path) => import(pathToFileURL(join(app, path)).href);
const day = (offset) => {
  const d = new Date(`${TODAY}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};
const at = (offset, time) => setClock(`${day(offset)}T${time}:00-07:00`);

const { openDb } = await load("server/db.ts");
const repo = await load("server/repo.ts");
const { createPlan } = await load("server/plans.ts");
const { askHandoff } = await load("server/handoffs.ts");
const { createPerk } = await load("server/perks.ts");

const START = -36;
at(START, "09:00");
const db = openDb(file);
const system = { userId: null, via: "system" };
for (const p of PEOPLE) {
  repo.createUser(db, system, {
    name: p.name,
    tailscaleLogin: `${p.name.toLowerCase()}@example.com`,
    color: p.color,
  });
}
for (const a of AREAS) {
  repo.createArea(db, system, { name: a.name, ownerId: a.owner, description: a.about });
}
const tagIds = { min: repo.listTags(db).find((t) => t.builtin).id };
tagIds.out = repo.createTag(db, system, { name: "Outside", color: "#3f8f5a", points: 0, goesFirst: false }).id;
tagIds.yuck = repo.createTag(db, system, { name: "Nobody's favorite", color: "#c9a227", points: 2, goesFirst: false }).id;

const ids = new Map();
const owner = (c) => c.who ?? AREAS.find((a) => a.id === c.area)?.owner ?? null;
const saveSteps = (id, steps) => repo.saveChoreSteps(db, system, TIMEZONE, id, steps);

for (const c of CHORES) {
  const chore = repo.createChore(db, system, TIMEZONE, {
    title: c.title,
    areaId: c.area,
    assigneeId: c.who ?? null,
    cadence: typeof c.every === "number" ? "every" : c.every,
    ...(typeof c.every === "number" ? { everyDays: c.every } : {}),
    ...(c.weekday === undefined ? {} : { weekday: c.weekday }),
    ...(c.season ? { seasonFrom: c.season[0], seasonTo: c.season[1] } : {}),
    flexible: c.flexible ?? false,
    energy: c.energy,
    tagIds: c.tags.map((t) => tagIds[t]),
    firstStep: c.first ?? null,
    typedEstimateMinutes: c.min,
  });
  ids.set(c.id, chore.id);
  if (c.steps) {
    saveSteps(chore.id, c.steps);
  }
}

// Everything that happened since, in order.
const happened = [];
const then = (offset, time, run) => happened.push({ offset, time, run });
for (const c of CHORES) {
  const gap = c.every === "daily" ? 1 : c.every === "weekly" ? 7 : c.every;
  for (let ago = c.ago; ago < -START - 1; ago += gap) {
    if (c.season && day(-ago).slice(5) < c.season[0]) break;
    const time = c.id === 22 || c.id === 18 ? "07:10" : c.id === 9 ? "18:00" : `19:${String(10 + (c.id % 45)).padStart(2, "0")}`;
    then(-ago, time, () =>
      repo.completeChore(db, { userId: owner(c) ?? 1, via: "app" }, TIMEZONE, ids.get(c.id)),
    );
  }
  for (const w of c.waits ?? []) {
    then(-2, "21:00", () => repo.addWait(db, system, TIMEZONE, ids.get(c.id), ids.get(w)));
  }
}
for (const t of TASKS) {
  then(t.added ?? -3, "08:00", () => {
    const task = repo.createChore(db, { userId: 1, via: "app" }, TIMEZONE, {
      title: t.title,
      areaId: t.area,
      assigneeId: t.who ?? null,
      cadence: "once",
      energy: t.energy,
      firstStep: t.first ?? null,
      typedEstimateMinutes: t.min,
      ...(t.from === undefined ? {} : { startsOn: day(t.from) }),
      ...(t.due === undefined ? {} : { dueOn: day(t.due) }),
    });
    ids.set(t.id, task.id);
  });
}
for (const p of PLANS) {
  then(-20, "20:00", () => {
    const { tasks } = createPlan(db, { userId: 1, via: "app" }, TIMEZONE, {
      title: p.title,
      kind: p.kind,
      eventOn: day(p.on),
      endsOn: day(p.ends),
      tasks: p.tasks.map((t) => ({
        title: t.title,
        dueOffset: t.due,
        assigneeId: t.who ?? null,
        typedEstimateMinutes: t.min,
        ...(t.show === undefined ? {} : { showDays: t.show }),
      })),
    });
    p.tasks.forEach((t, i) => ids.set(t.id, tasks[i].id));
    for (const t of p.tasks) {
      for (const w of t.waits ?? []) repo.addWait(db, system, TIMEZONE, ids.get(t.id), ids.get(w));
    }
  });
  for (const t of p.tasks.filter((t) => t.done)) {
    then(-19, "20:30", () => repo.completeChore(db, { userId: t.done, via: "app" }, TIMEZONE, ids.get(t.id)));
  }
}
then(0, "07:00", () => {
  for (const p of PEOPLE) {
    repo.saveBrief(db, {
      userId: p.id, kind: "morning", forDate: TODAY, body: BRIEF, trigger: "scheduled",
      model: "claude-sonnet-5-5", inputTokens: 0, outputTokens: 0,
    });
  }
});
then(0, "16:05", () => askHandoff(db, { userId: ASK.from, via: "app" }, TIMEZONE, ids.get(ASK.chore), ASK.to));

happened.sort((a, b) => a.offset - b.offset || a.time.localeCompare(b.time));
for (const h of happened) {
  at(h.offset, h.time);
  h.run();
}
at(0, "09:00");
db.prepare("INSERT INTO event_offers (event_id, kind, event_on, created_at) VALUES (?, 'trip', ?, ?)").run(
  "e17@example.com", day(EVENTS.find((e) => e.id === "e17").day), new Date().toISOString(),
);
for (const [title, price] of [["Pick the movie", 20], ["Skip dishes for a night", 30], ["Choose takeout", 50]]) {
  createPerk(db, system, { title, price });
}
setClock(NOW);
const chores = repo.listChores(db, TIMEZONE, 1);
console.log(`${file}: ${AREAS.length} areas, ${chores.length} chores and tasks, ${PLANS.length} plans.`);
console.log(JSON.stringify(chores.map((c) => [c.id, c.title, c.due, c.waiting, c.effectiveAssigneeId, c.freshness])));
db.close?.();
