// The models and reasoning levels a chat can use (issue 170).
//
// The SDK reports each model's effort levels only from inside a running CLI
// session, so the server would have to start the CLI to draw a picker. The
// table lives here instead. On 2026-12-08, claude-agent-sdk 0.3.329 reported
// low, medium, high, xhigh and max for all three models, plus adaptive
// thinking. On 2026-12-22 the 5.6 models ran on the same SDK at low and
// xhigh. Check `supportedModels()` again when the SDK or a model changes.

export const CHAT_MODELS = [
  {
    value: "claude-haiku-5-5",
    label: "Haiku 5.5",
    help: "Fastest and cheapest. Good for quick lookups.",
  },
  {
    value: "claude-sonnet-5-5",
    label: "Sonnet 5.5",
    help: "Quick and capable. Right for most questions.",
  },
  {
    value: "claude-sonnet-5-6",
    label: "Sonnet 5.6",
    help: "The newer Sonnet, at the same price.",
  },
  {
    value: "claude-opus-5-5",
    label: "Opus 5.5",
    help: "Slower and costs more. Better at planning and hard questions.",
  },
  {
    value: "claude-opus-5-6",
    label: "Opus 5.6",
    help: "The newer Opus, at the same price. Anthropic keeps what you send it, and its answers, for 30 days.",
  },
] as const;

export type ChatModelId = (typeof CHAT_MODELS)[number]["value"];

/**
 * Dollars per million tokens, from Anthropic's price list on 2026-12-22. The
 * Agent SDK reports what each run cost. A plain Messages API call, such as a
 * brief, reports only tokens, so its cost comes from here.
 */
export const MODEL_PRICES: Record<ChatModelId, { input: number; output: number }> = {
  "claude-haiku-5-5": { input: 0.1, output: 0.5 },
  "claude-sonnet-5-5": { input: 2, output: 10 },
  "claude-sonnet-5-6": { input: 2, output: 10 },
  "claude-opus-5-5": { input: 4, output: 20 },
  "claude-opus-5-6": { input: 4, output: 20 },
};

/**
 * The SDK's effort levels, least first. There is no Off. The API refuses
 * `thinking: disabled` on every model here but Haiku, and the SDK never sends
 * it: it thinks at medium instead. So Low is the least Cody can offer.
 */
export const CHAT_EFFORTS = [
  { value: "low", label: "Low", help: "The least thinking, and the fastest answer." },
  { value: "medium", label: "Medium", help: "Some thinking." },
  { value: "high", label: "High", help: "Thinks it through. The usual level." },
  { value: "xhigh", label: "Extra high", help: "Thinks longer. Slower and costs more." },
  { value: "max", label: "Max", help: "Thinks as long as it needs. The slowest and costliest." },
] as const;

export type ChatEffort = (typeof CHAT_EFFORTS)[number]["value"];

export const CHAT_MODEL_IDS = CHAT_MODELS.map((m) => m.value) as [ChatModelId, ...ChatModelId[]];
export const CHAT_EFFORT_IDS = CHAT_EFFORTS.map((e) => e.value) as [ChatEffort, ...ChatEffort[]];

/** The levels up to and including `most`, for work that more thinking doesn't help. */
export const chatEffortsUpTo = (most: ChatEffort) =>
  CHAT_EFFORTS.slice(0, CHAT_EFFORTS.findIndex((e) => e.value === most) + 1);

/** Sonnet at high, the API's own default effort. This was every chat before issue 170. */
export const DEFAULT_CHAT_MODEL: ChatModelId = "claude-sonnet-5-5";
export const DEFAULT_CHAT_EFFORT: ChatEffort = "high";

export function isChatModel(value: unknown): value is ChatModelId {
  return CHAT_MODELS.some((m) => m.value === value);
}

/** Off was a choice until 2026-12-22. A page left open since then may still send it. */
export const RETIRED_OFF = "off";

/** A retired Off becomes Low, the nearest level. Anything else stays as it is. */
export function currentEffort(value: unknown): unknown {
  return value === RETIRED_OFF ? "low" : value;
}

export function isChatEffort(value: unknown): value is ChatEffort {
  return CHAT_EFFORTS.some((e) => e.value === value);
}

/** "Sonnet 5.5" and "High" for the chat box's model chip (issue 184). */
export function choiceParts(
  model: string | null,
  effort: string | null,
): { model: string; thinking: string } {
  const e = CHAT_EFFORTS.find((x) => x.value === effort);
  return {
    model: CHAT_MODELS.find((x) => x.value === model)?.label ?? model ?? "",
    thinking: e?.label ?? effort ?? "",
  };
}

/** "Sonnet 5.5, high thinking". DESIGN.md bans meta strings joined with middle dots. */
export function choiceName(model: string | null, effort: string | null): string {
  const m = CHAT_MODELS.find((x) => x.value === model)?.label ?? model ?? "";
  const e = CHAT_EFFORTS.find((x) => x.value === effort);
  // An answer from before Off was retired still says what the person had picked.
  const thinking = e
    ? `${e.label.toLowerCase()} thinking`
    : effort === RETIRED_OFF
      ? "thinking off"
      : effort;
  return [m, thinking].filter(Boolean).join(", ");
}
