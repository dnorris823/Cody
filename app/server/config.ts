import { env } from "node:process";
import { CHAT_MODEL_IDS, type ChatModelId } from "../shared/chatModels.ts";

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
  /**
   * Where feedback from the app goes: a key that can only touch the issues of one repository,
   * and that repository as "owner/name". Null keeps feedback in the database until it is set.
   */
  github: { token: string; repo: string } | null;
  /** The key Cody's agent uses, from the Cody workspace. Null turns chat off. */
  anthropicApiKey: string | null;
  /** The model Cody's other runs use: plan drafts, break down and perks. */
  chatModel: string;
  /** The model that writes briefs. One of `CHAT_MODELS`, so its cost can be counted. */
  briefModel: ChatModelId;
  /**
   * The most one chat answer may cost on each model, in dollars. The run
   * stops when it reaches this. CLAUDE.md: bound the spend.
   */
  chatBudgets: Record<ChatModelId, number>;
}

/** A positive dollar amount from the environment, or the fallback. */
function dollars(value: string | undefined, fallback: number): number {
  const n = Number(value);
  return value && Number.isFinite(n) && n > 0 ? n : fallback;
}

/** A model Cody knows the price of, from the environment, or Sonnet. */
function model(value: string | undefined): ChatModelId {
  if (!value) return "claude-sonnet-5-5";
  const known = CHAT_MODEL_IDS.find((id) => id === value);
  if (!known) throw new Error(`${value} isn't one of ${CHAT_MODEL_IDS.join(", ")}`);
  return known;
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
    github:
      env.CODY_GITHUB_TOKEN && env.CODY_GITHUB_REPO
        ? { token: env.CODY_GITHUB_TOKEN, repo: env.CODY_GITHUB_REPO }
        : null,
    anthropicApiKey: env.CODY_ANTHROPIC_API_KEY || null,
    chatModel: env.CODY_CHAT_MODEL ?? "claude-sonnet-5-5",
    briefModel: model(env.CODY_BRIEF_MODEL),
    chatBudgets: {
      "claude-haiku-5-5": dollars(env.CODY_CHAT_BUDGET_HAIKU, 0.1),
      // One cap for each size of model. Both versions cost the same.
      "claude-sonnet-5-5": dollars(env.CODY_CHAT_BUDGET_SONNET, 0.25),
      "claude-sonnet-5-6": dollars(env.CODY_CHAT_BUDGET_SONNET, 0.25),
      "claude-opus-5-5": dollars(env.CODY_CHAT_BUDGET_OPUS, 0.75),
      "claude-opus-5-6": dollars(env.CODY_CHAT_BUDGET_OPUS, 0.75),
    },
  };
}
