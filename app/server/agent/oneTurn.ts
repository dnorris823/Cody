// One answer from the model with no tools, for a button on a page. It records what the run cost
// and never logs the error's message, because that can quote what somebody wrote.

import { createSdkMcpServer, query } from "@anthropic-ai/claude-agent-sdk";
import type { User } from "../../shared/types.ts";
import type { ModelFile } from "../attachments.ts";
import { recordRun } from "../chat.ts";
import { type ChatDeps, lockedDown, textOf, withFiles } from "./chat.ts";
import { SERVER_NAME } from "./tools.ts";

export interface OneTurn {
  /** Its name in `agent_runs` and RUN_KINDS. */
  kind: string;
  system: string;
  prompt: string;
  /** Pictures the model sees before the prompt. */
  pictures?: ModelFile[];
  maxUsd: number;
  timeoutMs: number;
}

/** What the model wrote, as `read` understands it. Null when it failed or wrote something else. */
export async function oneTurn<T>(
  deps: ChatDeps,
  me: User,
  { kind, system, prompt, pictures = [], maxUsd, timeoutMs }: OneTurn,
  read: (text: string) => T | null,
): Promise<T | null> {
  const { db, config } = deps;
  if (!config.anthropicApiKey) return null;
  // No tools. The server exists only because the lock-down names one.
  const server = createSdkMcpServer({ name: SERVER_NAME, version: "1.0.0", tools: [] });
  const started = Date.now();
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), timeoutMs);
  let last = "";
  let outcome = "error";
  let usage = { turns: 0, input: 0, output: 0, cost: 0 };
  try {
    const run = (deps.queryFn ?? query)({
      prompt: pictures.length > 0 ? withFiles(pictures, prompt) : prompt,
      options: {
        ...lockedDown(config, server, [], abort),
        model: config.chatModel,
        systemPrompt: system,
        maxTurns: 1,
        maxBudgetUsd: maxUsd,
      },
    });
    for await (const message of run) {
      if (message.type === "assistant") last = textOf(message) || last;
      else if (message.type === "result") {
        const { usage: u } = message;
        usage = {
          turns: message.num_turns,
          input: u.input_tokens + u.cache_read_input_tokens + u.cache_creation_input_tokens,
          output: u.output_tokens,
          cost: message.total_cost_usd,
        };
        outcome = message.subtype;
      }
    }
  } catch (error) {
    outcome = abort.signal.aborted ? "timeout" : "error";
    console.error(`The ${kind} run failed:`, outcome, error instanceof Error ? error.name : "");
  } finally {
    clearTimeout(timer);
  }
  const answer = outcome === "success" ? read(last) : null;
  if (outcome === "success" && answer === null) outcome = "bad_answer";
  recordRun(db, {
    userId: me.id,
    kind,
    model: config.chatModel,
    startedAt: new Date(started).toISOString(),
    durationMs: Date.now() - started,
    turns: usage.turns,
    inputTokens: usage.input,
    outputTokens: usage.output,
    costUsd: usage.cost,
    outcome,
    error: outcome === "success" ? null : "Cody couldn't answer that.",
  });
  return answer;
}
