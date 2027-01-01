import { useSyncExternalStore } from "react";
import type { CodyButtons } from "../../shared/codyButtons.ts";
import type { ResolvedSetting } from "../../shared/settings.ts";
import { api } from "./api.ts";
import { useLoad } from "./useLoad.ts";

/** What a page hands to the chat, so nobody has to explain themselves again. */
export interface ChatRequest {
  /** The first words. They are sent at once, or wait in the box for the rest. */
  text: string;
  send: boolean;
  /** The note it is about. */
  noteId?: number;
}

let asked: (ChatRequest & { key: number }) | null = null;
let key = 0;
const listeners = new Set<() => void>();

/** Opens the chat from any page. */
export function openChat(request: ChatRequest): void {
  asked = { ...request, key: ++key };
  for (const tell of listeners) tell();
}

/** The last thing a page asked of the chat. The chat answers each `key` once. */
export const useChatRequest = () =>
  useSyncExternalStore(
    (tell) => {
      listeners.add(tell);
      return () => listeners.delete(tell);
    },
    () => asked,
  );

/** Where the person wants the result of a Cody button. */
export function useCodyButtons(): CodyButtons {
  const { data } = useLoad(() => api<ResolvedSetting[]>("/settings"));
  return (data?.find((s) => s.key === "codyButtons")?.effective as CodyButtons) ?? "page";
}
