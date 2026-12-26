// Morning and weekly briefs (issue 25).
//
// A brief is one model call with no tools, so it uses the Anthropic API SDK
// rather than the Agent SDK that chat runs on. The model sees only what
// briefFacts.ts hands it. Topics from the web are a run of their own, in
// briefTopics.ts, before this one.
//
// Each person can write the whole prompt and pick the parts, the days, the model and
// more on the page "Your brief" (briefForms.ts). So what keeps people safe is what the model
// gets and what happens to its answer, and never a line in a prompt.
//
// "scheduled" writes a brief at the person's time, "on-demand" writes it only when they press
// the button, and "off" writes nothing.

import Anthropic from "@anthropic-ai/sdk";
import {
  BRIEF_NAME,
  type BriefForm,
  type BriefPage,
  type BriefPart,
  type BriefSample,
  DEFAULT_BRIEF_EFFORT,
  hasPart,
  systemPrompt,
  TRIES_PER_DAY,
} from "../shared/briefs.ts";
import { type ChatEffort, type ChatModelId, MODEL_PRICES } from "../shared/chatModels.ts";
import { splitLinks } from "../shared/links.ts";
import { dropPromises } from "../shared/meals.ts";
import { guardWrite } from "../shared/neverStore.ts";
import { offerSentence } from "../shared/offers.ts";
import type {
  Brief,
  BriefKind,
  BriefSlot,
  BriefSource,
  BriefsResponse,
  BriefTrigger,
  User,
} from "../shared/types.ts";
import { briefPrompt } from "./briefFacts.ts";
import { briefVoices, briefWhen, familyBrief, guardForm, readForm } from "./briefForms.ts";
import { type FoundTopics, findTopics, type TopicSearcher } from "./briefTopics.ts";
import { addDays, type Calendar, groupByDay } from "./calendar.ts";
import { recordRun } from "./chat.ts";
import { localDate } from "./dates.ts";
import { type Db, transaction } from "./db.ts";
import { dinnerLine } from "./meals.ts";
import { offersToTell } from "./offers.ts";
import { type WeatherSources, weatherLine } from "./outlook.ts";
import { type Notifier, notifyUser } from "./push.ts";
import * as repo from "./repo.ts";
import { lastSlotOn, nextSlotOn, type TimeOn, zonedInstant } from "./schedule.ts";
import type { Job } from "./scheduler.ts";

/**
 * Room for the model's thinking as well as the longest brief. Thinking counts toward
 * this limit, and a brief cut off mid-sentence is worse than none.
 */
const MAX_TOKENS: Partial<Record<ChatEffort, number>> = { low: 4000, medium: 8000, high: 16_000 };
const roomFor = (effort: ChatEffort): number => MAX_TOKENS[effort] ?? 16_000;
/** A morning brief this late is noise. The scheduler catches up, so skip it. */
const MORNING_LATE_MS = 3 * 3600_000;
/** Briefs one person may ask for in a day. Bounds the spend on the button. */
export const ON_DEMAND_PER_DAY = 5;

export interface WrittenText {
  /** Null when the model gave no brief worth saving. Its tokens still cost money. */
  text: string | null;
  /** Why there is no text: "refusal", "max_tokens" or "bad_answer". Null with text. */
  problem: string | null;
  inputTokens: number;
  outputTokens: number;
}

export interface BriefRequest {
  system: string;
  prompt: string;
  model: ChatModelId;
  effort: ChatEffort;
}

/** Writes one brief from a system prompt and the facts. Tests pass a fake. */
export interface BriefWriter {
  /** The model for whoever picked none. */
  model: ChatModelId;
  write(request: BriefRequest): Promise<WrittenText>;
}

export class BriefError extends Error {
  override name = "BriefError";
  /** Never 503: the frontend reads 502 to 504 as "Cody's server is down". */
  readonly status: 409 | 424 | 429;
  constructor(message: string, status: 409 | 424 | 429) {
    super(message);
    this.status = status;
  }
}

/** The whole request. It has no tools, whatever the prompt says. */
export const writerRequest = ({ system, prompt, model, effort }: BriefRequest) =>
  ({
    model,
    max_tokens: roomFor(effort),
    system,
    messages: [{ role: "user", content: prompt }],
    output_config: { effort },
  }) satisfies Anthropic.MessageCreateParamsNonStreaming;

