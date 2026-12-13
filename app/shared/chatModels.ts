// The models and reasoning levels a chat can use (issue 170).
//
// The SDK reports each model's effort levels only from inside a running CLI
// session, so the server would have to start the CLI to draw a picker. The
// table lives here instead. On 2026-12-08, claude-agent-sdk 0.3.329 reported
// low, medium, high, xhigh and max for all three models, plus adaptive
// thinking. Check `supportedModels()` again when the SDK or a model changes.

export const CHAT_MODELS = [
  {
    value: "claude-haiku-5-5",
    label: "Haiku",
    help: "Fastest and cheapest. Good for quick lookups.",
  },
  {
    value: "claude-sonnet-5-5",
    label: "Sonnet",
    help: "Quick and capable. Right for most questions.",
  },
  {
    value: "claude-opus-5-5",
    label: "Opus",
    help: "Slower and costs more. Better at planning and hard questions.",
  },
] as const;

export type ChatModelId = (typeof CHAT_MODELS)[number]["value"];

/**
 * Dollars per million tokens, from Anthropic's price list on 2026-11-03. The
 * Agent SDK reports what each run cost. A plain Messages API call, such as a
 * brief, reports only tokens, so its cost comes from here.
 */
export const MODEL_PRICES: Record<ChatModelId, { input: number; output: number }> = {
  "claude-haiku-5-5": { input: 0.1, output: 0.5 },
  "claude-sonnet-5-5": { input: 2, output: 10 },
  "claude-opus-5-5": { input: 4, output: 20 },
};

/** Off turns thinking off. The rest are the SDK's effort levels, least first. */
export const CHAT_EFFORTS = [
  { value: "off", label: "Off", help: "No thinking. The fastest answer." },
  { value: "low", label: "Low", help: "A little thinking." },
  { value: "medium", label: "Medium", help: "Some thinking." },
  { value: "high", label: "High", help: "Thinks it through. The usual level." },
  { value: "xhigh", label: "Extra high", help: "Thinks longer. Slower and costs more." },
  { value: "max", label: "Max", help: "Thinks as long as it needs. The slowest and costliest." },
] as const;

export type ChatEffort = (typeof CHAT_EFFORTS)[number]["value"];

export const CHAT_MODEL_IDS = CHAT_MODELS.map((m) => m.value) as [ChatModelId, ...ChatModelId[]];
export const CHAT_EFFORT_IDS = CHAT_EFFORTS.map((e) => e.value) as [ChatEffort, ...ChatEffort[]];

/** Sonnet at high, the API's own default effort. This was every chat before issue 170. */
export const DEFAULT_CHAT_MODEL: ChatModelId = "claude-sonnet-5-5";
export const DEFAULT_CHAT_EFFORT: ChatEffort = "high";

export function isChatModel(value: unknown): value is ChatModelId {
  return CHAT_MODELS.some((m) => m.value === value);
}

export function isChatEffort(value: unknown): value is ChatEffort {
  return CHAT_EFFORTS.some((e) => e.value === value);
}

/** "Sonnet" and "High" for the chat box's model chip (issue 184). */
export function choiceParts(
  model: string | null,
  effort: string | null,
): { model: string; thinking: string } {
  const e = CHAT_EFFORTS.find((x) => x.value === effort);
  return {
    model: CHAT_MODELS.find((x) => x.value === model)?.label ?? model ?? "",
    thinking: !e ? (effort ?? "") : e.value === "off" ? "No thinking" : e.label,
  };
}

/** "Sonnet, high thinking". DESIGN.md bans meta strings joined with middle dots. */
export function choiceName(model: string | null, effort: string | null): string {
  const m = CHAT_MODELS.find((x) => x.value === model)?.label ?? model ?? "";
  const e = CHAT_EFFORTS.find((x) => x.value === effort);
  const thinking = !e
    ? effort
    : e.value === "off"
      ? "no thinking"
      : `${e.label.toLowerCase()} thinking`;
  return [m, thinking].filter(Boolean).join(", ");
}
