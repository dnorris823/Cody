// One run of Cody over a long talk: the Sunday reset and Tell Cody share it.
//
// The words come in with each request and go no further than the model. Never save
// them, and never log them: the database goes into the backups. An error's message
// can quote the prompt, so only the error's name reaches the log.
//
// A run only reads. It uses the same lock-down as the chat in `chat.ts`, and it
// answers with JSON. What people approve is saved somewhere else.

import { createSdkMcpServer, query } from "@anthropic-ai/claude-agent-sdk";
import { guardWrite } from "../../shared/neverStore.ts";
import type { TalkAnswer } from "../../shared/talk.ts";
import type { User } from "../../shared/types.ts";
import { recordRun } from "../chat.ts";
import { type ChatDeps, lockedDown, TIMEOUT_MS, textOf, type ValidChoice } from "./chat.ts";
import { type resetTools, SERVER_NAME, type ToolContext, toolNames } from "./tools.ts";

/** People Cody is already working for. One run at a time each. */
const busy = new Set<number>();

export interface TalkRequest {
  /** Everything they said, as the phone heard it and as they corrected it. */
  talk: string;
  /** Every question so far. */
  answers: TalkAnswer[];
  /** How many times Cody has asked already. */
  round: number;
  choice: ValidChoice;
}

export interface TalkRun<T> {
  /** What it is called in `agent_runs`. */
  kind: "reset" | "tell";
  systemPrompt: string;
  /** The tools it may use, all of them lookups. */
  tools: (ctx: ToolContext) => ReturnType<typeof resetTools>;
  maxTurns: number;
  maxBudgetUsd: number;
  /** Time on top of the chat's own limit. Reading a long talk takes longer. */
  extraMs: number;
  /** The answer, or null when it can't be used. */
  parse: (text: string) => T | null;
}

/** What they said, then Cody's questions with their answers. */
export function talkPrompt({ talk, answers }: Pick<TalkRequest, "talk" | "answers">): string {
  const said = `What the phone heard:\n\n${talk}`;
  if (answers.length === 0) return said;
  const lines = answers.map(
    ({ question, answer }) =>
      `You asked: ${question}\nThey answered: ${answer ?? "(they skipped this, so leave it as it is)"}`,
  );
  return `${said}\n\nYour questions and their answers:\n\n${lines.join("\n\n")}`;
}

const FAILURES: Record<string, string> = {
  error_max_turns: "Cody looked things up for too long and didn't get to an answer.",
  error_max_budget_usd:
    "Cody hit its spending limit for one step. Pick a smaller model or less thinking.",
};

/**
 * Run it once. It yields each tool as Cody uses it, and an error in a sentence for
 * the person. It returns the answer, or null after an error. Throws a NeverStoreError
 * before anything is sent if the words hold something Cody never stores. Saves
 * nothing but what the run cost.
 */
export async function* runTalk<T>(
  deps: ChatDeps,
  me: User,
  request: TalkRequest,
  run: TalkRun<T>,
  abort: AbortController,
): AsyncGenerator<{ type: "tool"; name: string } | { type: "error"; error: string }, T | null> {
  const { db, config } = deps;
  guardWrite(request.talk, ...request.answers.map((a) => a.answer));
  if (!config.anthropicApiKey) {
    yield {
      type: "error",
      error: "Cody isn't set up. Add CODY_ANTHROPIC_API_KEY to the server's .env.",
    };
    return null;
  }
  if (busy.has(me.id)) {
    yield {
      type: "error",
      error: "Cody is still working on the last step. Try again in a minute.",
    };
    return null;
  }

  const used: string[] = [];
  const tools = run.tools({
    db,
    timezone: config.timezone,
    notifier: deps.notifier,
    calendar: deps.calendar,
    user: me,
    onTool: (name) => used.push(name),
  });
  const server = createSdkMcpServer({ name: SERVER_NAME, version: "1.0.0", tools });
  const { model, effort } = request.choice;

  busy.add(me.id);
  const started = Date.now();
  let late = false;
  const timer = setTimeout(() => {
    late = true;
    abort.abort();
  }, TIMEOUT_MS[effort] + run.extraMs);
  let last = "";
  let outcome = "error";
  let failure: string | null = null;
  let usage = { turns: 0, input: 0, output: 0, cost: 0 };

  try {
    const messages = (deps.queryFn ?? query)({
      prompt: talkPrompt(request),
      options: {
        ...lockedDown(config, server, toolNames(tools), abort),
        model,
        effort,
        systemPrompt: run.systemPrompt,
        maxTurns: run.maxTurns,
        maxBudgetUsd: run.maxBudgetUsd,
      },
    });
    for await (const message of messages) {
      while (used.length > 0) yield { type: "tool", name: used.shift() as string };
      if (message.type === "assistant") {
        const part = textOf(message);
        if (part) last = part;
      } else if (message.type === "result") {
        usage = {
          turns: message.num_turns,
          input:
            message.usage.input_tokens +
            message.usage.cache_read_input_tokens +
            message.usage.cache_creation_input_tokens,
          output: message.usage.output_tokens,
          cost: message.total_cost_usd,
        };
        outcome = message.subtype;
      }
    }
    if (outcome !== "success") failure = FAILURES[outcome] ?? "Cody couldn't work that out.";
  } catch (error) {
    // The SDK reports a limit it hit as a result, and then throws as well.
    const limited = outcome.startsWith("error_");
    if (!limited) outcome = abort.signal.aborted ? (late ? "timeout" : "stopped") : "error";
    failure = limited
      ? (FAILURES[outcome] ?? "Cody couldn't work that out.")
      : late
        ? "Cody took too long."
        : "Cody couldn't reach its AI service just now.";
    // Never the message: it could quote what people said.
    console.error(`The ${run.kind} run failed:`, outcome, error instanceof Error ? error.name : "");
  } finally {
    clearTimeout(timer);
    busy.delete(me.id);
  }

  const parsed = failure ? null : run.parse(last);
  if (!failure && !parsed) {
    outcome = "bad_answer";
    failure = "Cody couldn't work that out.";
  }
  recordRun(db, {
    userId: me.id,
    kind: run.kind,
    model,
    effort,
    startedAt: new Date(started).toISOString(),
    durationMs: Date.now() - started,
    turns: usage.turns,
    inputTokens: usage.input,
    outputTokens: usage.output,
    costUsd: usage.cost,
    outcome,
    error: failure,
  });
  if (failure || !parsed) {
    yield { type: "error", error: `${failure} Nothing is lost. Try again.` };
    return null;
  }
  return parsed;
}