/** The real writer. One request. */
export function anthropicWriter(apiKey: string, model: ChatModelId): BriefWriter {
  const client = new Anthropic({ apiKey, maxRetries: 1 });
  const write: BriefWriter["write"] = async (request) => {
    const response = await client.messages.create(writerRequest(request), {
      timeout: request.effort === "low" ? 60_000 : 240_000,
    });
    const text = response.content
      .flatMap((block) => (block.type === "text" ? [block.text] : []))
      .join("")
      .trim();
    const stopped = response.stop_reason;
    const problem =
      stopped === "refusal" || stopped === "max_tokens" ? stopped : text ? null : "bad_answer";
    return {
      text: problem ? null : text,
      problem,
      inputTokens: response.usage.input_tokens,
      outputTokens: response.usage.output_tokens,
    };
  };
  return { model, write };
}

export interface BriefDeps {
  db: Db;
  timezone: string;
  calendar: Calendar;
  notifier: Notifier;
  /** Null when no API key is set. Briefs are off. */
  writer: BriefWriter | null;
  /** Looks topics up. Without one a brief says that it couldn't. */
  searcher?: TopicSearcher | null | undefined;
  /** Leave it out for a brief without a line about the weather. */
  weather?: Pick<WeatherSources, "forecast"> | undefined;
}

// ---------------------------------------------------------------- writing

async function readDays(deps: BriefDeps, today: string, count: number) {
  const { calendar, timezone } = deps;
  try {
    const events = await calendar.eventsBetween(
      zonedInstant(today, "00:00", timezone),
      zonedInstant(addDays(today, count), "00:00", timezone),
    );
    return groupByDay(events, today, count, timezone);
  } catch (error) {
    // A brief without the calendar still beats no brief.
    console.error("Brief could not read the calendar:", error);
    return null;
  }
}

/**
 * One sentence about plans Cody offers for the first time (issue 206). Code adds
 * it after the model's text, so it is always there, once, and costs nothing.
 */
async function newOffers(deps: BriefDeps, user: User, today: string, now: Date) {
  try {
    const { offers, told } = await offersToTell(deps, user.id, now);
    const sentence = offerSentence(offers, today);
    return sentence === null ? null : { sentence, told };
  } catch (error) {
    console.error("Brief could not read the plan offers:", error);
    return null;
  }
}

const NO_TOPICS = "Cody couldn't look up your topics this time.";

/**
 * The text with no address left in it, for a brief that read web pages. The page shows a brief
 * as plain text, so nothing in it opens. This also stops a page from asking somebody to type one.
 */
