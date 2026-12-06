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
  /** Folder for files that live next to the database, such as the push keys. */
  dataDir: string;
  /**
   * Contact the push services may use about this server. Apple rejects push
   * from a server without a real mailto: or https: contact.
   */
  pushContact: string;
  /**
   * The OAuth client from Cody's Google Cloud project, a "Desktop app" type.
   * Null until it is set, which leaves the Calendar page asking for setup.
   */
  googleClient: { clientId: string; clientSecret: string } | null;
  /** The key Cody's agent uses, from the Cody workspace. Null turns chat off. */
  anthropicApiKey: string | null;
  /** The model chat runs on. */
  chatModel: string;
  /** The model that writes briefs. */
  briefModel: string;
}

export function loadConfig(): Config {
  return {
    port: Number(env.CODY_PORT ?? 8787),
    dbPath: env.CODY_DB_PATH ?? "./data/cody.db",
    timezone: env.CODY_TIMEZONE ?? "America/Los_Angeles",
    dev: env.CODY_DEV === "1",
    tickMinutes: Number(env.CODY_TICK_MINUTES ?? 15),
    dataDir: env.CODY_DATA_DIR ?? "./data",
    pushContact: env.CODY_PUSH_CONTACT ?? "mailto:cody@example.com",
    googleClient:
      env.CODY_GOOGLE_CLIENT_ID && env.CODY_GOOGLE_CLIENT_SECRET
        ? { clientId: env.CODY_GOOGLE_CLIENT_ID, clientSecret: env.CODY_GOOGLE_CLIENT_SECRET }
        : null,
    anthropicApiKey: env.CODY_ANTHROPIC_API_KEY || null,
    chatModel: env.CODY_CHAT_MODEL ?? "claude-sonnet-5-5",
    briefModel: env.CODY_BRIEF_MODEL ?? "claude-sonnet-5-5",
  };
}
