// How Cody talks in chat. Both sides use the list: the settings page shows it,
// and the server checks a saved value against it. The words Cody gets for each
// style live in server/agent/chatStyle.ts, because only the agent reads them.

export const CHAT_STYLES = [
  {
    value: "plain",
    label: "Plain",
    help: "Short, clear sentences. Cody's usual voice.",
  },
  {
    value: "brief",
    label: "Just the facts",
    help: "As few words as possible. Lists over sentences.",
  },
  {
    value: "friendly",
    label: "Friendly",
    help: "Warm and encouraging, with a little humour.",
  },
  {
    value: "kids",
    label: "For kids",
    help: "Simple words, short sentences, and cheering on.",
  },
  {
    value: "big-liz",
    label: "BIG LIZ",
    help: "Royal, after Queen Elizabeth II. Gracious, dutiful and very dry.",
  },
  {
    value: "slang",
    label: "Slang",
    help: "Millennial and Gen Z slang, memes and a lot of emojis.",
  },
  {
    value: "theme",
    label: "Match my theme",
    help: "Talks like your theme looks. Jet Age is the flight deck, Ink is the bulletin.",
  },
] as const;

export type ChatStyle = (typeof CHAT_STYLES)[number]["value"];

/** Plain is how Cody talked before there was a choice. */
export const DEFAULT_CHAT_STYLE: ChatStyle = "plain";

export function isChatStyle(value: unknown): value is ChatStyle {
  return CHAT_STYLES.some((s) => s.value === value);
}