export const withoutLinks = (text: string): string =>
  splitLinks(text)
    .map((part) => (typeof part === "string" ? part : part.label))
    .join("")
    .replace(/\bhttps?:\/\/\S+/gi, "")
    .replace(/ {2,}/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .trim();

/**
 * One call to the model, with its cost in `agent_runs` next to every other
 * run, so "What Cody costs" counts briefs. A call that gave no brief counts
 * too: its tokens were still paid for.
 */
async function writeAndRecord(
  db: Db,
  writer: BriefWriter,
  user: User,
  request: BriefRequest,
  kind: "brief" | "sample",
): Promise<{ text: string; inputTokens: number; outputTokens: number; costUsd: number }> {
  const started = Date.now();
  let written: WrittenText | null = null;
  let outcome = "error";
  try {
    written = await writer.write(request);
    outcome = written.problem ?? "success";
  } catch (error) {
    // The rest of an error could hold the prompt.
    const name = error instanceof Error ? error.name : "unknown";
    console.error("Brief call failed:", name, error instanceof Anthropic.APIError && error.status);
  }
  const price = MODEL_PRICES[request.model];
  const inputTokens = written?.inputTokens ?? 0;
  const outputTokens = written?.outputTokens ?? 0;
  const costUsd = (inputTokens * price.input + outputTokens * price.output) / 1_000_000;
  const failed = written === null || written.text === null;
  recordRun(db, {
    userId: user.id,
    kind,
    model: request.model,
    effort: request.effort,
    startedAt: new Date(started).toISOString(),
    durationMs: Date.now() - started,
    turns: 1,
    inputTokens,
    outputTokens,
    costUsd,
    outcome,
    error: failed ? "Cody couldn't write the brief." : null,
  });
  if (written === null) {
    throw new BriefError("Cody couldn't reach its AI service just now. Try again soon.", 424);
  }
  if (written.text === null) {
    throw new BriefError("Cody couldn't write that brief. Try again soon.", 424);
  }
  return { text: written.text, inputTokens, outputTokens, costUsd };
}

interface Composed {
  body: string;
  sources: BriefSource[];
  model: ChatModelId;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  /** Marks the plan offers in it as told. A sample never does. */
  told: () => void;
}

/** Read what this brief needs and nothing else, then write it. It saves nothing. */
async function compose(
  deps: BriefDeps & { writer: BriefWriter },
  user: User,
  kind: BriefKind,
  form: BriefForm,
  now: Date,
  run: {
    kind: "brief" | "sample";
    topics: (today: string) => Promise<{ found: FoundTopics | null; costUsd: number }>;
  },
): Promise<Composed> {
  const { db, writer, timezone } = deps;
  const today = localDate(now, timezone);
  const has = (part: BriefPart) => hasPart(kind, form, part);
  const [days, tomorrow, topics, news, sky] = await Promise.all([
    has("events") ? readDays(deps, today, kind === "morning" ? 1 : 7) : [],
    has("tomorrow") ? readDays(deps, addDays(today, 1), 1) : [],
    has("topics") ? run.topics(today) : null,
    has("offers") ? newOffers(deps, user, today, now) : null,
    has("weather") && deps.weather ? weatherLine(db, deps.weather, timezone, now) : null,
  ]);
  const dinner = has("dinner") ? dinnerLine(db, today) : null;
  // Under Cody's instructions code adds these after the model's text, so each is there once and
  // says what the page says. A person's own prompt decides where they go.
  const own = form.prompt !== null;
  const lines = [
    dinner ?? (own && has("dinner") ? "Dinner tonight: nothing planned." : null),
    sky ?? (own && has("weather") ? "There is no forecast just now." : null),
    news?.sentence,
  ].filter((line) => typeof line === "string");

  const model = form.model ?? writer.model;
  const effort = form.effort ?? DEFAULT_BRIEF_EFFORT;
  const facts = {
    user,
    people: repo.listUsers(db),
    today,
    days,
    tomorrow,
    topics: topics?.found?.text ?? null,
    lines: own ? lines : [],
  };
  const prompt = briefPrompt(db, timezone, kind, facts, now, form);
  const system = systemPrompt(kind, form, briefVoices(db, user.id));
  const written = await writeAndRecord(
    db,
    writer,
    user,
    { system, prompt, model, effort },
    run.kind,
  );

  let text = written.text;
  if (topics) text = withoutLinks(text);
  // Cody's instructions keep the model off food. A person's prompt may not.
  if (own) text = dropPromises(text, prompt);
  if (!text) throw new BriefError("Cody couldn't write that brief. Try again soon.", 424);
  const missing = topics && !topics.found ? NO_TOPICS : null;
  return {
    body: [text, ...(own ? [] : lines), missing].filter(Boolean).join("\n\n"),
    sources: topics?.found?.sources ?? [],
    model,
    inputTokens: written.inputTokens,
    outputTokens: written.outputTokens,
    costUsd: written.costUsd + (topics?.costUsd ?? 0),
    told: () => news?.told(),
  };
}

const lookUp =
  (deps: BriefDeps, user: User, form: BriefForm) =>
  async (today: string): Promise<{ found: FoundTopics | null; costUsd: number }> =>
    deps.searcher
      ? findTopics(deps.db, deps.searcher, user.id, form.topics, today)
      : { found: null, costUsd: 0 };

/** The deps with a writer, or a clear answer when there is no API key. */
function withWriter(deps: BriefDeps): BriefDeps & { writer: BriefWriter } {
  const { writer } = deps;
  if (!writer) throw new BriefError("Briefs need an Anthropic API key on the server.", 424);
  return { ...deps, writer };
}

/** People waiting on a brief. One at a time each, so a double tap costs once. */
const writing = new Set<number>();

/** Write, guard and save one brief. Throws if the guard or the model fails. */
export async function writeBrief(
  deps: BriefDeps,
  user: User,
  kind: BriefKind,
  trigger: BriefTrigger,
  now = new Date(),
): Promise<Brief> {
  const { db } = deps;
  const ready = withWriter(deps);
  if (writing.has(user.id)) throw new BriefError("Cody is already writing your brief.", 409);
  writing.add(user.id);
  try {
    const form = readForm(db, user.id, kind);
    const made = await compose(ready, user, kind, form, now, {
      kind: "brief",
      topics: lookUp(deps, user, form),
    });
    return transaction(db, () => {
      made.told();
      return repo.saveBrief(db, {
        userId: user.id,
        kind,
        forDate: localDate(now, deps.timezone),
        body: made.body,
        sources: made.sources,
        trigger,
        model: made.model,
        inputTokens: made.inputTokens,
        outputTokens: made.outputTokens,
      });
    });
  } finally {
    writing.delete(user.id);
  }
}

// ---------------------------------------------------------------- the page "Your brief"

/** People waiting on a sample. Apart from `writing`, so a sample never costs them a real brief. */
const trying = new Set<number>();
/**
 * What the last sample found on the web, so ten tries at a prompt don't pay for ten searches.
 * In memory only, for one day and the same topics.
 */
const lastFound = new WeakMap<Db, Map<number, { key: string; found: FoundTopics }>>();

const startOfToday = (deps: BriefDeps, now: Date): Date =>
  zonedInstant(localDate(now, deps.timezone), "00:00", deps.timezone);

function triesLeft(deps: BriefDeps, userId: number, now: Date): number {
  const { n } = deps.db
    .prepare(
      "SELECT COUNT(*) AS n FROM agent_runs WHERE user_id = ? AND kind = 'sample' AND started_at >= ?",
    )
    .get(userId, startOfToday(deps, now).toISOString()) as { n: number };
  return Math.max(0, TRIES_PER_DAY - n);
}

/** A person's own page. Only they get it. */
export function briefPage(
  deps: BriefDeps,
  user: User,
  model: ChatModelId,
  now = new Date(),
): BriefPage {
  const { db } = deps;
  return {
    enabled: deps.writer !== null,
    morning: readForm(db, user.id, "morning"),
    weekly: readForm(db, user.id, "weekly"),
    family: {
      morning: familyBrief(db, user.id, "morning"),
      weekly: familyBrief(db, user.id, "weekly"),
    },
    voices: briefVoices(db, user.id),
    model: deps.writer?.model ?? model,
    triesLeft: triesLeft(deps, user.id, now),
  };
}

/** A sample from the real day with what is on the screen. Only its cost is kept. */
export async function tryBrief(
  deps: BriefDeps,
  user: User,
  kind: BriefKind,
  form: BriefForm,
  now = new Date(),
): Promise<BriefSample> {
  const ready = withWriter(deps);
  guardForm(form);
  if (trying.has(user.id)) throw new BriefError("Cody is still writing your last sample.", 409);
  if (triesLeft(deps, user.id, now) === 0) {
    throw new BriefError("That's enough samples for today. Try again tomorrow.", 429);
  }
  trying.add(user.id);
  try {
    const made = await compose(ready, user, kind, form, now, {
      kind: "sample",
      topics: async (today) => {
        const key = JSON.stringify([today, form.topics]);
        const kept = lastFound.get(deps.db) ?? new Map();
        lastFound.set(deps.db, kept);
        const before = kept.get(user.id);
        if (before?.key === key) return { found: before.found, costUsd: 0 };
        const answer = await lookUp(deps, user, form)(today);
        if (answer.found) kept.set(user.id, { key, found: answer.found });
        return answer;
      },
    });
    guardWrite(made.body);
    return {
      text: made.body,
      sources: made.sources,
      costUsd: made.costUsd,
      triesLeft: triesLeft(deps, user.id, now),
    };
  } finally {
    trying.delete(user.id);
  }
}

// ---------------------------------------------------------------- what the page shows

/** The latest brief that still describes now: today's morning, or this week's. */
function current(db: Db, userId: number, kind: BriefKind, today: string): Brief | null {
  const brief = repo.latestBrief(db, userId, kind);
  if (!brief) return null;
  if (kind === "morning") return brief.forDate === today ? brief : null;
  return brief.forDate > addDays(today, -7) ? brief : null;
}

/** When the next one comes. A morning brief at the same time every day needs no weekday. */
function arrives(kind: BriefKind, timeOn: TimeOn, now: Date, timezone: string) {
  const times = [0, 1, 2, 3, 4, 5, 6].map(timeOn);
  const next = nextSlotOn(timeOn, now, timezone) ?? { weekday: 0, time: "07:00" };
  const same = kind === "morning" && times.every((time) => time === times[0]);
  return { time: next.time, weekday: same ? null : next.weekday };
}

function slot(deps: BriefDeps, user: User, kind: BriefKind, now: Date): BriefSlot {
  const { db, timezone } = deps;
  const { mode, timeOn } = briefWhen(db, user.id, kind);
  const latest = current(db, user.id, kind, localDate(now, timezone));
  const startOfDay = startOfToday(deps, now);
  const underCap = repo.onDemandBriefsSince(db, user.id, startOfDay) < ON_DEMAND_PER_DAY;
  // A scheduled brief needs the button only before its first run.
  const wanted = mode === "on-demand" || (mode === "scheduled" && latest === null);
  return {
    mode,
    ...arrives(kind, timeOn, now, timezone),
    latest,
    canAsk: deps.writer !== null && wanted && underCap,
  };
}

export function briefsFor(deps: BriefDeps, user: User, now = new Date()): BriefsResponse {
  return {
    enabled: deps.writer !== null,
    morning: slot(deps, user, "morning", now),
    weekly: slot(deps, user, "weekly", now),
  };
}

/** A person pressed the button. */
export async function askForBrief(
  deps: BriefDeps,
  user: User,
  kind: BriefKind,
  now = new Date(),
): Promise<Brief> {
  const state = slot(deps, user, kind, now);
  if (state.mode === "off") {
    throw new BriefError(`Your ${BRIEF_NAME[kind]} is off. Turn it on in Your brief.`, 409);
  }
  const startOfDay = startOfToday(deps, now);
  if (repo.onDemandBriefsSince(deps.db, user.id, startOfDay) >= ON_DEMAND_PER_DAY) {
    throw new BriefError("That's enough briefs for today. Try again tomorrow.", 429);
  }
  return writeBrief(deps, user, kind, "on-demand", now);
}

// ---------------------------------------------------------------- scheduled runs

/** Only that it is ready. A phone shows this on its lock screen, to anyone who looks. */
const READY: Record<BriefKind, { title: string; body: string }> = {
  morning: { title: "Your morning brief", body: "It's ready to read." },
  weekly: { title: "Your week ahead", body: "Your weekly brief is ready to read." },
};

/** When this brief was last due, or null when it never was or its day came before a change. */
function lastDue(deps: BriefDeps, userId: number, kind: BriefKind, now: Date): Date | null {
  const { timeOn, since } = briefWhen(deps.db, userId, kind);
  const slot = lastSlotOn(timeOn, now, deps.timezone);
  if (slot === null || since === null) return slot;
  const changed = localDate(new Date(since), deps.timezone);
  return localDate(slot, deps.timezone) < changed ? null : slot;
}

async function scheduledRun(deps: BriefDeps, user: User, kind: BriefKind, now: Date) {
  const { db, timezone } = deps;
  if (briefWhen(db, user.id, kind).mode !== "scheduled") return;
  if (kind === "morning") {
    const due = lastDue(deps, user.id, kind, now);
    if (due === null || now.getTime() - due.getTime() > MORNING_LATE_MS) return;
  }
  // Someone already asked for today's. Don't pay for a second one.
  if (repo.latestBrief(db, user.id, kind)?.forDate === localDate(now, timezone)) return;
  await writeBrief(deps, user, kind, "scheduled", now);
  await notifyUser(db, deps.notifier, user.id, { ...READY[kind], url: "/?brief", tag: "brief" });
}

/** One morning job and one weekly job per person, on their own days and at their own times. */
export function briefJobs(deps: BriefDeps): Job[] {
  if (!deps.writer) return [];
  return repo.listUsers(deps.db).flatMap((user) =>
    (["morning", "weekly"] as const).map(
      (kind): Job => ({
        name: `brief:${kind}:${user.id}`,
        // A slot that passed since the last run is due once, however many passed.
        due: (last, ctx) => {
          const slot = lastDue(deps, user.id, kind, ctx.now);
          return slot !== null && Date.parse(last) < slot.getTime();
        },
        run: (ctx) => scheduledRun(deps, user, kind, ctx.now),
      }),
    ),
  );
}
