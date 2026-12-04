import { env } from "node:process";

export interface Config {
  port: number;
  dbPath: string;
  timezone: string;
  /**
   * Development mode trusts an `X-Cody-Dev-User` header so you can act as
   * either person from one browser. Never set it on a machine others can reach.
   */
  dev: boolean;
  /** How often the scheduler checks for due jobs. */
  tickMinutes: number;
}

export function loadConfig(): Config {
  return {
    port: Number(env.CODY_PORT ?? 8787),
    dbPath: env.CODY_DB_PATH ?? "./data/cody.db",
    timezone: env.CODY_TIMEZONE ?? "America/Los_Angeles",
    dev: env.CODY_DEV === "1",
    tickMinutes: Number(env.CODY_TICK_MINUTES ?? 15),
  };
}
