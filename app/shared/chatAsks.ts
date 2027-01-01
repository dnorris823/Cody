// When Cody asks before it changes something in the chat. Each person picks.

export const CHAT_ASKS = [
  { value: "undo", label: "Do it, and ask for deletes or big changes" },
  { value: "card", label: "Always ask first" },
  { value: "never", label: "Never ask" },
];
export type ChatAsks = "undo" | "card" | "never";
export const DEFAULT_CHAT_ASKS: ChatAsks = "undo";

/** With "undo", how many changes one answer makes before the rest wait for a yes. */
export const CHANGES_AT_ONCE = 3;
/** A change that waited this long is gone. The person can ask for it again. */
export const ASK_KEEP_MS = 24 * 3_600_000;
