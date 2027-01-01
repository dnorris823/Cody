import { openChat, useCodyButtons } from "../lib/openChat.ts";

/**
 * "Talk about it with Cody" under what a button with a spark wrote. It opens the chat with the
 * first words there. Only for somebody who wants that link.
 */
export function TalkLink({ text, onOpen }: { text: string; onOpen?: () => void }) {
  if (useCodyButtons() !== "page") return null;
  return (
    <button
      type="button"
      className="today-link"
      onClick={() => {
        onOpen?.();
        openChat({ text, send: false });
      }}
    >
      Talk about it with Cody
    </button>
  );
}
