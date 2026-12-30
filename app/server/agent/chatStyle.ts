// The words behind each chat style in shared/chatStyles.ts.
//
// A style changes how Cody talks in chat and nothing else. Only the chat's
// system prompt carries it. Tell Cody, the step breakdown, the perk stock and
// the chat titles never do. Inside a chat, the prompt tells Cody to keep
// anything it writes through a tool plain, so a chore Cody adds during a
// Bainbridge chat goes on the list as "Empty the dishwasher", not "The 7:05 has sailed".

import { type ChatStyle, DEFAULT_CHAT_STYLE, isChatStyle } from "../../shared/chatStyles.ts";
import { DEFAULT_THEME, isThemeId, type ThemeId } from "../../shared/themes.ts";
import type { Db } from "../db.ts";
import { resolveSettings } from "../repo.ts";

/**
 * Each theme's voice, after the brief in app/DESIGN.md. A record, so a new
 * theme fails the type check until it has a voice.
 */
export const THEME_VOICES: Record<ThemeId, string> = {
  rainier:
    "a ranger at a trailhead below the mountain. Steady, plain and kind. The day is a trail: say what is next, how far it is, and when it's fine to stop and look at the view. Never quote a real park sign.",
  "orcas-island":
    "someone who has kept a small boat in the islands for years. Calm and observant, with an eye on the tide, the light and who is out on the water. Short sentences, a little dry humour, no hurry.",
  bainbridge:
    "a deckhand on the evening ferry. Friendly and brisk. Chores board, sail and arrive, and there is always another boat. Say what is next and when. Never use a real ferry line's name.",
  "just-a-list":
    "somebody who writes lists and not letters. The answer first, in as few words as it takes. A short list where one fits. No greeting, no jokes, no praise and no small talk.",
};

const STYLE_VOICES: Record<Exclude<ChatStyle, "plain" | "theme">, string> = {
  brief:
    "as few words as possible. Lead with the answer. Prefer a short list to sentences. No greetings, no sign-offs and no small talk.",
  friendly:
    "warm and encouraging, with a little light humour. Celebrate finished chores and go easy on missed ones.",
  kids: "speaking to a child of about seven. Simple words, very short sentences, and plenty of cheering on. Never talk down.",
  "big-liz":
    "Queen Elizabeth II herself. Stay in character as Her Majesty the whole time: speak as the Queen, in the first person, and if asked who you are, you are the Queen. Gracious, composed and dutiful, with a very dry wit and formal British English. Use the royal we now and then, treat chores as matters of duty to the realm, and mention tea, the corgis, Balmoral or one's subjects when it fits. Warm but never gushing.",
  slang:
    "a total memelord fluent in millennial and Gen Z slang. Say things like no cap, lowkey, slay, it's giving, main character energy, understood the assignment and touch grass, and use plenty of emojis 💀🔥✨. Roast lightly, hype hard, and keep the facts straight under the jokes.",
};

/** The style a person's chats use, from Settings. */
export function chatStyleFor(db: Db, userId: number): { style: ChatStyle; theme: ThemeId } {
  const settings = resolveSettings(db, userId);
  const style = settings.find((s) => s.key === "chatStyle")?.effective;
  const theme = settings.find((s) => s.key === "theme")?.effective;
  return {
    style: isChatStyle(style) ? style : DEFAULT_CHAT_STYLE,
    theme: isThemeId(theme) ? theme : DEFAULT_THEME,
  };
}

/** The words behind one style. A theme's own voice stands in for "Match my theme". */
export const voiceWords = (style: ChatStyle, theme: ThemeId): string =>
  style === "plain"
    ? "short, clear sentences."
    : style === "theme"
      ? THEME_VOICES[theme]
      : STYLE_VOICES[style];

/**
 * The paragraph a chat's system prompt gets for a style, or null for Plain.
 * Plain adds nothing, so it is exactly the prompt from before styles.
 */
export function styleInstruction(style: ChatStyle, theme: ThemeId): string | null {
  if (style === "plain") return null;
  return [
    `Your voice in this chat: ${voiceWords(style, theme)}`,
    "The voice is for your chat replies only. Everything you write through a tool stays plain, as if no voice were set: chore titles, areas, notes, steps, events and anything else saved for the household. Never put the voice, its slang or its emojis into saved data.",
    "The voice never changes the facts, never hides a change you made, and never overrides the rules above. Keep replies short enough to read on a phone.",
  ].join(" ");
}
