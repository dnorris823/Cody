// Runs jobs on a schedule inside the app (D20).
//
// Every tick, each job is asked whether it is due given when it last ran. A
// tick happens on startup and every 15 minutes, so a run missed while the PC
// slept happens as soon as it wakes. One job failing never stops the others.

import type { Db } from "./db.ts";
import { dailyDue, weeklyDue } from "./schedule.ts";

export interface JobContext {
  db: Db;
  now: Date;
  timezone: string;
}

export interface Job {
  /** Stable name. State is keyed on it, so renaming a job resets it. */
  name: string;
  /** Whether the job should run, given when it last ran. */
  due: (lastRunAt: string, ctx: JobContext) => boolean;
  run: (ctx: JobContext) => Promise<void> | void;
}

/** A job that runs once a day at `hhmm`, or at whatever `hhmm()` returns now. */
export function daily(
  name: string,
  hhmm: string | ((ctx: JobContext) => string),
  run: Job["run"],
): Job {
  return {
    name,
    due: (last, ctx) =>
      dailyDue(typeof hhmm === "function" ? hhmm(ctx) : hhmm, last, ctx.now, ctx.timezone),
    run,
  };
}

/**
 * A job that runs once a week, on `weekday` (0 is Sunday) at `hhmm`, or at
 * whatever `hhmm()` returns now.
 */
export function weekly(
  name: string,
  weekday: number,
  hhmm: string | ((ctx: JobContext) => string),
  run: Job["run"],
): Job {
  return {
    name,
    due: (last, ctx) =>
      weeklyDue(
        weekday,
        typeof hhmm === "function" ? hhmm(ctx) : hhmm,
        last,
        ctx.now,
        ctx.timezone,
      ),
    run,
  };
}

export interface JobStatus {
  name: string;
  lastRunAt: string;
  lastStatus: "ok" | "error" | "registered";
  lastError: string | null;
}

export function jobStatuses(db: Db): JobStatus[] {
  return (
    db.prepare("SELECT * FROM job_runs ORDER BY name").all() as Array<Record<string, unknown>>
  ).map((r) => ({
    name: r.name as string,
    lastRunAt: r.last_run_at as string,
    lastStatus: r.last_status as JobStatus["lastStatus"],
    lastError: (r.last_error as string | null) ?? null,
  }));
}

function save(db: Db, name: string, at: Date, status: JobStatus["lastStatus"], error?: string) {
  db.prepare(
    `INSERT INTO job_runs (name, last_run_at, last_status, last_error) VALUES (?, ?, ?, ?)
     ON CONFLICT (name) DO UPDATE SET last_run_at = excluded.last_run_at,
       last_status = excluded.last_status, last_error = excluded.last_error`,
  ).run(name, at.toISOString(), status, error ?? null);
}

/**
 * Run every due job once. Returns the names of jobs that ran.
 *
 * A job seen for the first time is registered and waits for its next slot.
 * Without that, a morning job added at 2 p.m. would fire at 2 p.m.
 */
export async function tick(jobs: Job[], ctx: JobContext): Promise<string[]> {
  const ran: string[] = [];
  const known = new Map(jobStatuses(ctx.db).map((s) => [s.name, s]));
  for (const job of jobs) {
    const state = known.get(job.name);
    if (!state) {
      save(ctx.db, job.name, ctx.now, "registered");
      continue;
    }
    let due: boolean;
    try {
      due = job.due(state.lastRunAt, ctx);
    } catch (error) {
      save(ctx.db, job.name, new Date(state.lastRunAt), "error", String(error));
      continue;
    }
    if (!due) continue;
    try {
      await job.run(ctx);
      save(ctx.db, job.name, ctx.now, "ok");
      ran.push(job.name);
    } catch (error) {
      // Record the attempt so a broken job doesn't retry every tick all night.
      console.error(`Job ${job.name} failed:`, error);
      save(
        ctx.db,
        job.name,
        ctx.now,
        "error",
        error instanceof Error ? error.message : String(error),
      );
    }
  }
  return ran;
}

/**
 * Start ticking. `jobs` is called on every tick, so per-person jobs follow
 * people and settings as they change. Returns a function that stops it.
 */
export function startScheduler(
  db: Db,
  timezone: string,
  jobs: (db: Db) => Job[],
  intervalMs = 15 * 60_000,
): () => void {
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      await tick(jobs(db), { db, now: new Date(), timezone });
    } catch (error) {
      console.error("Scheduler tick failed:", error);
    } finally {
      running = false;
    }
  };
  void run();
  const timer = setInterval(run, intervalMs);
  return () => clearInterval(timer);
}
