// How a chat is named and dated in the list of past chats (issue 170).

import type { ChatConversation } from "../../shared/types.ts";

function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/** "Dec 4", with the year only when it isn't this year. */
function day(at: Date, now: Date): string {
  return at.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    ...(at.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }),
  });
}

/** The chat's title, or "Chat on Dec 4" until it has one. */
export function chatTitle(chat: ChatConversation, now = new Date()): string {
  return chat.title ?? `Chat on ${day(new Date(chat.createdAt), now)}`;
}

/** When the chat was last used: a time today, "Yesterday", or a date. */
export function chatWhen(iso: string, now = new Date()): string {
  const at = new Date(iso);
  if (sameDay(at, now))
    return at.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(at, yesterday)) return "Yesterday";
  return day(at, now);
}
